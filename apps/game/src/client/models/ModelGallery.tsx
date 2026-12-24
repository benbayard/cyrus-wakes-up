import { type InteractiveObjectDefinition, interactiveObjectDefinitions, looseItemDefinitions } from "@cyrus/shared/apartment";
import type { CyrusHeldActivity, CyrusQuickAction, ParentHeldActivity, ParentQuickAction } from "@cyrus/shared/hud-view";
import { Canvas, createPortal, useFrame } from "@react-three/fiber";
import { type ReactNode, type RefObject, useMemo, useRef, useState } from "react";
import { Box3, Color, type Group, PerspectiveCamera, Scene, Sphere, Vector3 } from "three";
import { ApartmentShellModel } from "./ApartmentShellModel.tsx";
import { createCharacterActionState } from "./action-poses.ts";
import { BirthdayDecorationsModel } from "./BirthdayDecorationsModel.tsx";
import { DogBowlModel } from "./ClutterModels.tsx";
import { CyrusModel } from "./CyrusModel.tsx";
import { createCharacterMotion } from "./character-motion.ts";
import { GoblinModel } from "./GoblinModel.tsx";
import { InteractiveObjectLocalModel, MouthableWarningRing } from "./interactive-object-models.tsx";
import { LivingRoomRugModel } from "./LivingRoomRugModel.tsx";
import { getLooseItemScaleWhenHeld, LooseItemModel } from "./LooseItemModels.tsx";
import { NightLightSideTableModel } from "./NightLightModel.tsx";
import { ParentModel } from "./ParentModel.tsx";
import { RoomDressingModel } from "./RoomDressingModel.tsx";

/**
 * Dev-only model gallery (open the game with `?modelGallery` while running `vite dev`).
 * A grid with every model, its name, and buttons for each gameplay state, so models can
 * be reviewed quickly without playing a round. Drag a tile to turn the model; tiles spin
 * slowly on their own when left alone.
 *
 * How it draws dozens of 3D tiles cheaply: one WebGL canvas fixed behind the page, and
 * each tile renders its own little scene into the rectangle of its HTML placeholder
 * (scissor + viewport), the way multi-view editors do. Browsers only allow ~16 WebGL
 * contexts, so a canvas per tile wouldn't work.
 */

interface GalleryEntry {
  readonly entryName: string;
  readonly groupName: string;
  readonly stateLabels: readonly string[];
  readonly renderModel: (selectedStateIndex: number) => ReactNode;
  /** Big things (the whole apartment) get a tile three columns wide and taller. */
  readonly isWideTile?: boolean;
}

const singleStateLabel = ["—"] as const;

function describeInteractiveObjectEntry(objectDefinition: InteractiveObjectDefinition): GalleryEntry {
  const draw = (visualState: { isOpen?: boolean; isKnockedOntoFloor?: boolean; isCyrusClimbingOnIt?: boolean }) => (
    <InteractiveObjectLocalModel
      objectDefinition={objectDefinition}
      visualState={{
        isOpen: visualState.isOpen ?? false,
        isKnockedOntoFloor: visualState.isKnockedOntoFloor ?? false,
        isCyrusClimbingOnIt: visualState.isCyrusClimbingOnIt ?? false,
      }}
    />
  );
  const entryName = `${objectDefinition.displayName} (${objectDefinition.objectKind})`;
  switch (objectDefinition.objectKind) {
    case "climbable":
      return {
        entryName,
        groupName: "Interactive objects",
        stateLabels: ["normal", "Cyrus on it"],
        renderModel: (stateIndex) => draw({ isCyrusClimbingOnIt: stateIndex === 1 }),
      };
    case "openable":
    case "door":
      return {
        entryName,
        groupName: "Interactive objects",
        stateLabels: ["closed", "open"],
        renderModel: (stateIndex) => draw({ isOpen: stateIndex === 1 }),
      };
    case "tippable":
      return {
        entryName,
        groupName: "Interactive objects",
        stateLabels: [
          "on surface",
          objectDefinition.breaksWhenItFalls ? "on floor (broken)" : "on floor (spilled)",
          "cleaned up (hidden)",
        ],
        renderModel: (stateIndex) => (stateIndex === 2 ? null : draw({ isKnockedOntoFloor: stateIndex === 1 })),
      };
    case "solidFurniture":
    case "station":
      return { entryName, groupName: "Interactive objects", stateLabels: singleStateLabel, renderModel: () => draw({}) };
  }
}

