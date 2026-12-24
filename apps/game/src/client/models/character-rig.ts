import { Bone, type BufferGeometry, Skeleton, SkinnedMesh } from "three";
import { buildBody } from "./body-sculpt.ts";
import { garmentMaterial } from "./garment-print.ts";

/** Bind pose in millimetres. The pelvis is the origin. Each limb hangs straight down. */
export const anatomy = {
  adult: { hip: 91, thigh: 384, calf: 337, heel: 94, shoulder: 196, chest: 485, arm: 279, forearm: 243, neck: 577, head: 143 },
  baby: { hip: 67, thigh: 134, calf: 110, heel: 44, shoulder: 103, chest: 184, arm: 106, forearm: 101, neck: 254, head: 91 },
};
export type Proportions = typeof anatomy.adult;
export type CharacterAge = keyof typeof anatomy;

function makeBones(size: Proportions) {
  const bones: Bone[] = [];
  function bone(name: string, parent: Bone | null, x = 0, y = 0, z = 0) {
    const joint = new Bone();
    joint.name = name;
    joint.position.set(x / 1000, y / 1000, z / 1000);
    parent?.add(joint);
    bones.push(joint);
    return joint;
  }
  const pelvis = bone("pelvis", null);
  const spine = bone("spine", pelvis);
  const neck = bone("neck", spine, 0, size.neck, 0);
  function limbs(side: -1 | 1) {
    const suffix = side < 0 ? ".L" : ".R";
    const hip = bone(`hip${suffix}`, pelvis, side * size.hip);
    const knee = bone(`knee${suffix}`, hip, 0, -size.thigh);
    const ankle = bone(`ankle${suffix}`, knee, 0, -size.calf);
    const shoulder = bone(`shoulder${suffix}`, spine, side * size.shoulder, size.chest);
    const elbow = bone(`elbow${suffix}`, shoulder, 0, -size.arm);
    const wrist = bone(`wrist${suffix}`, elbow, 0, -size.forearm);
    return { side, hip, knee, ankle, shoulder, elbow, wrist };
  }
  const left = limbs(-1);
  const right = limbs(1);
  return { bones, pelvis, spine, neck, left, right };
}
export type BodyBones = ReturnType<typeof makeBones>;
const skins: Partial<Record<CharacterAge, BufferGeometry>> = {};

/** A separate skeleton per player or gallery tile, sharing the same immutable skin. */
export function createCharacterRig(age: CharacterAge) {
  const size = anatomy[age];
  const joints = makeBones(size);
  skins[age] ??= buildBody(joints, size, age);
  const geometry = skins[age];
  const mesh = new SkinnedMesh(geometry, garmentMaterial(age === "baby"));
  mesh.name = age;
  mesh.add(joints.pelvis);
  mesh.bind(new Skeleton(joints.bones));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // A seated baby's animated bounds differ substantially from the standing bind pose.
  mesh.frustumCulled = false;
  return { ...joints, mesh, size };
}
