import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils, type Mesh } from "three";
import { type CharacterActionState, getQuickActionStrength } from "./action-poses.ts";
import { eyeMaterial, makeEyes } from "./animated-eyes.ts";
import { CharacterGeometry } from "./character-geometry.ts";
import { easeTowards } from "./character-motion.ts";
import type { CharacterAge as Age } from "./character-rig.ts";
import { faceDepth } from "./head-sculpt.ts";
import { MergedColouredMesh, vertexColoredToyMaterial } from "./toy-primitives.tsx";

type Expression = "neutral" | "happy" | "crying" | "roaring" | "tired" | "curious";

const hair = "#502923";
const brows = "#603127";

function hairAndNostrils(age: Age) {
  const baby = age === "baby";
  const m = new CharacterGeometry();
  for (const s of [-1, 1]) {
    const noseX = s * (baby ? 9 : 12);
    m.oval("#b35c48", [noseX, -48, faceDepth(age, noseX, -48) - 1], [3.6, 1.8, 1.6], [0, -s * 0.55, s * 0.18], 8);
  }
  if (baby) {
    // Loose black waves following the hairline, thinnest at the tips.
    m.stroke(
      "#201e24",
      [
        [-65, 112, -45, 0.1],
        [-37, 113, -79, 7],
        [-14, 99, -103, 7],
        [8, 96, -110, 5],
        [24, 82, -114, 3],
        [17, 76, -117, 0.1],
      ],
      8,
      3,
    );
    m.stroke(
      "#302a30",
      [
        [-14, 119, -82, 0.2],
        [7, 112, -95, 6],
        [37, 101, -99, 6],
        [52, 91, -96, 4],
        [53, 78, -102, 0.2],
      ],
      8,
      3,
    );
    m.stroke(
      "#1a181e",
      [
        [23, 126, -61, 0.1],
        [47, 113, -75, 6],
        [64, 96, -85, 5],
        [78, 89, -80, 4],
        [87, 90, -75, 0.1],
      ],
      8,
      3,
    );
    for (const s of [-1, 1]) {
      m.stroke("#25212b", [
        [s * 106, 81, -14, 0.1],
        [s * 116, 70, -45, 5],
        [s * 119, 51, -58, 5],
        [s * 123, 33, -48, 3],
        [s * 119, 25, -55, 0.1],
      ]);
      m.stroke("#28242c", [
        [s * 112, 78, 23, 0.1],
        [s * 124, 59, 42, 4],
        [s * 127, 45, 41, 4],
        [s * 132, 30, 27, 0.1],
      ]);
    }
  } else {
    for (const s of [-1, 1]) {
      // Swept moustache follows the philtrum, leaving room for the animated lip.
      m.stroke(
        "#4b2c27",
        [
          [0, -56, -128, 2],
          [s * 12, -57, -123, 6],
          [s * 28, -56, -118, 6],
          [s * 44, -61, -110, 4],
          [s * 53, -68, -102, 0.1],
        ],
        9,
        3,
      );
      m.stroke(
        "#885f4e",
        [
          [s * 4, -54, -129, 0.1],
          [s * 13, -54, -129, 1.3],
          [s * 30, -55, -123, 0.2],
        ],
        6,
      );
    }
    // Fitted hairline. The crown sweeps left, and the back falls down to the nape.
    m.loft(
      hair,
      [
        [0, 109, 111],
        [7, 124, 127],
        [31, 131, 141],
        [62, 123, 133],
        [83, 108, 119],
        [97, 72, 92],
        [105, 0, 0],
      ],
      32,
      (p, c, theta) => {
        const k = p.y / 105;
        const front = Math.cos(theta);
        const edge = front > 0 ? 7 + Math.sqrt(front) * 70 : 7 + front * 95;
        const taper = 1 - 0.24 * (1 - k) * Math.max(0, front);
        p.x *= taper;
        p.z *= taper;
        p.y = edge + (178 - edge) * k;
        p.z += 10;
        p.x -= k * 12;
        c.multiplyScalar(0.76 + 0.34 * k + 0.09 * Math.cos(12 * theta + k * 5));
      },
    );
    for (const s of [-1, 1]) {
      m.stroke(
        "#45251f",
        [
          [100 * s, 82, -21, 5],
          [113 * s, 47, -27, 18],
          [117 * s, 14, -28, 10],
          [114 * s, -19, -28, 3],
        ],
        10,
        3,
      );
      m.stroke(
        "#673625",
        [
          [84 * s, 108, -47, 1],
          [109 * s, 80, -41, 19],
          [121 * s, 61, 0, 12],
          [119 * s, 39, 47, 0.1],
        ],
        10,
      );
    }
    m.stroke(
      "#612e22",
      [
        [72, 103, -57, 8],
        [36, 132, -71, 35],
        [-18, 133, -85, 44],
        [-72, 110, -71, 36],
        [-108, 74, -46, 19],
        [-117, 35, -34, 0.2],
      ],
      14,
      3,
    );
    m.stroke(
      "#733a2b",
      [
        [62, 103, -78, 2],
        [39, 113, -104, 24],
        [6, 103, -117, 28],
        [-45, 88, -108, 24],
        [-82, 74, -83, 12],
        [-101, 49, -62, 0.1],
      ],
      12,
      3,
    );
    m.stroke(
      "#925438",
      [
        [36, 111, -124, 0.3],
        [7, 106, -142, 4],
        [-35, 93, -134, 5],
        [-67, 80, -112, 0.3],
      ],
      7,
      3,
    );
    m.stroke(
      "#502a22",
      [
        [61, 110, -79, 3],
        [76, 104, -81, 23],
        [99, 78, -66, 19],
        [110, 50, -54, 8],
        [113, 33, -41, 0.1],
      ],
      12,
      3,
    );
    m.stroke(
      "#71392e",
      [
        [46, 126, -81, 1],
        [2, 155, -69, 26],
        [-49, 153, -44, 29],
        [-93, 122, -7, 16],
        [-113, 89, 22, 0.1],
      ],
      12,
      3,
    );
  }
  return m.build();
}

