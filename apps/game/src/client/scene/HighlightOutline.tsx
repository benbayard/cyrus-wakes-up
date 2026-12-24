import type { PlayerRole } from "@cyrus/shared/game-rules";
import { describeInteractionHighlights, describeWayfindingTargets, type HighlightKey } from "@cyrus/shared/hud-view";
import { useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, useRef } from "react";
import { BackSide, Color, type Group, Mesh, type Object3D, ShaderMaterial, SkinnedMesh, Vector2, Vector3 } from "three";
import { getGameStateFromThisPhonesPointOfView, getInteractionsAvailableToThisPhone } from "../hud/this-phone-state.ts";

/**
 * Coloured outlines around things in the 3D scene:
 *  - yellow: what your button would act on right now (the crayon you're next to, the
 *    station for your chore step, Cyrus when you can pick him up)
 *  - coral: Cyrus when he's in danger (grabbing something, wobbling on furniture)
 *  - mint: where you're headed (the home of what you're carrying, the next chore station)
 *
 * How: every mesh inside a <HighlightOutline> gets a twin drawn inside-out (back faces only)
 * with each vertex pushed a few pixels outwards on screen. The real model hides the twin
 * everywhere except a thin rim around its silhouette. The push is measured in screen pixels,
 * so the rim is equally crisp on a far-away sock and a nearby couch.
 */

type HighlightStyle = "inReach" | "danger" | "destination";

/** Which keys are outlined right now, and how. Written by UpdateHighlights, read by every HighlightOutline each frame. */
const activeHighlightStyles = new Map<HighlightKey, HighlightStyle>();

const outlineVertexShader = /* glsl */ `
  #include <skinning_pars_vertex>
  uniform vec2 viewportSizeInPixels;
  uniform float outlineWidthInPixels;
  void main() {
    // Use the same pose for the silhouette and its outward direction.
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 clipPosition = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
    // The surface normal as seen on screen; normalMatrix keeps it right on stretched parts.
    vec3 viewNormal = normalize(normalMatrix * objectNormal);
    vec2 screenDirection = normalize(viewNormal.xy + vec2(1e-5));
    // Pixels → clip space: 2 / viewport per pixel, times w to undo the perspective divide.
    vec2 width = outlineWidthInPixels * 2.0 / viewportSizeInPixels * clipPosition.w;
    clipPosition.xy += screenDirection * width;
    // Push only the depth of the rim back by two line widths, so the front
    // surface hides stray back faces around fingers, facial details and seams.
    vec4 behind = clipPosition - projectionMatrix[2] * (2.0 * width.y / projectionMatrix[1].y);
    clipPosition.z = behind.z * (clipPosition.w / behind.w);
    gl_Position = clipPosition;
  }
`;

const outlineFragmentShader = /* glsl */ `
  uniform vec3 outlineColour;
  void main() {
    gl_FragColor = vec4(outlineColour, 1.0);
  }
`;

/** Shared by every outline, so the viewport only has to be told once per frame. */
const viewportSizeUniform = { value: new Vector2(1, 1) };

function createOutlineMaterial(colour: string, widthInPixels: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      viewportSizeInPixels: viewportSizeUniform,
      outlineWidthInPixels: { value: widthInPixels },
      outlineColour: { value: new Color(colour) },
    },
    vertexShader: outlineVertexShader,
    fragmentShader: outlineFragmentShader,
    side: BackSide,
    // Nudged back in depth, so the twin never pokes through where two parts of a model meet (cushion seams).
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 4,
  });
}

const outlineMaterialsByStyle: Record<HighlightStyle, ShaderMaterial> = {
  inReach: createOutlineMaterial("#ffd23f", 4),
  danger: createOutlineMaterial("#ff5d62", 4),
  destination: createOutlineMaterial("#7ef0c4", 3),
};
/** Base widths, so the pulse below can breathe around them. */
const baseOutlineWidthsInPixels: Record<HighlightStyle, number> = { inReach: 4, danger: 4, destination: 3 };

/** Parts smaller than this (eyes, buttons, letters) aren't outlined: their rims would just be yellow speckles. */
const smallestOutlinedPartRadiusInMetres = 0.035;

/** How often to re-check what's in reach (the buttons use the same rhythm). */
const highlightRefreshIntervalInSeconds = 0.1;

/**
 * Works out what to outline a few times a second, from this phone's own up-to-the-moment
 * position (so outlines appear the instant you walk up to something), and keeps the outline
 * materials in step with the screen size and a gentle pulse. Render once, inside the Canvas.
 */
export function UpdateHighlights({ myRole }: { readonly myRole: PlayerRole }) {
  const { gl } = useThree();
  const secondsSinceRefresh = useRef(Number.POSITIVE_INFINITY);

  useFrame((frameState, secondsSinceLastFrame) => {
    gl.getDrawingBufferSize(viewportSizeUniform.value);
    const pulse = (Math.sin(frameState.clock.elapsedTime * 5) + 1) / 2;
    for (const style of Object.keys(outlineMaterialsByStyle) as HighlightStyle[]) {
      const outlineWidthUniform = outlineMaterialsByStyle[style].uniforms.outlineWidthInPixels;
      if (outlineWidthUniform) {
        // Widths are in drawing-buffer pixels, so scale by the pixel ratio to look the same on every phone.
        outlineWidthUniform.value = (baseOutlineWidthsInPixels[style] + pulse * 1.5) * gl.getPixelRatio();
      }
    }

    secondsSinceRefresh.current += secondsSinceLastFrame;
    if (secondsSinceRefresh.current < highlightRefreshIntervalInSeconds) {
      return;
    }
    secondsSinceRefresh.current = 0;
    activeHighlightStyles.clear();
    const gameStateFromThisPhone = getGameStateFromThisPhonesPointOfView(myRole);
    if (!gameStateFromThisPhone) {
      return;
    }
    // Lowest priority first, so stronger styles overwrite: destination < danger < in reach.
    for (const wayfindingTarget of describeWayfindingTargets(gameStateFromThisPhone, myRole)) {
      if (wayfindingTarget.target.kind === "floorSpot") {
        activeHighlightStyles.set(`object:${wayfindingTarget.target.objectIdentifier}`, "destination");
      } else if (wayfindingTarget.target.kind === "goblin") {
        activeHighlightStyles.set("goblin", "danger");
      } else {
        activeHighlightStyles.set(`character:${wayfindingTarget.target.role}`, "danger");
      }
    }
    const availableInteractions = getInteractionsAvailableToThisPhone(myRole);
    for (const highlightKey of describeInteractionHighlights(gameStateFromThisPhone, availableInteractions)) {
      activeHighlightStyles.set(highlightKey, "inReach");
    }
  });

  return null;
}