/** Built from the shared lists, so new objects and clutter spawn points show up here automatically. */
const parentHeldActivitiesForGallery: readonly ParentHeldActivity[] = [
  "chopping",
  "rinsing",
  "loading",
  "stirring",
  "warming",
  "tying",
  "talking",
  "grabbing",
  "soothing",
  "changing",
];
const parentQuickActionsForGallery: readonly ParentQuickAction[] = [
  "crouchAndPickUp",
  "liftCyrus",
  "putAway",
  "snatch",
  "drop",
  "push",
  "usePowerUp",
];
const cyrusHeldActivitiesForGallery: readonly CyrusHeldActivity[] = ["chewing", "grabbing", "struggling"];
const cyrusQuickActionsForGallery: readonly CyrusQuickAction[] = ["reach", "pullOpen", "yankDown", "fling", "climbUp"];

/** Quick moves in the gallery replay this often, so they can be watched. */
const galleryQuickActionRepeatInSeconds = 1.2;

/** A character doing one action on a loop, for reviewing action poses in the gallery. */
function GalleryCharacterAction({
  playerRole,
  heldActivity,
  quickAction,
}: {
  readonly playerRole: "parent" | "cyrus";
  readonly heldActivity: string | null;
  readonly quickAction: string | null;
}) {
  const characterActions = useMemo(() => createCharacterActionState(), []);
  characterActions.heldActivity = heldActivity;
  useFrame(() => {
    const nowInSeconds = performance.now() / 1000;
    if (
      quickAction &&
      (characterActions.quickAction?.action !== quickAction ||
        nowInSeconds - characterActions.quickAction.startedAtSeconds > galleryQuickActionRepeatInSeconds)
    ) {
      characterActions.quickAction = { action: quickAction, startedAtSeconds: nowInSeconds, facePosition: null };
    } else if (!quickAction) {
      characterActions.quickAction = null;
    }
  });
  return playerRole === "parent" ? (
    <ParentModel motion={galleryStandingStill} actions={characterActions} />
  ) : (
    <CyrusModel motion={galleryStandingStill} actions={characterActions} />
  );
}

/** Fixed speeds so the gallery can show walking and crawling in place (at the in-game speeds). */
const galleryStandingStill = createCharacterMotion(0);
const galleryWalkingMotion = createCharacterMotion(2.4);
const galleryCrawlingMotion = createCharacterMotion(1.3);
const gallerySprintingMotion = createCharacterMotion(2.6);