function expression(age: Age, mood: Expression) {
  const m = new CharacterGeometry();
  const baby = age === "baby";
  const cry = mood === "crying";
  const roar = mood === "roaring";
  const tired = mood === "tired";
  const grin = mood === "happy";
  const curious = mood === "curious";
  for (const s of [-1, 1]) {
    const arch = (baby ? 23 : 31) + (curious ? (s === 1 ? 12 : 5) : grin ? 4 : tired ? -4 : 0);
    const inner = arch + (cry || tired ? 13 : roar ? -18 : -2);
    const outer = arch + (cry || tired ? -8 : roar ? 5 : -5);
    m.stroke(
      baby ? "#433239" : brows,
      [
        [21 * s, inner, faceDepth(age, 21, inner), 0.5],
        [34 * s, inner + 3, faceDepth(age, 34, inner + 3) - 2, baby ? 3.4 : 6],
        [55 * s, arch + 6, faceDepth(age, 55, arch + 6) - 2, baby ? 4 : 6],
        [72 * s, outer + 3, faceDepth(age, 72, outer + 3) - 1, 3],
        [79 * s, outer - 4, faceDepth(age, 79, outer - 4), 0.2],
      ],
      8,
    );
  }
  const y = -75;
  const halfWidth = roar ? 42 : cry ? 31 : curious ? 16 : grin ? (baby ? 35 : 40) : baby ? 23 : 31;
  const height = roar ? 23 : cry ? 18 : curious ? 9 : grin ? (baby ? 13 : 8) : 1.6;
  const lift = cry || tired ? -8 : grin ? 10 : curious ? 0 : 2.4;
  // Build concentric lip, mouth and tongue surfaces following the curve of the jaw.
  function lip(color: string, width: number, h: number, dy: number, offset: number) {
    m.loft(
      color,
      [
        [-h, 0.1, 0.1],
        [-h * 0.88, width * 0.49, 1],
        [-h * 0.5, width * 0.85, 1.6],
        [0, width, 2],
        [h * 0.66, width * 0.87, 1.6],
        [h * 0.95, width * 0.52, 0.8],
        [h, 0.1, 0.1],
      ],
      20,
      (p) => {
        p.y += y + dy + lift * (p.x / halfWidth) ** 2;
        p.z += faceDepth(age, p.x, p.y) - offset;
      },
    );
  }
  lip("#b6594d", halfWidth + 1, height + 1.8, 0, 1);
  lip("#5a202a", halfWidth, height, 0, 3);
  lip("#f87672", halfWidth * 0.68, height * 0.34, -height * 0.55, height > 2 ? 5 : -1);
  lip("#fff9e8", baby ? 11 : 30, baby ? 4 : 3, height * 0.8, grin ? 6 : -3);
  return m.build();
}

