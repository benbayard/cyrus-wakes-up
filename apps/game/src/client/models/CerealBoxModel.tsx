import { requireTippableDefinition, type TippableModelProps, toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  createDecorationRandom,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
} from "./toy-primitives.tsx";

/**
 * The cereal box on the kitchen counter (tippable, doesn't break).
 *
 * Upright: a bright orange box with a white panel and a bowl of cereal on the front,
 * which faces +z (towards the cameras).
 * On the floor: lying on its back with the front facing up, and a fan of golden cereal
 * hoops spilled out of the open top: a mess for the parent, not a breakage.
 */
const cerealBoxDefinition = requireTippableDefinition("kitchenCerealBox");
if (cerealBoxDefinition.breaksWhenItFalls) {
  throw new Error("The cereal box model draws a spill, not broken pieces; update it if cereal boxes start breaking");
}
const cerealBoxWidthInMetres = 0.2;
const cerealBoxHeightInMetres = 0.29;
const cerealBoxDepthInMetres = 0.07;
const cerealBoxColor = "#ff8a2a";

/** Golden hoops spilled in a fan beyond the box's open top (towards -y of the upright box). One merged mesh. */
const spilledCerealGeometry = (() => {
  const nextRandom = createDecorationRandom(9);
  return buildMergedColouredGeometry(
    Array.from({ length: 28 }, (): ColouredPieceDescription => {
      const fanAngle = (nextRandom() - 0.5) * 1.6;
      const fanDistance = 0.04 + nextRandom() * 0.2;
      return {
        shape: "cylinder",
        size: [0.024, 0.01, 0.024],
        centre: [Math.sin(fanAngle) * fanDistance, 0.006, Math.cos(fanAngle) * fanDistance],
        rotation: [nextRandom() * 0.5, 0, nextRandom() * 0.5],
        color: nextRandom() > 0.3 ? "#f4c24d" : "#e59a2f",
      };
    }),
  );
})();

function CerealBoxBody() {
  return (
    <group>
      <ToyBlock
        size={[cerealBoxWidthInMetres, cerealBoxHeightInMetres, cerealBoxDepthInMetres]}
        cornerRadius={0.006}
        position={[0, cerealBoxHeightInMetres / 2, 0]}
        color={cerealBoxColor}
        castShadow
      />
      {/* Front panel: a white label with a blue bowl full of hoops. */}
      <ToyBlock
        size={[0.15, 0.15, 0.004]}
        cornerRadius={0.0015}
        position={[0, 0.12, cerealBoxDepthInMetres / 2 + 0.001]}
        color={toyPalette.white}
      />
      <ToyBall
        radius={0.05}
        stretch={[1.2, 0.6, 0.15]}
        position={[0, 0.09, cerealBoxDepthInMetres / 2 + 0.004]}
        color={toyPalette.partyBlue}
      />
      {[-0.03, 0, 0.03].map((hoopOffsetX) => (
        <ToyBall
          key={hoopOffsetX}
          radius={0.014}
          isTiny
          stretch={[1, 1, 0.3]}
          position={[hoopOffsetX, 0.125, cerealBoxDepthInMetres / 2 + 0.005]}
          color="#f4c24d"
        />
      ))}
      <ToyBlock
        size={[0.16, 0.035, 0.004]}
        position={[0, 0.245, cerealBoxDepthInMetres / 2 + 0.001]}
        color={toyPalette.partyRed}
      />
    </group>
  );
}

export function CerealBoxModel({ isKnockedOntoFloor }: TippableModelProps) {
  if (isKnockedOntoFloor) {
    return (
      <group rotation={[0, 2.5, 0]}>
        {/* Lying on its back: tipping it -90° around x makes the front face up (and the top point -z);
            the half turn around y then points the open top towards +z, where the cereal spilled. */}
        <group rotation={[0, Math.PI, 0]}>
          <group position={[0, cerealBoxDepthInMetres / 2, cerealBoxHeightInMetres / 2]} rotation={[-Math.PI / 2, 0, 0]}>
            <CerealBoxBody />
          </group>
        </group>
        <MergedColouredMesh geometry={spilledCerealGeometry} position={[0, 0, cerealBoxHeightInMetres / 2 - 0.02]} />
      </group>
    );
  }
  return <CerealBoxBody />;
}
