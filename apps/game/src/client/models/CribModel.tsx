import { CatmullRomCurve3, ExtrudeGeometry, Shape, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { requireSolidFurnitureDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { DrapedThrow, Pillow } from "./Textiles.tsx";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  getToyMaterial,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCylinder,
} from "./toy-primitives.tsx";

/** Slatted maple cot. Only the mobile rises above the top rails, over the mattress. */
const { footprint, heightInMetres: railTop } = requireSolidFurnitureDefinition("nurseryCrib");
const { widthAlongX: width, depthAlongZ: depth } = footprint;
const halfX = width / 2 - 0.035;
const halfZ = depth / 2 - 0.035;
const cream = "#fff4d9";
const maple = "#da9659";
const sage = "#659988";
const mattressTop = 0.36;

// Even spacing on each run avoids a narrow last slot. A single mesh for all the slats.
const spindles = (() => {
  const pieces: ColouredPieceDescription[] = [];
  for (const side of [-1, 1]) {
    for (const longSide of [true, false]) {
      const halfLength = longSide ? halfX : halfZ;
      const slots = Math.round((halfLength * 2) / 0.1);
      for (let i = 1; i < slots; i++) {
        const offset = halfLength * ((2 * i) / slots - 1);
        const y = (railTop + 0.19) / 2;
        pieces.push({
          shape: "box",
          size: longSide ? [0.033, railTop - 0.28, 0.021] : [0.021, railTop - 0.28, 0.033],
          centre: longSide ? [offset, y, side * halfZ] : [side * halfX, y, offset],
          color: cream,
        });
      }
    }
  }
  return buildMergedColouredGeometry(pieces);
})();

const mobileArm = new TubeGeometry(
  new CatmullRomCurve3([
    new Vector3(0, -0.035, -halfZ),
    new Vector3(0, 0.45, -halfZ),
    new Vector3(0, 0.616, -0.29),
    new Vector3(0, 0.644, -0.08),
    new Vector3(0, 0.612, -0.013),
  ]),
  16,
  0.017,
  7,
);
const hoop = new TorusGeometry(0.184, 0.01, 6, 24);
const star = (() => {
  const outline = new Shape();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI * i) / 5;
    const radius = i % 2 === 0 ? 0.066 : 0.034;
    const x = radius * Math.sin(angle);
    const y = radius * Math.cos(angle);
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  return new ExtrudeGeometry(outline, { depth: 0.014, bevelSegments: 1, bevelSize: 0.005, bevelThickness: 0.006 });
})();

function CribMobile() {
  return (
    <group position={[-0.369, railTop, 0]}>
      <mesh geometry={mobileArm} material={getToyMaterial({ color: maple })} />
      <ToyCylinder radius={0.031} height={0.062} position={[0, 0.019, -halfZ]} color={sage} />
      <ToyCylinder radius={0.005} height={0.32} position={[0, 0.456, -0.013]} color="#855234" isTiny />
      <ToyBall radius={0.027} isTiny position={[0, 0.602, -0.013]} color="#ba7641" />
      <mesh
        geometry={hoop}
        material={getToyMaterial({ color: maple })}
        position={[0, 0.495, -0.013]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <ToyCylinder
            radius={0.005}
            height={0.214}
            position={[side * 0.092, 0.55, -0.013]}
            rotation={[0, 0, side * 1.029]}
            color="#945737"
            isTiny
          />
          <ToyCylinder radius={0.005} height={0.178} position={[side * 0.184, 0.406, -0.013]} color="#945737" isTiny />
          <mesh
            geometry={star}
            material={getToyMaterial({ color: side === 1 ? "#e88057" : "#ffc246" })}
            position={[side * 0.184, 0.305, -0.013]}
            rotation={[-0.345, 0.1, side * 0.26]}
          />
          <ToyCylinder radius={0.005} height={0.105} position={[0, 0.445, -0.013 + side * 0.184]} color="#945737" isTiny />
          <ToyBall radius={0.034} position={[0, 0.372, -0.013 + side * 0.184]} color={sage} isTiny />
          <ToyBall radius={0.051} position={[0.061 * side, 0.248, 0]} color={cream} />
        </group>
      ))}
      <ToyBall radius={0.072} position={[0, 0.27, 0]} color={cream} />
      <ToyBall radius={0.039} stretch={[1.83, 1, 1]} position={[0, 0.231, 0]} color={cream} isTiny />
    </group>
  );
}