function expressionRig(age: Age) {
  const neutral = expression(age, "neutral");
  const shapes = (["happy", "curious", "tired", "crying", "roaring"] as const).map((name) => expression(age, name));
  neutral.morphAttributes.position = shapes.map((shape) => shape.getAttribute("position"));
  neutral.morphAttributes.normal = shapes.map((shape) => shape.getAttribute("normal"));
  return neutral;
}

function tears() {
  const m = new CharacterGeometry();
  for (const s of [-1, 1]) {
    m.stroke(
      "#75cbf9",
      [
        [63 * s, -16, -111, 1],
        [65 * s, -27, -118, 6],
        [68 * s, -49, -122, 4],
        [72 * s, -71, -114, 8],
        [72 * s, -79, -107, 0.2],
      ],
      10,
      3,
    );
    m.oval("#fffefa", [69 * s, -69, -121], [2, 3, 1]);
  }
  return m.build();
}

function partyHat(baby: boolean) {
  const m = new CharacterGeometry();
  const fabric = baby ? "#23a5ce" : "#eb536d";
  m.loft(
    fabric,
    [
      [-8, 0, 0],
      [-8, 61, 61],
      [132, 3, 3],
      [133, 0, 0],
    ],
    24,
  );
  m.loft(
    "#ffba28",
    [
      [-7, 59, 59],
      [-6, 64, 64],
      [2, 65, 65],
      [10, 62, 62],
      [12, 56, 56],
    ],
    24,
  );
  for (const y of [38, 77]) {
    const r = 61 - ((y + 8) * 58) / 140;
    m.loft(
      "#fff3d1",
      [
        [y - 6, r + 3, r + 3],
        [y + 6, r - 1.7, r - 1.7],
      ],
      24,
    );
  }
  m.oval("#ffc430", [0, 133, 0], [23, 23, 23], [0, 0, 0], 14);
  return m.build();
}

const hairstyles = { baby: hairAndNostrils("baby"), adult: hairAndNostrils("adult") };
const hats = { baby: partyHat(true), adult: partyHat(false) };
const expressions = { baby: expressionRig("baby"), adult: expressionRig("adult") };
const tearDrops = tears();
const detail = { skipOutline: true };

function pulse(t: number, start: number, peak: number, end: number) {
  return MathUtils.smoothstep(t, start, peak) - MathUtils.smoothstep(t, peak, end);
}

/** The face sits on the neck bone. Brows and lips share the five expression
 * targets, while the two eyelids close independently of where the eyes look. */