const galleryEntries: readonly GalleryEntry[] = [
  {
    entryName: "Parent",
    groupName: "Characters",
    stateLabels: ["idle", "walking", "carrying Cyrus", "walking with Cyrus", "frazzled walk", "portrait"],
    renderModel: (stateIndex) => (
      <>
        <ParentModel
          isCarryingCyrus={stateIndex === 2 || stateIndex === 3}
          isFrazzled={stateIndex === 4}
          motion={stateIndex === 1 || stateIndex === 3 || stateIndex === 4 ? galleryWalkingMotion : galleryStandingStill}
        />
        {(stateIndex === 2 || stateIndex === 3) && (
          <group position={[0, 0.9, -0.3]}>
            <CyrusModel isBeingCarried />
          </group>
        )}
      </>
    ),
  },
  {
    entryName: "Cyrus",
    groupName: "Characters",
    stateLabels: [
      "happy",
      "crying",
      "dirty diaper",
      "gremlin roar",
      "crawling",
      "gremlin sprint",
      "carried",
      "portrait",
      "napping",
    ],
    renderModel: (stateIndex) => (
      <CyrusModel
        mood={{
          isSleeping: stateIndex === 8,
          isCrying: stateIndex === 1,
          hasDirtyDiaper: stateIndex === 2,
          isRoaring: stateIndex === 3,
        }}
        motion={stateIndex === 4 ? galleryCrawlingMotion : stateIndex === 5 ? gallerySprintingMotion : galleryStandingStill}
        isBeingCarried={stateIndex === 6}
      />
    ),
  },
  {
    entryName: "Goblin",
    groupName: "Characters",
    stateLabels: ["on its own", "next to Cyrus"],
    renderModel: (stateIndex) => (
      <>
        <GoblinModel />
        {stateIndex === 1 && (
          <group position={[0.6, 0, 0]}>
            <CyrusModel motion={galleryStandingStill} />
          </group>
        )}
      </>
    ),
  },
  {
    entryName: "Parent actions",
    groupName: "Characters",
    stateLabels: [...parentHeldActivitiesForGallery, ...parentQuickActionsForGallery],
    renderModel: (stateIndex) => (
      <GalleryCharacterAction
        playerRole="parent"
        heldActivity={parentHeldActivitiesForGallery[stateIndex] ?? null}
        quickAction={parentQuickActionsForGallery[stateIndex - parentHeldActivitiesForGallery.length] ?? null}
      />
    ),
  },
  {
    entryName: "Cyrus actions",
    groupName: "Characters",
    stateLabels: [...cyrusHeldActivitiesForGallery, ...cyrusQuickActionsForGallery],
    renderModel: (stateIndex) => (
      <GalleryCharacterAction
        playerRole="cyrus"
        heldActivity={cyrusHeldActivitiesForGallery[stateIndex] ?? null}
        quickAction={cyrusQuickActionsForGallery[stateIndex - cyrusHeldActivitiesForGallery.length] ?? null}
      />
    ),
  },
  ...interactiveObjectDefinitions.map(describeInteractiveObjectEntry),
  ...looseItemDefinitions.map((looseItemDefinition): GalleryEntry => {
    const heldScale = getLooseItemScaleWhenHeld(looseItemDefinition.looseItemIdentifier);
    return {
      entryName: `${looseItemDefinition.displayName} → ${looseItemDefinition.homeIdentifier}`,
      groupName: "Loose items",
      stateLabels: ["on the floor", "held"],
      renderModel: (stateIndex) =>
        stateIndex === 1 ? (
          <group scale={heldScale}>
            <LooseItemModel looseItemIdentifier={looseItemDefinition.looseItemIdentifier} />
          </group>
        ) : (
          <>
            {looseItemDefinition.cyrusCanPutItInHisMouth && <MouthableWarningRing />}
            <LooseItemModel looseItemIdentifier={looseItemDefinition.looseItemIdentifier} />
          </>
        ),
    };
  }),
  {
    entryName: "living-room rug",
    groupName: "Room dressing",
    stateLabels: singleStateLabel,
    renderModel: () => <LivingRoomRugModel />,
  },
  {
    entryName: "birthday decorations",
    groupName: "Room dressing",
    stateLabels: singleStateLabel,
    renderModel: () => <BirthdayDecorationsModel />,
  },
  {
    entryName: "night-light side table",
    groupName: "Room dressing",
    stateLabels: singleStateLabel,
    renderModel: () => <NightLightSideTableModel />,
  },
  {
    entryName: "dog water bowl",
    groupName: "Room dressing",
    stateLabels: singleStateLabel,
    renderModel: () => <DogBowlModel contents="water" />,
  },
  {
    entryName: "apartment shell (floors, walls, windows)",
    groupName: "Room dressing",
    stateLabels: singleStateLabel,
    renderModel: () => <ApartmentShellModel />,
  },
  {
    entryName: "whole apartment",
    groupName: "Room dressing",
    isWideTile: true,
    stateLabels: ["everything closed", "everything open / knocked over / climbed"],
    renderModel: (stateIndex) => (
      <>
        <RoomDressingModel />
        {interactiveObjectDefinitions.map((objectDefinition) => {
          const placement = "footprint" in objectDefinition ? objectDefinition.footprint.centre : objectDefinition.position;
          const isTippable = objectDefinition.objectKind === "tippable";
          const isKnockedOntoFloor = isTippable && stateIndex === 1;
          return (
            <group
              key={objectDefinition.objectIdentifier}
              position={[
                placement.x,
                isTippable && !isKnockedOntoFloor ? objectDefinition.restingHeightInMetres : 0,
                placement.z + (isKnockedOntoFloor ? 0.6 : 0),
              ]}
            >
              <InteractiveObjectLocalModel
                objectDefinition={objectDefinition}
                visualState={{ isOpen: stateIndex === 1, isKnockedOntoFloor, isCyrusClimbingOnIt: stateIndex === 1 }}
              />
            </group>
          );
        })}
      </>
    ),
  },
];

