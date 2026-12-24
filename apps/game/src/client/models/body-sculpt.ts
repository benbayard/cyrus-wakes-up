import type { Bone } from "three";
import type { BodyBones, CharacterAge, Proportions } from "./character-rig.ts";
import { denim, denimBack, knit, romper, shoe } from "./garment-print.ts";
import { beard, scalp } from "./hair-pattern.ts";
import { complexion, headSections, sculptFace } from "./head-sculpt.ts";
import { SkinCage, type Weights } from "./subdivision-skin.ts";

const seam = "#263b57";
const cuff = "#667e96";
const rib = "#17191f";
const fleece = "#24262c";
const cream = "#fff4d9";
const gold = "#ffc34c";

const trim = "#c84920";

const sole = "#303239";
const tread = "#131519";

// Half-sections from the throat to the middle of the back. They run down the
// underside of the hood, around its folded edge and back up the exterior to the
// collar. Each one continues the torso's sixteen-vertex loop into the next.
const hood = [
  [
    rib,
    [
      [0, 517, -128],
      [49, 520, -119],
      [95, 532, -95],
      [130, 541, -60],
      [149, 548, 7],
      [135, 535, 69],
      [114, 504, 110],
      [63, 481, 141],
      [0, 479, 149],
    ],
  ],
  [
    rib,
    [
      [0, 512, -148],
      [58, 524, -139],
      [110, 546, -108],
      [132, 557, -53],
      [154, 552, 20],
      [148, 495, 91],
      [117, 432, 149],
      [68, 372, 162],
      [0, 340, 169],
    ],
  ],
  [
    fleece,
    [
      [0, 531, -149],
      [54, 539, -138],
      [112, 557, -104],
      [141, 568, -52],
      [162, 565, 25],
      [163, 505, 111],
      [133, 442, 174],
      [77, 374, 197],
      [0, 333, 199],
    ],
  ],
  [
    "#2b2d34",
    [
      [0, 546, -132],
      [49, 552, -129],
      [91, 568, -102],
      [130, 584, -42],
      [149, 586, 22],
      [149, 528, 125],
      [126, 475, 194],
      [76, 419, 212],
      [0, 392, 215],
    ],
  ],
  [
    fleece,
    [
      [0, 537, -116],
      [36, 550, -111],
      [83, 570, -87],
      [118, 591, -32],
      [132, 598, 30],
      [126, 572, 121],
      [109, 545, 174],
      [68, 531, 196],
      [0, 522, 195],
    ],
  ],
  [
    "#30333a",
    [
      [0, 539, -94],
      [37, 549, -91],
      [72, 574, -70],
      [100, 595, -30],
      [114, 609, 25],
      [107, 587, 92],
      [90, 569, 142],
      [55, 564, 167],
      [0, 552, 161],
    ],
  ],
  [
    rib,
    [
      [0, 549, -72],
      [27, 553, -68],
      [58, 576, -54],
      [77, 592, -20],
      [85, 606, 15],
      [80, 589, 75],
      [68, 579, 99],
      [39, 575, 113],
      [0, 573, 119],
    ],
  ],
  [
    "#101218",
    [
      [0, 564, -61],
      [25, 566, -59],
      [48, 570, -42],
      [62, 582, -19],
      [69, 591, 9],
      [66, 584, 38],
      [49, 578, 61],
      [26, 576, 77],
      [0, 575, 81],
    ],
  ],
] as const;

