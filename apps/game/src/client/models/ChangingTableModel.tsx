import { brass, PumpSoap } from "./FixtureDetails.tsx";
import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * A low, double-sided changing dresser. Both cameras look over its south face.
 * Leave the middle of the pad clear for the diaper animation at station height.
 */
const { footprint, heightInMetres: padTop } = requireStationDefinition("nurseryChangingTable");
const { widthAlongX: width, depthAlongZ: depth } = footprint;
const maple = "#d8985b";
const sage = "#70a598";
const bodyBottom = 0.087;
const bodyTop = padTop - 0.094;
const drawerHeight = (bodyTop - bodyBottom - 0.06) / 3;
const worktop = padTop - 0.052;

function NurserySupplies() {
  return (
    <group position={[width / 2 - 0.14, worktop, 0]}>
      <PumpSoap position={[-0.058, 0, -0.161]} color="#eb946d" />
      <ToyCylinder radius={0.037} height={0.126} position={[0.05, 0.063, -0.146]} color="#fff2d4" />
      <ToyCylinder radius={0.036} height={0.024} position={[0.05, 0.135, -0.146]} color={sage} />
      {[0, 1, 2].map((level) => (
        <group key={level} rotation={[0, (level - 1) * 0.086, 0]} position={[0, 0.021 + level * 0.041, -0.022]}>
          <ToyBlock size={[0.205, 0.041, 0.126]} cornerRadius={0.02} color={toyPalette.white} />
          <ToyBlock size={[0.111, 0.021, 0.04]} position={[0, 0, 0.051]} color="#a8d6dc" />
        </group>
      ))}
      {/* Box of wipes, one corner of the next tissue poking out. */}
      <ToyBlock size={[0.207, 0.081, 0.126]} cornerRadius={0.023} position={[0, 0.041, 0.135]} color="#538fa6" />
      <ToyBlock size={[0.117, 0.015, 0.066]} cornerRadius={0.006} position={[0, 0.084, 0.135]} color="#afd3cc" />
      <ToyBlock
        size={[0.064, 0.085, 0.018]}
        position={[0, 0.108, 0.132]}
        rotation={[-0.31, 0.15, 0.28]}
        color={toyPalette.white}
      />
    </group>
  );
}

export function ChangingTableModel() {
  return (
    <group>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <ToyCylinder
            key={`${x},${z}`}
            radius={0.033}
            topRadius={0.047}
            height={bodyBottom + 0.012}
            position={[x * (width / 2 - 0.09), bodyBottom / 2, z * (depth / 2 - 0.089)]}
            color={maple}
            radialSegments={8}
          />
        )),
      )}
      <ToyBlock
        size={[width - 0.03, bodyTop - bodyBottom, depth - 0.068]}
        cornerRadius={0.028}
        position={[0, (bodyTop + bodyBottom) / 2, 0]}
        color="#4b7d75"
        castShadow
        receiveShadow
      />
      {[-1, 1].map((side) => (
        <group key={side} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
          {[0, 1, 2].map((row) => (
            <group key={row} position={[0, bodyBottom + 0.03 + (row + 0.5) * drawerHeight, depth / 2 - 0.023]}>
              <ToyBlock size={[width - 0.103, drawerHeight - 0.014, 0.026]} cornerRadius={0.012} color={sage} />
              <ToyBlock size={[width - 0.157, drawerHeight - 0.063, 0.008]} position={[0, 0, 0.013]} color="#86b9a5" />
              {[-0.235, 0.235].map((x) => (
                <group key={x} position={[x, 0, 0.022]}>
                  <ToyCylinder radius={0.025} height={0.014} rotation={[Math.PI / 2, 0, 0]} color="#98633d" isTiny />
                  <ToyBall radius={0.025} stretch={[1, 1, 0.78]} position={[0, 0, 0.019]} {...brass} isTiny />
                </group>
              ))}
            </group>
          ))}
        </group>
      ))}
      <ToyBlock
        size={[width, worktop - bodyTop, depth]}
        cornerRadius={0.019}
        position={[0, (worktop + bodyTop) / 2, 0]}
        color={maple}
        receiveShadow
      />
      <group position={[-0.117, worktop, 0]}>
        <ToyBlock
          size={[width - 0.31, padTop - worktop, depth - 0.046]}
          cornerRadius={0.025}
          position={[0, (padTop - worktop) / 2, 0]}
          color="#fff0cc"
          receiveShadow
        />
        {[-1, 1].map((side) => (
          <ToyBlock
            key={side}
            size={[width - 0.304, 0.099, 0.062]}
            cornerRadius={0.031}
            position={[0, 0.05, side * (depth / 2 - 0.053)]}
            color="#e58c61"
          />
        ))}
      </group>
      <NurserySupplies />
    </group>
  );
}