function TeddyBear() {
  const fur = "#ba7245";
  const muzzle = "#f6c68b";
  return (
    <group position={[0.365, mattressTop, 0.081]} rotation={[-0.225, -0.05, 0]} scale={0.97}>
      <ToyBall radius={0.104} stretch={[1, 1.15, 0.92]} position={[0, 0.103, 0]} color={fur} />
      <ToyBall radius={0.072} stretch={[1, 1.07, 0.48]} position={[0, 0.099, 0.076]} color={muzzle} />
      <ToyCylinder radius={0.094} height={0.038} position={[0, 0.192, 0]} color={sage} />
      <ToyBall radius={0.114} stretch={[1.05, 1, 0.965]} position={[0, 0.294, 0]} color={fur} />
      <ToyBall radius={0.052} stretch={[1.18, 0.82, 0.75]} position={[0, 0.27, 0.097]} color={muzzle} />
      <ToyBall radius={0.019} stretch={[1.3, 0.9, 0.6]} position={[0, 0.279, 0.135]} color="#65372a" isTiny />
      {[-1, 1].map((side) => (
        <group key={side}>
          <ToyBall radius={0.048} position={[side * 0.085, 0.373, 0]} color={fur} isTiny />
          <ToyBall radius={0.031} stretch={[1, 1, 0.53]} position={[side * 0.085, 0.376, 0.033]} color={muzzle} isTiny />
          <ToyBall radius={0.012} position={[side * 0.045, 0.306, 0.104]} color={toyPalette.eyeDark} isTiny />
          <ToyBall
            radius={0.041}
            stretch={[1, 1.63, 1]}
            position={[side * 0.108, 0.132, 0.041]}
            rotation={[-0.72, 0, side * 0.31]}
            color={fur}
            isTiny
          />
          <ToyBall radius={0.057} stretch={[1, 1, 1.17]} position={[side * 0.079, 0.051, 0.089]} color={fur} isTiny />
          <ToyBall radius={0.036} stretch={[1, 1, 0.42]} position={[side * 0.079, 0.051, 0.143]} color={muzzle} isTiny />
        </group>
      ))}
    </group>
  );
}

export function CribModel() {
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          {[-1, 1].map((end) => (
            <group key={end} position={[side * halfX, 0, end * halfZ]}>
              <ToyCylinder
                radius={0.024}
                topRadius={0.035}
                height={0.194}
                position={[0, 0.097, 0]}
                color={maple}
                radialSegments={8}
              />
              <ToyBlock
                size={[0.069, railTop - 0.194, 0.069]}
                cornerRadius={0.024}
                position={[0, (railTop + 0.106) / 2, 0]}
                color={cream}
                castShadow
              />
              <ToyCylinder radius={0.035} height={0.054} position={[0, railTop - 0.027, 0]} color={maple} />
            </group>
          ))}
          <ToyBlock
            size={[2 * halfX, 0.051, 0.058]}
            cornerRadius={0.018}
            position={[0, railTop - 0.027, side * halfZ]}
            color={maple}
            castShadow
          />
          <ToyBlock
            size={[0.058, 0.051, 2 * halfZ]}
            cornerRadius={0.018}
            position={[side * halfX, railTop - 0.027, 0]}
            color={maple}
            castShadow
          />
          <ToyBlock size={[2 * halfX, 0.102, 0.052]} position={[0, 0.201, side * halfZ]} color={cream} />
          <ToyBlock size={[0.052, 0.102, 2 * halfZ]} position={[side * halfX, 0.201, 0]} color={cream} />
        </group>
      ))}
      <MergedColouredMesh geometry={spindles} castShadow />
      <ToyBlock
        size={[width - 0.084, 0.117, depth - 0.084]}
        cornerRadius={0.047}
        position={[0, mattressTop - 0.0585, 0]}
        color="#a7d3c4"
        castShadow
        receiveShadow
      />
      <group position={[-0.418, mattressTop + 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.92, 1.19, 0.7]}>
        <Pillow color="#fff6dd" />
      </group>
      <group position={[-0.055, railTop, halfZ]}>
        <DrapedThrow color="#e98c58" width={0.402} railDepth={0.058} />
      </group>
      <CribMobile />
      <TeddyBear />
    </group>
  );
}