export function CharacterHead({
  age,
  mood,
  actions,
  carrying = false,
  sleeping = false,
}: {
  age: Age;
  mood: Expression;
  actions?: CharacterActionState | undefined;
  carrying?: boolean;
  sleeping?: boolean;
}) {
  const features = useRef<Mesh>(null);
  const eyes = useMemo(() => makeEyes(age), [age]);
  const baby = age === "baby";
  const gaze = useRef({
    x: 0,
    y: 0,
    open: sleeping ? 0 : 1,
    clock: baby ? 0 : 4.2,
    hold: 0,
    nextBlink: baby ? 1.6 : 3.2,
    blinkAge: 1,
    lookX: 0,
    lookY: 0,
  });
  useFrame(({ clock }, dt) => {
    const weights = features.current?.morphTargetInfluences;
    if (!weights) return;
    const delta = Math.min(0.1, dt);
    const state = gaze.current;
    state.clock += delta;
    state.hold -= delta;
    state.nextBlink -= delta;
    state.blinkAge += delta;
    // Small saccades with still fixation periods. The upper lid closes more
    // quickly than it reopens. The occasional second blink follows closely.
    if (state.hold <= 0) {
      state.lookX = (Math.random() - 0.5) * (baby ? 7 : 5);
      state.lookY = (Math.random() - 0.5) * 3;
      state.hold = 0.7 + Math.random() * 2.3;
    }
    if (state.nextBlink <= 0) {
      state.blinkAge = 0;
      state.nextBlink = Math.random() < 0.12 ? 0.34 : 2.4 + Math.random() * 3.8;
    }
    const blink = pulse(state.blinkAge, 0, 0.078, 0.216);
    const activity = actions?.heldActivity;
    const struggling = activity === "struggling" || activity === "slipping";
    const working = !!activity && !struggling;
    const quick = getQuickActionStrength(actions?.quickAction ?? null, performance.now() / 1000);
    const focused = working || quick > 0.2;
    const cry = mood === "crying";
    const roar = mood === "roaring";
    const tired = mood === "tired";
    const idle = state.clock % (baby ? 8.7 : 11.8);
    const grin = pulse(idle, 1.1, 2, 3.7);
    const interest = pulse(idle, 5.1, 5.7, 6.6);
    const t = clock.elapsedTime;
    const speech = 0.48 + 0.32 * Math.sin(16 * t) + 0.18 * Math.sin(11 * t);
    let smile = 0,
      curious = 0,
      worry = 0,
      crying = 0,
      roaring = 0;
    if (!sleeping) {
      if (cry) crying = 0.72 + 0.26 * Math.sin(t * 5.6);
      else if (roar) roaring = 0.89 + 0.1 * Math.sin(t * 13);
      else if (struggling || tired) worry = 0.73 + 0.22 * Math.sin(t * 3.1);
      else if (activity === "soothing") smile = 0.48 + 0.26 * Math.sin(t * 2.4);
      else if (activity === "talking" || activity === "chewing") curious = speech;
      else if (focused) curious = quick * 0.63;
      else {
        smile = Math.max(grin * (baby ? 0.9 : 0.55), carrying ? 0.72 * pulse(idle, 0, 0.8, 2.1) : 0);
        curious = interest * (baby ? 0.92 : 0.5);
      }
    }
    const amount = 1 - Math.exp(-delta * (working ? 17 : 10));
    weights[0] = weights[0]! + (smile - weights[0]!) * amount;
    weights[1] = weights[1]! + (curious - weights[1]!) * amount;
    weights[2] = weights[2]! + (worry - weights[2]!) * amount;
    weights[3] = weights[3]! + (crying - weights[3]!) * amount;
    weights[4] = weights[4]! + (roaring - weights[4]!) * amount;
    const aperture = sleeping || cry ? 0 : tired ? 0.68 : 1 - 0.14 * smile + 0.08 * curious - 0.17 * roaring;
    state.open = easeTowards(state.open, aperture, 14, delta);
    const watchingCyrus = carrying && !baby && idle < 8;
    state.x = easeTowards(state.x, watchingCyrus ? -3 : focused ? 0 : state.lookX, 24, delta);
    state.y = easeTowards(state.y, watchingCyrus || focused ? -3.4 : state.lookY + 1, 22, delta);
    eyes.pose(Math.max(0.001, state.open * (1 - blink)), state.x, state.y);
  });
  return (
    <>
      <MergedColouredMesh geometry={hairstyles[age]} castShadow />
      <mesh geometry={eyes.geometry} material={eyeMaterial(age)} userData={detail} />
      <mesh ref={features} args={[expressions[age], vertexColoredToyMaterial]} userData={detail} />
      {mood === "crying" && <mesh geometry={tearDrops} material={vertexColoredToyMaterial} userData={detail} />}
      <MergedColouredMesh
        geometry={hats[age]}
        position={baby ? [-0.071, 0.128, -0.004] : [0.051, 0.166, 0.02]}
        rotation={baby ? [-0.06, 0, 0.51] : [0.1, 0, -0.27]}
        castShadow
      />
    </>
  );
}
