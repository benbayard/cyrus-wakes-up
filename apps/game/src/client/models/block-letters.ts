import type { Vector3Tuple } from "three";
import type { ColouredPieceDescription } from "./toy-primitives.tsx";

/**
 * A tiny 3 × 5 "pixel" alphabet built from little cubes, for the birthday banner, the
 * toy box and the alphabet blocks. three.js no longer ships its sample fonts inside the
 * npm package (and the network can't fetch one), and chunky cube letters match the
 * toy-block art style anyway. Only the letters the models actually spell are defined.
 */
const blockLetterRowsByCharacter: Readonly<Record<string, readonly string[]>> = {
  A: ["###", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: ["###", "#..", "#..", "#..", "###"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  P: ["###", "#.#", "###", "#..", "#.."],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: ["###", "#..", "###", "..#", "###"],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
};

export const blockLetterColumnCount = 3;
export const blockLetterRowCount = 5;

/**
 * Cubes for one character, centred on `letterCentre`, facing +z (the cubes stick out
 * `pixelDepth` towards +z from the centre plane). Unknown characters draw nothing.
 */
export function buildBlockLetterPieces(options: {
  readonly character: string;
  readonly letterCentre: Vector3Tuple;
  readonly pixelSizeInMetres: number;
  readonly pixelDepthInMetres: number;
  readonly color: string;
}): ColouredPieceDescription[] {
  const { character, letterCentre, pixelSizeInMetres, pixelDepthInMetres, color } = options;
  const letterRows = blockLetterRowsByCharacter[character.toUpperCase()];
  if (!letterRows) {
    return [];
  }
  const letterPieces: ColouredPieceDescription[] = [];
  letterRows.forEach((rowPattern, rowIndexFromTop) => {
    for (let columnIndex = 0; columnIndex < rowPattern.length; columnIndex += 1) {
      if (rowPattern[columnIndex] !== "#") {
        continue;
      }
      letterPieces.push({
        shape: "box",
        size: [pixelSizeInMetres, pixelSizeInMetres, pixelDepthInMetres],
        centre: [
          letterCentre[0] + (columnIndex - (blockLetterColumnCount - 1) / 2) * pixelSizeInMetres,
          letterCentre[1] + ((blockLetterRowCount - 1) / 2 - rowIndexFromTop) * pixelSizeInMetres,
          letterCentre[2] + pixelDepthInMetres / 2,
        ],
        color,
      });
    }
  });
  return letterPieces;
}

/** A whole word on one line, centred on `wordCentre`, one pixel of space between letters. */
export function buildBlockWordPieces(options: {
  readonly word: string;
  readonly wordCentre: Vector3Tuple;
  readonly pixelSizeInMetres: number;
  readonly pixelDepthInMetres: number;
  readonly colors: readonly string[];
}): ColouredPieceDescription[] {
  const { word, wordCentre, pixelSizeInMetres, pixelDepthInMetres, colors } = options;
  const letterAdvanceInMetres = (blockLetterColumnCount + 1) * pixelSizeInMetres;
  const wordWidthInMetres = word.length * letterAdvanceInMetres - pixelSizeInMetres;
  return [...word].flatMap((character, characterIndex) =>
    buildBlockLetterPieces({
      character,
      letterCentre: [
        wordCentre[0] -
          wordWidthInMetres / 2 +
          characterIndex * letterAdvanceInMetres +
          (blockLetterColumnCount * pixelSizeInMetres) / 2,
        wordCentre[1],
        wordCentre[2],
      ],
      pixelSizeInMetres,
      pixelDepthInMetres,
      color: colors[characterIndex % colors.length] ?? "#ffffff",
    }),
  );
}
