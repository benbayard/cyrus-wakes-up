import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  createDecorationRandom,
  MergedColouredMesh,
} from "./toy-primitives.tsx";

/**
 * A little heap of spilled dog kibble on the kitchen floor (mouthable): about twenty
 * brown nuggets in a 0.18 m patch, piled a touch higher in the middle. One merged mesh.
 */
const kibblePileGeometry = (() => {
  const nextRandom = createDecorationRandom(5);
  return buildMergedColouredGeometry(
    Array.from({ length: 22 }, (_unused, kibbleIndex): ColouredPieceDescription => {
      const scatterAngle = nextRandom() * Math.PI * 2;
      const scatterDistance = Math.sqrt(nextRandom()) * 0.09;
      const isOnTopOfPile = kibbleIndex < 5;
      return {
        shape: "sphere",
        size: [0.028, 0.018, 0.024],
        centre: [
          Math.cos(scatterAngle) * (isOnTopOfPile ? scatterDistance * 0.3 : scatterDistance),
          isOnTopOfPile ? 0.022 : 0.009,
          Math.sin(scatterAngle) * (isOnTopOfPile ? scatterDistance * 0.3 : scatterDistance),
        ],
        rotation: [0, nextRandom() * Math.PI, 0],
        color: nextRandom() > 0.5 ? "#8a5a2a" : "#a66e35",
      };
    }),
  );
})();

export function DogKibbleModel() {
  return <MergedColouredMesh geometry={kibblePileGeometry} />;
}