// ── Per-tile orbit state shared between the HTML (drag) and the 3D tile (render) ──

interface TileOrbit {
  yawInRadians: number;
  pitchInRadians: number;
  lastDraggedAtMilliseconds: number;
  /** Where the idle sway is centred: the front at first, then wherever the tile was last dragged to. */
  idleSwayCentreInRadians: number;
}

const tileBackgroundColor = new Color("#fff8ef");
const reusableBoundingBox = new Box3();
const reusableBoundingSphere = new Sphere();
const reusableCameraOffset = new Vector3();

function GalleryTileScene(props: {
  readonly viewportElementRef: RefObject<HTMLDivElement | null>;
  readonly orbit: TileOrbit;
  readonly stateKey: string;
  readonly entry: GalleryEntry;
  readonly children: ReactNode;
}) {
  const tileScene = useMemo(() => {
    const scene = new Scene();
    scene.background = tileBackgroundColor;
    return scene;
  }, []);
  const tileCamera = useMemo(() => new PerspectiveCamera(35, 1, 0.02, 100), []);
  const modelGroupRef = useRef<Group>(null);
  const framing = useRef({ fittedStateKey: "", centre: new Vector3(), distance: 2 });

  useFrame((frameState, secondsSinceLastFrame) => {
    const viewportElement = props.viewportElementRef.current;
    const modelGroup = modelGroupRef.current;
    if (!viewportElement || !modelGroup) {
      return;
    }
    const viewportRectangle = viewportElement.getBoundingClientRect();
    const canvasHeight = frameState.size.height;
    if (viewportRectangle.bottom < 0 || viewportRectangle.top > canvasHeight || viewportRectangle.width === 0) {
      return;
    }
    // Re-frame the camera whenever the state changes (a knocked-over vase is lower and wider than an upright one).
    if (framing.current.fittedStateKey !== props.stateKey) {
      const { entryName, stateLabels } = props.entry;
      const parent = entryName.startsWith("Parent");
      const baby = entryName.startsWith("Cyrus");
      const label = stateLabels[Number(props.stateKey)];
      if (parent || baby) {
        // Don't fit to a skeleton's unposed bind geometry or chase the walk cycle.
        const portrait = label === "portrait";
        const crawl = label === "crawling" || label === "gremlin sprint";
        const carried = label === "carried";
        const nap = label === "napping";
        framing.current.centre.set(
          0,
          parent ? (portrait ? 1.53 : 0.92) : portrait ? 0.42 : nap ? 0.15 : carried ? 0.254 : 0.33,
          nap ? -0.14 : baby && !portrait && !crawl ? -0.07 : 0,
        );
        framing.current.distance = parent ? (portrait ? 1.09 : 3.42) : portrait ? 1 : crawl || carried ? 1.61 : 1.36;
      } else {
        reusableBoundingBox.setFromObject(modelGroup);
        if (!reusableBoundingBox.isEmpty()) {
          reusableBoundingBox.getBoundingSphere(reusableBoundingSphere);
          framing.current.centre.copy(reusableBoundingSphere.center);
          framing.current.distance = (reusableBoundingSphere.radius / Math.sin((tileCamera.fov * Math.PI) / 360)) * 1.05;
        }
      }
      framing.current.fittedStateKey = props.stateKey;
    }
    // Left alone, tiles sway gently around their front view (most furniture backs onto a wall).
    if (performance.now() - props.orbit.lastDraggedAtMilliseconds > 3000) {
      props.orbit.yawInRadians +=
        (props.orbit.idleSwayCentreInRadians + Math.sin(frameState.clock.elapsedTime * 0.5) * 0.6 - props.orbit.yawInRadians) *
        Math.min(1, secondsSinceLastFrame * 2);
    } else {
      props.orbit.idleSwayCentreInRadians = props.orbit.yawInRadians;
    }
    reusableCameraOffset.set(0, 0, framing.current.distance * Math.max(1, viewportRectangle.height / viewportRectangle.width));
    const napping = props.entry.stateLabels[Number(props.stateKey)] === "napping";
    reusableCameraOffset.applyAxisAngle(XAxis, napping ? -1.05 : -props.orbit.pitchInRadians);
    reusableCameraOffset.applyAxisAngle(YAxis, props.orbit.yawInRadians);
    tileCamera.position.copy(framing.current.centre).add(reusableCameraOffset);
    tileCamera.lookAt(framing.current.centre);
    tileCamera.aspect = viewportRectangle.width / viewportRectangle.height;
    tileCamera.near = framing.current.distance / 50;
    tileCamera.far = framing.current.distance * 10;
    tileCamera.updateProjectionMatrix();

    const renderer = frameState.gl;
    const viewportBottomFromCanvasBottom = canvasHeight - viewportRectangle.bottom;
    renderer.setViewport(
      viewportRectangle.left,
      viewportBottomFromCanvasBottom,
      viewportRectangle.width,
      viewportRectangle.height,
    );
    renderer.setScissor(
      viewportRectangle.left,
      viewportBottomFromCanvasBottom,
      viewportRectangle.width,
      viewportRectangle.height,
    );
    renderer.setScissorTest(true);
    renderer.render(tileScene, tileCamera);
  }, 2);

  return createPortal(
    <>
      <hemisphereLight args={["#fff9ef", "#dbc0c2", 1.55]} />
      <directionalLight position={[3, 4, 8]} color="#fff5eb" intensity={0.95} />
      <directionalLight position={[-5, 10, -3.8]} color="#ffe4bc" intensity={1.85} />
      <group ref={modelGroupRef}>{props.children}</group>
    </>,
    tileScene,
  );
}