/** The colour in each section belongs to the strip running down to the next section. */
type Slice = [y: number, width: number, depth: number, z: number, color: string, weights: Weights];
export function buildBody(joints: BodyBones, size: Proportions, age: CharacterAge) {
  const baby = age === "baby";
  const skin = complexion[age];
  const cage = new SkinCage();
  function bind(a: Bone, b?: Bone, share = 0): Weights {
    const weights = new Map([[joints.bones.indexOf(a), 1 - share]]);
    if (b) weights.set(joints.bones.indexOf(b), share);
    return weights;
  }
  function ring(count: number, x: number, [y, w, d, z, , weights]: Slice, sign = 1) {
    return Array.from({ length: count }, (_, i) => {
      const t = (2 * Math.PI * i) / count;
      return cage.vertex(sign * (x + Math.sin(t) * w), y, z - Math.cos(t) * d, weights);
    });
  }
  const lumbar = bind(joints.pelvis, joints.spine, 0.32);
  const waist = bind(joints.pelvis, joints.spine, 0.72);
  const body = bind(joints.spine);
  const throat = bind(joints.spine, joints.neck, 0.45);
  const hips = bind(joints.pelvis);
  const chest = size.chest;
  const top = baby ? romper : knit;
  const pants = baby ? romper : denim;

  // The two vertical openings in the upper torso are the first loops of the sleeves.
  // The front and back of the bottom loop continue into both legs via a shared gusset.
  const trunk: Slice[] = baby
    ? [
        [-10, 132, 114, 4, pants, hips],
        [24, 137, 118, 1, pants, lumbar],
        [63, 132, 119, -9, romper, waist],
        [94, 126, 114, -9, romper, body],
        [113, 119, 107, -8, romper, body],
        [131, 114, 100, -6, top, body],
        [159, 121, 93, -4, top, body],
        [184, 124, 88, 0, top, body],
        [207, 121, 79, 1, top, body],
        [225, 100, 68, 1, top, body],
        [232, 74, 62, 0, cream, body],
        [235, 67, 58, 0, gold, body],
        [238, 57, 52, 0, cream, body],
        [242, 51, 49, 0, skin, throat],
      ]
    : [
        [-18, 190, 132, 9, denim, hips],
        [28, 187, 133, 10, denim, lumbar],
        [43, 181, 130, 9, seam, lumbar],
        [47, 192, 134, 6, rib, waist],
        [76, 192, 135, 5, rib, waist],
        [86, 198, 143, 4, top, waist],
        [104, 206, 147, 4, top, body],
        [132, 201, 144, 3, top, body],
        [169, 197, 145, 0, top, body],
        [236, 191, 137, -2, top, body],
        [321, 205, 140, 0, top, body],
        [395, 226, 146, 1, top, body],
        [439, 232, 144, 1, top, body],
        [484, 230, 135, 5, top, body],
        [521, 213, 116, 7, top, body],
        [548, 178, 95, 8, top, body],
        [582, 63, 64, 8, skin, body],
        [596, 60, 61, 6, skin, throat],
      ];
  const underarm = baby ? 5 : 11;
  const torso = trunk.map((section, i) => {
    const row = ring(16, 0, section);
    if (i >= underarm && i <= underarm + 4) {
      for (const { side, shoulder } of [joints.left, joints.right]) {
        // The shared loop is partly controlled by the upper arm. Above the seam
        // these weights taper into the clavicle instead of moving the whole chest.
        const influence = [0.19, 0.32, 0.4, 0.37, 0.19][i - underarm]!;
        for (const j of [3, 4, 5]) {
          const angle = (j * Math.PI) / 8;
          row[side > 0 ? j : 16 - j] = cage.vertex(
            side * section[1] * Math.sin(angle),
            section[0],
            section[3] - section[2] * Math.cos(angle),
            bind(joints.spine, shoulder, influence),
          );
        }
      }
    }
    return row;
  });
  // Split the front and back UV panels exactly along the side seams. The
  // coordinates and normals of these boundary vertices are still shared.
  function joinPanels(lower: number[], upper: number[], front: string, flip = false, opening = false) {
    const back = front === knit ? fleece : front === denim ? denimBack : front;
    const omitted = (j: number) => opening && [3, 4, 11, 12].includes(j);
    if (front === back) {
      cage.bridge(lower, upper, front, flip, omitted);
      return;
    }
    const rear = (j: number) => j >= lower.length / 4 && j < (lower.length * 3) / 4;
    cage.bridge(lower, upper, front, flip, (j) => omitted(j) || rear(j));
    cage.bridge(lower, upper, back, flip, (j) => omitted(j) || !rear(j));
  }
  for (let i = 1; i < torso.length; i++) {
    const opening = i > underarm && i <= underarm + 4;
    let lower = torso[i - 1]!;
    if (!baby && i === underarm + 5) {
      for (const [shade, points] of hood) {
        const loop = lower.map((_, j) => {
          const [x, y, z] = points[Math.min(j, 16 - j)]!;
          return cage.vertex(j > 8 ? -x : x, y, z, body);
        });
        cage.bridge(lower, loop, shade);
        lower = loop;
      }
    }
    joinPanels(lower, torso[i]!, trunk[i]![4], false, opening);
  }
  // Transition from sixteen neck edges to thirty-two around the face. The
  // underside of the jaw shares the neck loop, so looking up stretches the throat.
  const headY = size.head + size.neck;
  const headZ = baby ? -16 : -12;
  let jaw = torso.at(-1)!;
  const earStart = baby ? -48 : -47;
  const earEnd = baby ? 7 : 17;
  const earRings: number[][] = [];
  for (const [y, width, depth, z = 0] of headSections[age].slice(2, -1)) {
    const above = ring(32, 0, [headY + y, width, depth, z + headZ, skin, bind(joints.neck)]);
    if (jaw.length === 16) {
      for (let i = 0; i < 16; i++)
        cage.face([jaw[i]!, above[i * 2]!, above[i * 2 + 1]!, above[(i * 2 + 2) % 32]!, jaw[(i + 1) % 16]!], skin);
    } else {
      for (let i = 0; i < 32; i++) {
        if (y > earStart && y <= earEnd && [7, 8, 23, 24].includes(i)) continue;
        const next = (i + 1) % 32;
        const front = i < 8 || i >= 24;
        const tint = baby ? scalp : front ? beard : skin;
        cage.face([jaw[i]!, above[i]!, above[next]!, jaw[next]!], tint);
      }
    }
    if (y >= earStart && y <= earEnd) earRings.push(above);
    jaw = above;
  }
  cage.face(jaw, baby ? scalp : skin, true);
  // The ears are extrusions of the side of the head. Fold the rim inward to
  // create the concha without attaching a second shell to the cheek.
  for (const side of [-1, 1]) {
    const at = (index: number) => (side === 1 ? index : 32 - index);
    let border = [
      ...earRings.map((row) => row[at(7)]!),
      earRings.at(-1)![at(8)]!,
      ...earRings.map((row) => row[at(9)]!).reverse(),
      earRings[0]![at(8)]!,
    ];
    const x = baby ? 134 : 120;
    const y = headY + (baby ? -20 : -14);
    for (const [offset, rx, ry, rz, z, shade] of [
      [0, 16, 32, 13, 3, skin],
      [6, 16, 32, 10, -5, skin],
      [7, 12, 25, 6, -10, skin],
      [7, 8, 19, 4, -10, "#f6ad8b"],
      [6, 6, 15, 3, -6, "#d87b5a"],
    ] as const) {
      const rim = border.map((_, i) => {
        const angle = ((i + 1) * Math.PI * 2) / border.length;
        return cage.vertex(
          side * (x + offset - Math.sin(angle) * rx - Math.cos(angle) * 3),
          y - ry * Math.cos(angle),
          headZ + z - rz * Math.sin(angle),
          bind(joints.neck),
        );
      });
      cage.bridge(rim, border, shade, side === -1);
      border = rim;
    }
    cage.face(border, "#e79475", side === -1);
  }
  const rise = baby ? 69 : 89;
  const gusset = [-1, 0, 1].map((k) => cage.vertex(0, -rise + Math.abs(k) * 9, k * rise * 0.58, hips));

  for (const { side, shoulder, elbow, wrist, hip, knee, ankle } of [joints.left, joints.right]) {
    const flip = side === -1;
    const column = (j: number) => (flip ? (16 - j) % 16 : j);
    const onSide = (i: number, j: number) => torso[underarm + i]![column(j)]!;
    const armOpening = [
      onSide(2, 3),
      onSide(3, 3),
      onSide(4, 3),
      onSide(4, 4),
      onSide(4, 5),
      onSide(3, 5),
      onSide(2, 5),
      onSide(1, 5),
      onSide(0, 5),
      onSide(0, 4),
      onSide(0, 3),
      onSide(1, 3),
    ];
    const upper = bind(shoulder);
    const lower = bind(elbow);
    const hand = bind(wrist);
    const bend = (t: number) => bind(shoulder, elbow, t);
    const shoulderBlend = bind(joints.spine, shoulder, 0.72);
    const e = chest - size.arm;
    const w = e - size.forearm;
    const arm: Slice[] = baby
      ? [
          [186, 48, 51, 0, cream, shoulderBlend],
          [167, 52, 54, 0, cream, upper],
          [145, 52, 52, 0, cream, upper],
          [137, 52, 52, 0, gold, upper],
          [129, 51, 51, 0, cream, upper],
          [126, 45, 46, 0, cream, upper],
          [117, 43, 44, 0, skin, upper],
          [e + 21, 42, 44, 1, skin, bend(0.12)],
          [e, 43, 45, 2, skin, bend(0.5)],
          [e - 20, 43, 44, 2, skin, bend(0.88)],
          [e - 43, 41, 42, 1, skin, lower],
          [w + 21, 34, 35, 0, skin, lower],
          [w + 7, 29, 31, 0, skin, bind(elbow, wrist, 0.2)],
        ]
      : [
          [486, 73, 82, 0, fleece, shoulderBlend],
          [461, 78, 86, 0, fleece, upper],
          [399, 76, 81, 3, fleece, upper],
          [335, 70, 74, 5, fleece, upper],
          [271, 64, 68, 4, fleece, upper],
          [e + 31, 63, 66, 1, fleece, bend(0.13)],
          [e, 66, 68, 2, fleece, bend(0.5)],
          [e - 31, 61, 64, 0, fleece, bend(0.87)],
          [e - 70, 69, 72, -3, fleece, lower],
          [e - 105, 66, 70, -3, fleece, lower],
          [w + 89, 59, 62, 0, fleece, lower],
          [w + 66, 63, 65, 0, fleece, lower],
          [w + 49, 56, 59, 0, fleece, lower],
          [w + 46, 49, 52, 0, rib, lower],
          [w + 19, 46, 49, 0, rib, lower],
          [w + 10, 43, 48, 0, rib, lower],
          [w + 7, 32, 38, 0, rib, lower],
        ];
    const scale = baby ? 0.56 : 1;
    const palm = (y: number, x: number, z: number): Slice => [w + y * scale, x * scale, z * scale, 0, skin, hand];
    arm.push(
      [w, 32 * scale, 39 * scale, 0, skin, bind(elbow, wrist, 0.52)],
      palm(-25, 34, 46),
      palm(-48, 32, 51),
      palm(-69, 27, 50),
      palm(-82, 24, 46),
    );
    const sleeve = arm.map((section, i) => {
      if (i > 1) return ring(12, size.shoulder, section, side);
      // Tilt the first two sleeve loops away from the armpit to round the deltoid.
      const slope = i === 0 ? 0.68 : 0.23;
      return Array.from({ length: 12 }, (_, j) => {
        const t = (j * Math.PI) / 6;
        const dx = Math.sin(t) * section[1];
        return cage.vertex(
          side * (size.shoulder + dx * (1 - 0.34 * slope)),
          section[0] + dx * slope,
          section[3] - Math.cos(t) * section[2],
          section[5],
        );
      });
    });
    for (let i = 0; i < sleeve.length; i++) {
      const thumb = i >= sleeve.length - 3 && i <= sleeve.length - 2;
      cage.bridge(sleeve[i]!, sleeve[i - 1] ?? armOpening, arm[i]![4], flip, (j) => thumb && (j === 11 || j === 0));
    }

    // Each digit grows straight out of the palm. Shared webs keep the knuckles
    // continuous while the tips curl slightly inwards towards the body.
    function digit(root: number[], x: number, z: number, y: number, length: number, radius: number, thumb = false) {
      let last = root;
      for (const t of [0.22, 0.62, 0.87, 1]) {
        const r = radius * (t === 1 ? 0.53 : t === 0.87 ? 0.9 : 1);
        const curl = (baby ? 11 : 19) * t * t;
        const next = last.map((_, i) => {
          const a = (2 * Math.PI * i) / root.length;
          return cage.vertex(
            side * (size.shoulder + scale * (x + Math.sin(a) * r - curl)),
            w + scale * (y - t * length),
            scale * (z - Math.cos(a) * r - (thumb ? 22 * t : 0)),
            hand,
          );
        });
        cage.bridge(next, last, skin, flip);
        last = next;
      }
      cage.face(last, skin, flip);
    }
    const fingers = sleeve.at(-1)!;
    const thumbTop = sleeve.at(-4)!;
    const thumbMid = sleeve.at(-3)!;
    const thumbBase = sleeve.at(-2)!;
    digit(
      [thumbTop[0]!, thumbTop[1]!, thumbMid[1]!, thumbBase[1]!, thumbBase[0]!, thumbBase[11]!, thumbMid[11]!, thumbTop[11]!],
      -5,
      -44,
      -44,
      54,
      16,
      true,
    );
    for (const [i, loop] of [
      [0, 1, 2, 10, 11],
      [2, 3, 9, 10],
      [3, 4, 8, 9],
      [4, 5, 6, 7, 8],
    ].entries()) {
      digit(
        loop.map((index) => fingers[index]!),
        0,
        -34.5 + 23 * i,
        -80,
        [61, 68, 62, 48][i]!,
        13,
      );
    }

    const hipOpening = [
      ...Array.from({ length: 8 }, (_, i) => torso[0]![column(i + 1)]!),
      ...gusset.slice().reverse(),
      torso[0]![0]!,
    ];
    const thigh = bind(hip);
    const shin = bind(knee);
    const foot = bind(ankle);
    const flex = (t: number) => bind(hip, knee, t);
    const k = -size.thigh;
    const a = k - size.calf;
    const leg: Slice[] = baby
      ? [
          [-40, 69, 85, 1, pants, bind(joints.pelvis, hip, 0.61)],
          [-70, 67, 72, 0, pants, thigh],
          [-86, 66, 68, 0, trim, thigh],
          [-91, 62, 64, 0, gold, thigh],
          [-94, 54, 56, 0, trim, thigh],
          [k + 25, 53, 55, 0, skin, flex(0.07)],
          [k, 54, 56, -2, skin, flex(0.5)],
          [k - 25, 51, 54, 0, skin, flex(0.93)],
          [k - 42, 48, 50, 1, skin, shin],
          [a + 51, 40, 42, 2, skin, shin],
          [a + 46, 45, 46, 0, cream, shin],
          [a + 36, 45, 46, 0, cream, shin],
          [a + 28, 43, 44, 0, "#3299b7", shin],
          [a + 21, 42, 43, 0, cream, shin],
          [a + 14, 41, 42, 0, gold, shin],
          [a, 41, 44, -2, cream, bind(knee, ankle, 0.55)],
          [a - 7, 43, 58, -16, cream, foot],
          [a - 14, 46, 70, -28, cream, foot],
          [a - 30, 45, 70, -28, cream, foot],
          [a - 42, 39, 62, -27, "#3095ad", foot],
          [a - 44, 31, 52, -27, "#3095ad", foot],
        ]
      : [
          [-62, 95, 119, 4, pants, bind(joints.pelvis, hip, 0.7)],
          [-118, 94, 106, 0, pants, thigh],
          [-180, 89, 97, 0, pants, thigh],
          [-267, 79, 87, -4, pants, thigh],
          [k + 66, 74, 80, -6, pants, thigh],
          [k + 32, 73, 78, -7, pants, flex(0.13)],
          [k, 73, 80, -8, pants, flex(0.5)],
          [k - 35, 71, 74, -4, pants, flex(0.86)],
          [k - 84, 71, 76, 4, pants, shin],
          [k - 127, 69, 75, 8, pants, shin],
          [a + 123, 57, 62, 3, pants, shin],
          [a + 85, 58, 62, 3, pants, shin],
          [a + 77, 63, 66, 1, seam, shin],
          [a + 69, 63, 65, 1, cuff, shin],
          [a + 40, 61, 62, 0, cuff, shin],
          [a + 37, 44, 49, 0, seam, shin],
          [a + 28, 42, 48, 0, rib, bind(knee, ankle, 0.25)],
          [a + 20, 55, 66, -5, shoe, bind(knee, ankle, 0.52)],
          [a, 60, 81, -13, shoe, foot],
          [a - 22, 65, 106, -36, shoe, foot],
          [a - 31, 69, 133, -61, shoe, foot],
          [a - 43, 70, 142, -67, shoe, foot],
          [a - 62, 71, 145, -68, shoe, foot],
          [a - 66, 74, 149, -68, sole, foot],
          [a - 85, 74, 149, -68, sole, foot],
          [a - 92, 71, 145, -68, tread, foot],
          [a - 94, 65, 136, -68, tread, foot],
        ];
    let previous = hipOpening;
    for (const section of leg) {
      const row = ring(12, size.hip, section, side);
      joinPanels(row, previous, section[4], flip);
      previous = row;
    }
    cage.face(previous, baby ? "#3095ad" : tread, flip);
  }
  const headJoint = joints.bones.indexOf(joints.neck);
  return cage.build((p, weights) => (weights.has(headJoint) ? sculptFace(age, p, headY, headZ) : undefined));
}
