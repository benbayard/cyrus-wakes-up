import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import {
  type BufferGeometry,
  Float32BufferAttribute,
  type Group,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getToyMaterial } from "./toy-primitives.tsx";

/**
 * Bakes a model made of many small meshes into one mesh per material, so a counter with
 * 80 pieces costs a handful of draw calls instead of 80.
 *
 * Why: draw calls (and three.js's per-object bookkeeping every frame) are what a phone
 * GPU driver, and the software renderer the end-to-end tests run on, struggle with
 * most. The models stay written as readable little components; this only changes how
 * they're submitted to the GPU.
 *
 * How: the children render once; right after they mount (before the frame is drawn)
 * their meshes are copied into merged geometries and the children are unmounted. Plain
 * flat-coloured parts have their colour written into the vertices, so every plain part
 * with the same shininess shares one mesh whatever its colour; glowing, see-through or
 * already vertex-coloured parts are grouped by their own material. When `bakeKey` changes (an object's state
 * changed, e.g. a drawer opened), the children render again and are re-baked.
 * Only for things that don't animate on their own: useFrame motion inside would be lost.
 * (A shared material whose properties are animated elsewhere, like the mouthable ring's
 * pulsing opacity, still works, because the baked mesh uses that same material.)
 */
export function BakedStaticModel({ bakeKey, children }: { readonly bakeKey: string; readonly children: ReactNode }) {
  const sourceGroupRef = useRef<Group>(null);
  const [bakedModel, setBakedModel] = useState<{ readonly forBakeKey: string; readonly meshes: readonly Mesh[] } | null>(null);
  const isBakedForCurrentKey = bakedModel?.forBakeKey === bakeKey;

  useLayoutEffect(() => {
    const sourceGroup = sourceGroupRef.current;
    if (isBakedForCurrentKey || !sourceGroup) {
      return;
    }
    const bakedMeshes = bakeMeshesByMaterial(sourceGroup);
    setBakedModel((previousBake) => {
      for (const previousMesh of previousBake?.meshes ?? []) {
        previousMesh.geometry.dispose();
      }
      return { forBakeKey: bakeKey, meshes: bakedMeshes };
    });
  }, [bakeKey, isBakedForCurrentKey]);

  if (!isBakedForCurrentKey) {
    return <group ref={sourceGroupRef}>{children}</group>;
  }
  return (
    <>
      {bakedModel.meshes.map((bakedMesh) => (
        <primitive key={bakedMesh.uuid} object={bakedMesh} dispose={null} />
      ))}
    </>
  );
}

const reusableRelativeMatrix = new Matrix4();

function bakeMeshesByMaterial(sourceGroup: Group): Mesh[] {
  sourceGroup.updateWorldMatrix(true, true);
  const sourceGroupInverseMatrix = sourceGroup.matrixWorld.clone().invert();
  const bucketsByLook = new Map<
    string,
    { material: Material; castShadow: boolean; receiveShadow: boolean; usesVertexColors: boolean; geometries: BufferGeometry[] }
  >();

  sourceGroup.traverse((sourceObject: Object3D) => {
    if (!(sourceObject instanceof Mesh) || Array.isArray(sourceObject.material) || !sourceObject.visible) {
      return;
    }
    const sourceMaterial = sourceObject.material as Material;
    const sourceGeometry = sourceObject.geometry as BufferGeometry;
    const placedGeometry = sourceGeometry.index ? sourceGeometry.toNonIndexed() : sourceGeometry.clone();
    // Keep only what every primitive has in common, so they can all merge.
    for (const attributeName of Object.keys(placedGeometry.attributes)) {
      if (attributeName !== "position" && attributeName !== "normal" && attributeName !== "color") {
        placedGeometry.deleteAttribute(attributeName);
      }
    }
    placedGeometry.applyMatrix4(reusableRelativeMatrix.multiplyMatrices(sourceGroupInverseMatrix, sourceObject.matrixWorld));

    let bakedMaterial: Material = sourceMaterial;
    if (isPlainFlatColouredMaterial(sourceMaterial) && !placedGeometry.hasAttribute("color")) {
      // Write the flat colour into the vertices and share one vertex-coloured material per shininess.
      const vertexCount = placedGeometry.getAttribute("position").count;
      const colourComponents = new Float32Array(vertexCount * 3);
      for (let vertexIndex = 0; vertexIndex < vertexCount; vertexIndex += 1) {
        colourComponents[vertexIndex * 3] = sourceMaterial.color.r;
        colourComponents[vertexIndex * 3 + 1] = sourceMaterial.color.g;
        colourComponents[vertexIndex * 3 + 2] = sourceMaterial.color.b;
      }
      placedGeometry.setAttribute("color", new Float32BufferAttribute(colourComponents, 3));
      bakedMaterial = getToyMaterial({
        color: "#ffffff",
        usesVertexColors: true,
        roughness: sourceMaterial.roughness,
        metalness: sourceMaterial.metalness,
        isDoubleSided: sourceMaterial.side !== 0,
      });
    }
    const usesVertexColors = placedGeometry.hasAttribute("color");
    const lookKey = `${bakedMaterial.uuid}|${sourceObject.castShadow}|${sourceObject.receiveShadow}|${usesVertexColors}`;
    let bucket = bucketsByLook.get(lookKey);
    if (!bucket) {
      bucket = {
        material: bakedMaterial,
        castShadow: sourceObject.castShadow,
        receiveShadow: sourceObject.receiveShadow,
        usesVertexColors,
        geometries: [],
      };
      bucketsByLook.set(lookKey, bucket);
    }
    bucket.geometries.push(placedGeometry);
  });

  const bakedMeshes: Mesh[] = [];
  for (const bucket of bucketsByLook.values()) {
    const mergedGeometry = mergeGeometries(bucket.geometries, false);
    for (const placedGeometry of bucket.geometries) {
      placedGeometry.dispose();
    }
    if (!mergedGeometry) {
      continue;
    }
    const bakedMesh = new Mesh(mergedGeometry, bucket.material);
    bakedMesh.castShadow = bucket.castShadow;
    bakedMesh.receiveShadow = bucket.receiveShadow;
    bakedMesh.matrixAutoUpdate = false;
    bakedMeshes.push(bakedMesh);
  }
  return bakedMeshes;
}

/** Opaque, unlit-glow-free, single-colour toy materials: the ones whose colour can move into the vertices. */
function isPlainFlatColouredMaterial(material: Material): material is MeshStandardMaterial {
  return (
    material instanceof MeshStandardMaterial &&
    !material.vertexColors &&
    !material.transparent &&
    material.emissiveIntensity === 0 &&
    material.map === null
  );
}
