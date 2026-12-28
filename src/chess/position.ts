import { type Color, type PositionProblem, parseFen, Position } from "@chesscam/recorder";

/** 64 FEN letters (or "." for empty), from a1, b1 ... to h8. */
export type Placement = string[];
export type Side = "w" | "b";

export const EMPTY_BOARD: Placement = new Array(64).fill(".");
export const squareName = (i: number): string => "abcdefgh"[i % 8] + String(Math.floor(i / 8) + 1);
export const squareIndex = (name: string): number => name.charCodeAt(0) - 97 + 8 * (Number(name[1]) - 1);

export const placementFromFen = (fen: string): Placement => {
  const board: Placement = [...EMPTY_BOARD];
  fen.split(" ")[0].split("/").forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= "1" && ch <= "8") file += Number(ch);
      else board[8 * (7 - r) + file++] = ch;
    }
  });
  return board;
};

/** A king and rook still at home are taken to be able to castle, as a photo can't show otherwise. */
export const inferCastling = (b: Placement): string => {
  const at = (sq: string, piece: string) => b[squareIndex(sq)] === piece;
  let rights = "";
  if (at("e1", "K")) rights += (at("h1", "R") ? "K" : "") + (at("a1", "R") ? "Q" : "");
  if (at("e8", "k")) rights += (at("h8", "r") ? "k" : "") + (at("a8", "r") ? "q" : "");
  return rights || "-";
};

export const makeFen = (b: Placement, turn: Side): string => {
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const piece = b[8 * r + f];
      if (piece === ".") gap++;
      else {
        row += (gap ? gap : "") + piece;
        gap = 0;
      }
    }
    rows.push(row + (gap ? gap : ""));
  }
  return `${rows.join("/")} ${turn} ${inferCastling(b)} - 0 1`;
};

export const problemWith = (fen: string): PositionProblem | null => Position.validate(parseFen(fen));

/**
 * The side with more pieces than a game can produce, counting one promotion per missing pawn. Almost always a misread
 * square, and the engine can't handle such a position.
 */
export const impossibleSide = (b: Placement): Side | null => {
  for (const side of ["w", "b"] as const) {
    const count = (piece: string) => b.filter((p) => p === (side === "w" ? piece.toUpperCase() : piece)).length;
    const extra = Math.max(0, count("n") - 2) + Math.max(0, count("b") - 2) + Math.max(0, count("r") - 2) + Math.max(0, count("q") - 1);
    if (count("p") + extra > 8) return side;
  }
  return null;
};

/** Only one side can be to move when the other's king is attacked; null when either could be. */
export const forcedTurn = (b: Placement): Side | null => {
  const white = problemWith(makeFen(b, "w"));
  const black = problemWith(makeFen(b, "b"));
  if (white === "opposite-check" && black === null) return "b";
  if (black === "opposite-check" && white === null) return "w";
  return null;
};

export const toSide = (color: Color): Side => (color === "white" ? "w" : "b");
