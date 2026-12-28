import type { Corners, Detection, Point } from "@chesscam/recorder";
import type { Placement, Side } from "../chess/position";
import { isConvex } from "./geometry";

/** The model's classes, in the order of each square's probabilities. */
export const LABELS = ["b", "k", "n", "p", "q", "r", "B", "K", "N", "P", "Q", "R", "."];
const EMPTY = 12;

export const goodFit = (d: Detection, sigma = 0.6): boolean =>
  d.board !== null && d.board.inliers >= 40 && d.board.sigma <= sigma && isConvex(d.board.corners);

/** Where square i of a board turned `k` quarters is on the board as read. */
const sourceSquare = (i: number, k: number): number => {
  let file = i % 8, rank = Math.floor(i / 8);
  for (let t = 0; t < k; t++) [file, rank] = [rank, 7 - file];
  return 8 * rank + file;
};

const turnDirection = ([x, y]: Point, k: number): Point => {
  let p: Point = [x, y];
  for (let t = 0; t < k; t++) p = [-p[1], p[0]];
  return p;
};

/** The same reading with the board turned a number of quarters, for when the model has it the wrong way round. */
export const turnReading = (d: Detection, k: number): Detection => {
  if (k % 4 === 0) return d;
  return {
    update: Array.from({ length: 64 }, (_, i) => d.update[sourceSquare(i, k)]),
    direction: d.direction === null ? null : turnDirection(d.direction, k),
    board: d.board === null ? null : {
      ...d.board,
      corners: [0, 1, 2, 3].map((i) => d.board!.corners[(i + k) % 4]) as Corners<Point>
    }
  };
};

export const turnPlacement = (b: Placement, k: number): Placement => b.map((_, i) => b[sourceSquare(i, k)]);

/**
 * Quarters to turn a reading so that `side` sits nearest the bottom of the picture. A player scans from their own
 * seat, so this settles which way round the board is better than guessing it from the pieces.
 */
export const turnsToFace = ([a8, h8, h1, a1]: Corners<Point>, side: Side): number => {
  let up: Point = [a8[0] + h8[0] - a1[0] - h1[0], a8[1] + h8[1] - a1[1] - h1[1]];
  let best = 0, top = -Infinity;
  for (let k = 0; k < 4; k++) {
    // White's own side is at the bottom when rank 8 points up the picture, where y gets smaller
    const score = side === "w" ? -up[1] : up[1];
    if (score > top) {
      top = score;
      best = k;
    }
    up = turnDirection(up, 1);
  }
  return best;
};

const FLOOR = 1e-3;

/** How well a reading fits a known position: the sum of log probabilities of what should be on each square. */
export const fitTo = (update: number[][], expected: Placement): number =>
  expected.reduce((sum, piece, i) => sum + Math.log(Math.max(FLOOR, update[i][LABELS.indexOf(piece)])), 0);

/** Turns a reading whichever way round agrees best with `score`. */
const bestTurn = (d: Detection, score: (update: number[][]) => number): Detection => {
  const turned = [0, 1, 2, 3].map((k) => turnReading(d, k));
  const scores = turned.map((t) => score(t.update));
  return turned[scores.indexOf(Math.max(...scores))];
};

export const alignToPosition = (d: Detection, expected: Placement): Detection =>
  bestTurn(d, (update) => fitTo(update, expected));

/** Adds up readings of one position, turning each to agree with those before it. */
export class Average {
  count = 0;
  sum: number[][] = Array.from({ length: 64 }, () => new Array(LABELS.length).fill(0));

  add(d: Detection): Detection {
    const aligned = this.count === 0 ? d : bestTurn(d, (update) =>
      update.reduce((s, row, i) => s + row.reduce((t, p, j) => t + p * this.sum[i][j], 0), 0));
    aligned.update.forEach((row, i) => row.forEach((p, j) => { this.sum[i][j] += p; }));
    this.count++;
    return aligned;
  }

  get mean(): number[][] {
    return this.sum.map((row) => row.map((p) => p / Math.max(1, this.count)));
  }
}

export interface PositionGuess {
  board: Placement;
  /** How sure the model is of each square, 0 to 1. */
  confidence: number[];
}

/**
 * The likeliest position: exactly one king a side and no pawns on the first or last rank, as the rules require, and
 * otherwise the likeliest piece on every square.
 */
export const guessPosition = (update: number[][]): PositionGuess => {
  const best = (i: number): number => {
    const backRank = i < 8 || i >= 56;
    let top = EMPTY;
    LABELS.forEach((label, j) => {
      if (label === "k" || label === "K" || (backRank && (label === "p" || label === "P"))) return;
      if (update[i][j] > update[i][top]) top = j;
    });
    return top;
  };
  const labels = Array.from({ length: 64 }, (_, i) => best(i));
  // What putting a king on a square gains over its likeliest other piece
  const gain = (i: number, king: number) =>
    Math.log(Math.max(1e-9, update[i][king])) - Math.log(Math.max(1e-9, update[i][labels[i]]));
  const k = LABELS.indexOf("k"), K = LABELS.indexOf("K");
  let pair = [0, 1], top = -Infinity;
  for (let i = 0; i < 64; i++) {
    for (let j = 0; j < 64; j++) {
      const total = i === j ? -Infinity : gain(i, k) + gain(j, K);
      if (total > top) {
        top = total;
        pair = [i, j];
      }
    }
  }
  labels[pair[0]] = k;
  labels[pair[1]] = K;
  return { board: labels.map((j) => LABELS[j]), confidence: labels.map((j, i) => update[i][j]) };
};

/** Squares where the camera clearly sees something other than the tracked position. */
export const disagreements = (update: number[][], expected: Placement): number =>
  expected.filter((piece, i) => {
    const top = Math.max(...update[i]);
    return top > 0.7 && LABELS[update[i].indexOf(top)] !== piece;
  }).length;
