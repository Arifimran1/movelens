import type { Corners, Point, Roi } from "@chesscam/recorder";

/** 3x3 matrix by rows, taking board coordinates to picture coordinates. */
export type Matrix = number[];

/**
 * The perspective of a board from its corners (a8, h8, h1, a1). Board coordinates run 0 to 8, with a8's outer corner
 * at (0, 0) and h1's at (8, 8).
 */
export const boardMatrix = ([a8, h8, h1, a1]: Corners<Point>): Matrix => {
  const [x0, y0] = a8, [x1, y1] = h8, [x2, y2] = h1, [x3, y3] = a1;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [
    (x1 - x0 + g * x1) / 8, (x3 - x0 + h * x3) / 8, x0,
    (y1 - y0 + g * y1) / 8, (y3 - y0 + h * y3) / 8, y0,
    g / 8, h / 8, 1
  ];
};

export const project = (m: Matrix, x: number, y: number): Point => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};

/** Board coordinates of a square's top left corner (as White sees it). */
export const squareOrigin = (i: number): Point => [i % 8, 7 - Math.floor(i / 8)];

/** Room around a board for the model to read it, as its authors tested it: 15% each side, 25% of the width above. */
export const cropAround = (corners: Corners<Point>, room = 1): Roi => {
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
  const side = 0.15 * room, top = Math.max(side * height, 0.25 * room * width);
  return { x: x - side * width, y: y - top, width: (1 + 2 * side) * width, height: height + top + side * height };
};

export const isConvex = (corners: Corners<Point>): boolean => {
  const turns = corners.map((a, i) => {
    const b = corners[(i + 1) % 4], c = corners[(i + 2) % 4];
    return Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
  });
  return turns[0] !== 0 && turns.every((t) => t === turns[0]);
};