interface MeshOutlineBookkeeping {
  skipOutline?: boolean;
  highlightOutlineTwin?: Mesh;
  isHighlightOutlineTwin?: boolean;
}

/** Wrap a model in this to have it outlined whenever `highlightKey` is highlighted. */
export function HighlightOutline({
  highlightKey,
  children,
}: {
  readonly highlightKey: HighlightKey;
  readonly children: ReactNode;
}) {
  const wrapperGroupRef = useRef<Group>(null);
  const hasOutlinesRef = useRef(false);

  useFrame(() => {
    const wrapperGroup = wrapperGroupRef.current;
    if (!wrapperGroup) {
      return;
    }
    const style = activeHighlightStyles.get(highlightKey);
    if (!style) {
      if (hasOutlinesRef.current) {
        removeOutlineTwins(wrapperGroup);
        hasOutlinesRef.current = false;
      }
      return;
    }
    // Checked every frame (cheaply) because baked models swap their meshes when the object changes state.
    addOrRestyleOutlineTwins(wrapperGroup, outlineMaterialsByStyle[style]);
    hasOutlinesRef.current = true;
  });

  return <group ref={wrapperGroupRef}>{children}</group>;
}

function addOrRestyleOutlineTwins(wrapperGroup: Group, outlineMaterial: ShaderMaterial) {
  const meshesNeedingTwins: Mesh[] = [];
  wrapperGroup.traverse((sceneObject: Object3D) => {
    if (!(sceneObject instanceof Mesh)) {
      return;
    }
    const bookkeeping = sceneObject.userData as MeshOutlineBookkeeping;
    if (bookkeeping.isHighlightOutlineTwin || bookkeeping.skipOutline) {
      return;
    }
    if (bookkeeping.highlightOutlineTwin) {
      bookkeeping.highlightOutlineTwin.material = outlineMaterial;
      return;
    }
    meshesNeedingTwins.push(sceneObject);
  });
  // Added after traversing, so the traversal never walks into twins it just made.
  for (const sourceMesh of meshesNeedingTwins) {
    if (!sourceMesh.geometry.getAttribute("normal")) {
      continue;
    }
    if (!sourceMesh.geometry.boundingSphere) {
      sourceMesh.geometry.computeBoundingSphere();
    }
    const partRadiusInMetres = (sourceMesh.geometry.boundingSphere?.radius ?? 0) * sourceMesh.getWorldScale(scratchScale).x;
    if (partRadiusInMetres < smallestOutlinedPartRadiusInMetres) {
      // Remember the decision with a twin that never draws, so this part isn't measured every frame.
      const skippedTwin = new Mesh();
      skippedTwin.visible = false;
      (skippedTwin.userData as MeshOutlineBookkeeping).isHighlightOutlineTwin = true;
      (sourceMesh.userData as MeshOutlineBookkeeping).highlightOutlineTwin = skippedTwin;
      continue;
    }
    const outlineTwin = makeOutlineTwin(sourceMesh, outlineMaterial);
    (outlineTwin.userData as MeshOutlineBookkeeping).isHighlightOutlineTwin = true;
    outlineTwin.raycast = () => {};
    sourceMesh.add(outlineTwin);
    (sourceMesh.userData as MeshOutlineBookkeeping).highlightOutlineTwin = outlineTwin;
  }
}

function makeOutlineTwin(source: Mesh, material: ShaderMaterial): Mesh {
  if (!(source instanceof SkinnedMesh)) {
    return new Mesh(source.geometry, material);
  }
  // A child with an identity transform shares its parent's world matrix. Passing
  // the original bind matrix also keeps bind() from resetting the animated rig.
  const twin = new SkinnedMesh(source.geometry, material);
  twin.bindMode = source.bindMode;
  twin.bind(source.skeleton, source.bindMatrix);
  twin.frustumCulled = source.frustumCulled;
  twin.boundingSphere = source.boundingSphere;
  return twin;
}

function removeOutlineTwins(wrapperGroup: Group) {
  const meshesWithTwins: Mesh[] = [];
  wrapperGroup.traverse((sceneObject: Object3D) => {
    if (sceneObject instanceof Mesh && (sceneObject.userData as MeshOutlineBookkeeping).highlightOutlineTwin) {
      meshesWithTwins.push(sceneObject);
    }
  });
  for (const sourceMesh of meshesWithTwins) {
    const bookkeeping = sourceMesh.userData as MeshOutlineBookkeeping;
    if (bookkeeping.highlightOutlineTwin) {
      sourceMesh.remove(bookkeeping.highlightOutlineTwin);
    }
    delete bookkeeping.highlightOutlineTwin;
  }
}

const scratchScale = new Vector3();