const XAxis = new Vector3(1, 0, 0);
const YAxis = new Vector3(0, 1, 0);

/** Clears the whole canvas once per frame before the tiles draw into their rectangles. */
function ClearWholeCanvasEachFrame() {
  useFrame((frameState) => {
    frameState.gl.setScissorTest(false);
    frameState.gl.setClearColor("#2b2240", 0);
    frameState.gl.clear();
  }, 1);
  return null;
}

interface GalleryTileHandle {
  readonly entry: GalleryEntry;
  readonly viewportElementRef: RefObject<HTMLDivElement | null>;
  readonly orbit: TileOrbit;
}

export function ModelGallery() {
  const tiles = useMemo<GalleryTileHandle[]>(
    () =>
      galleryEntries.map((entry) => ({
        entry,
        viewportElementRef: { current: null },
        orbit: {
          yawInRadians: entry.groupName === "Characters" ? Math.PI : 0.4,
          pitchInRadians: entry.groupName === "Characters" ? 0.12 : entry.isWideTile ? 0.75 : 0.45,
          lastDraggedAtMilliseconds: 0,
          idleSwayCentreInRadians: entry.groupName === "Characters" ? Math.PI : 0.4,
        },
      })),
    [],
  );
  const [selectedStateIndexByEntryName, setSelectedStateIndexByEntryName] = useState<Record<string, number>>({});
  const groupNames = [...new Set(galleryEntries.map((entry) => entry.groupName))];

  return (
    <div style={{ height: "100%", overflowY: "auto", touchAction: "pan-y", userSelect: "text" }} data-testid="model-gallery">
      <Canvas
        style={{ position: "fixed", inset: 0, pointerEvents: "none" }}
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        // The page scrolls under the fixed canvas; tiles track their placeholders every frame.
        frameloop="always"
      >
        <ClearWholeCanvasEachFrame />
        {tiles.map((tile) => {
          const selectedStateIndex = selectedStateIndexByEntryName[tile.entry.entryName] ?? 0;
          return (
            <GalleryTileScene
              key={tile.entry.entryName}
              viewportElementRef={tile.viewportElementRef}
              orbit={tile.orbit}
              entry={tile.entry}
              stateKey={String(selectedStateIndex)}
            >
              {tile.entry.renderModel(selectedStateIndex)}
            </GalleryTileScene>
          );
        })}
      </Canvas>
      <div style={{ position: "relative", padding: 16 }}>
        <h1 style={{ margin: "0 0 4px" }}>Cyrus Wakes Up: model gallery</h1>
        <p style={{ margin: "0 0 16px", opacity: 0.8 }}>Drag a tile to turn the model. Buttons switch gameplay states.</p>
        {groupNames.map((groupName) => (
          <section key={groupName}>
            <h2 style={{ margin: "16px 0 8px" }}>{groupName}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
              {tiles
                .filter((tile) => tile.entry.groupName === groupName)
                .map((tile) => (
                  <GalleryTileCard
                    key={tile.entry.entryName}
                    tile={tile}
                    selectedStateIndex={selectedStateIndexByEntryName[tile.entry.entryName] ?? 0}
                    onSelectState={(stateIndex) =>
                      setSelectedStateIndexByEntryName((previous) => ({ ...previous, [tile.entry.entryName]: stateIndex }))
                    }
                  />
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function GalleryTileCard(props: {
  readonly tile: GalleryTileHandle;
  readonly selectedStateIndex: number;
  readonly onSelectState: (stateIndex: number) => void;
}) {
  const { tile, selectedStateIndex, onSelectState } = props;
  const lastPointerPosition = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      style={{
        border: "2px solid #4a3d66",
        borderRadius: 12,
        overflow: "hidden",
        background: "transparent",
        ...(tile.entry.isWideTile ? { gridColumn: "1 / -1" } : {}),
      }}
      data-testid="model-gallery-tile"
    >
      <div
        ref={(element) => {
          tile.viewportElementRef.current = element;
        }}
        style={{
          height: tile.entry.isWideTile ? 560 : tile.entry.groupName === "Characters" ? 300 : 220,
          cursor: "grab",
          touchAction: "none",
        }}
        onPointerDown={(pointerEvent) => {
          pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
          lastPointerPosition.current = { x: pointerEvent.clientX, y: pointerEvent.clientY };
        }}
        onPointerMove={(pointerEvent) => {
          const previousPosition = lastPointerPosition.current;
          if (!previousPosition) {
            return;
          }
          tile.orbit.yawInRadians -= (pointerEvent.clientX - previousPosition.x) * 0.01;
          tile.orbit.pitchInRadians = Math.min(
            1.4,
            Math.max(-0.3, tile.orbit.pitchInRadians + (pointerEvent.clientY - previousPosition.y) * 0.01),
          );
          tile.orbit.lastDraggedAtMilliseconds = performance.now();
          lastPointerPosition.current = { x: pointerEvent.clientX, y: pointerEvent.clientY };
        }}
        onPointerUp={() => {
          lastPointerPosition.current = null;
        }}
      />
      <div style={{ background: "#3a2f55", padding: "6px 8px" }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{tile.entry.entryName}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
          {tile.entry.stateLabels.map((stateLabel, stateIndex) => (
            <button
              key={stateLabel}
              type="button"
              onClick={() => onSelectState(stateIndex)}
              style={{
                fontSize: 12,
                padding: "2px 8px",
                borderRadius: 8,
                border: "none",
                background: stateIndex === selectedStateIndex ? "#f29a3a" : "#5b4d7a",
                color: "#fff6e8",
              }}
            >
              {stateLabel}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
