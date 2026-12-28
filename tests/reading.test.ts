import type { Detection } from "@chesscam/recorder";
import { describe, expect, it } from "vitest";
import { forcedTurn, impossibleSide, inferCastling, makeFen, placementFromFen, type Placement, problemWith } from "../src/chess/position";
import { DEMO_FEN } from "../src/demo-fen";
import { boardMatrix, cropAround, project } from "../src/vision/geometry";
import { alignToPosition, Average, disagreements, guessPosition, LABELS, turnPlacement, turnReading, turnsToFace } from "../src/vision/reading";

const reading = (board: Placement, sure = 0.9): Detection => ({
  update: board.map((p) => LABELS.map((l) => (l === p ? sure : (1 - sure) / 12))),
  direction: [0, -1],
  board: { corners: [[10, 10], [90, 12], [99, 80], [2, 78]], inliers: 64, sigma: 0.2 }
});
const demo = placementFromFen(DEMO_FEN);

describe("positions", () => {
  it("survive a trip through FEN", () => expect(makeFen(demo, "w").split(" ")[0]).toBe(DEMO_FEN.split(" ")[0]));
  it("allow castling only from home squares", () => {
    expect(inferCastling(demo)).toBe("KQkq");
    expect(inferCastling(placementFromFen("4k2r/8/8/8/8/8/8/R4K2"))).toBe("k");
  });
  it("know who must move when a king is in check", () => {
    expect(forcedTurn(placementFromFen("4k3/8/8/8/8/8/8/4RK2"))).toBe("b");
    expect(forcedTurn(demo)).toBe(null);
  });
  it("notice more pieces than a game allows", () => {
    expect(impossibleSide(placementFromFen("rnbqkbnr/pppppppp/8/8/3P4/8/PPPPPPPP/RNBQKBNR"))).toBe("w");
    expect(impossibleSide(placementFromFen("rnbqkbnr/pppppppp/8/8/3b4/8/PPPPPPPP/RNBQKBNR"))).toBe("b");
    expect(impossibleSide(placementFromFen("4k3/8/8/8/8/8/8/QQQQKQQQ"))).toBe(null);
    expect(impossibleSide(demo)).toBe(null);
  });
  it("name what is wrong", () => expect(problemWith(makeFen(placementFromFen("4k3/8/8/8/8/8/8/8"), "w"))).toBe("kings"));
});

describe("turning a board", () => {
  it("comes back after four quarters", () => {
    let b = demo;
    for (let i = 0; i < 4; i++) b = turnPlacement(b, 1);
    expect(b).toEqual(demo);
  });
  it("moves pieces and corners together", () => {
    // The picture point of the piece on a square must not change, only the square's name
    const only = placementFromFen("8/8/8/8/8/5N2/8/8");
    const before = reading(only), after = turnReading(before, 1);
    const centre = (d: Detection) => {
      const i = d.update.findIndex((row) => row[LABELS.indexOf("N")] > 0.5);
      return project(boardMatrix(d.board!.corners), (i % 8) + 0.5, 7.5 - Math.floor(i / 8));
    };
    expect(centre(after)[0]).toBeCloseTo(centre(before)[0], 6);
    expect(centre(after)[1]).toBeCloseTo(centre(before)[1], 6);
  });
  it.each([0, 1, 2, 3])("is undone by the known position (%i quarters)", (k) => {
    const fixed = alignToPosition(turnReading(reading(demo), k), demo);
    expect(disagreements(fixed.update, demo)).toBe(0);
    expect(fixed.board!.corners[0]).toEqual([10, 10]);
  });
  it.each([0, 1, 2, 3])("puts the player's side at the bottom of the picture (%i quarters off)", (k) => {
    const off = turnReading(reading(demo), k);
    // In the picture, a8 is top left: White sits at the bottom
    expect(turnReading(off, turnsToFace(off.board!.corners, "w")).board!.corners[0]).toEqual([10, 10]);
    // For Black at the bottom, a8 is bottom right
    expect(turnReading(off, turnsToFace(off.board!.corners, "b")).board!.corners[0]).toEqual([99, 80]);
  });
  it("averages readings taken either way round", () => {
    const average = new Average();
    average.add(reading(demo));
    average.add(turnReading(reading(demo), 2));
    expect(guessPosition(average.mean).board).toEqual(demo);
  });
});

describe("guessing a position", () => {
  it("always has one king a side", () => {
    const board = [...demo];
    board[4] = "Q"; // the white king read as a queen
    const r = reading(board, 0.6);
    r.update[4][LABELS.indexOf("K")] = 0.3;
    expect(guessPosition(r.update).board.filter((p) => p === "K")).toHaveLength(1);
    expect(guessPosition(r.update).board[4]).toBe("K");
  });
  it("puts no pawn on the last rank", () => {
    const board = [...demo];
    board[62] = "p";
    const r = reading(board, 0.5);
    r.update[62][LABELS.indexOf("n")] = 0.4;
    expect(guessPosition(r.update).board[62]).toBe("n");
  });
});

it("maps the board's corners exactly", () => {
  const corners = reading(demo).board!.corners;
  const m = boardMatrix(corners);
  ([[0, 0], [8, 0], [8, 8], [0, 8]] as const).forEach(([x, y], i) => {
    const p = project(m, x, y);
    expect(p[0]).toBeCloseTo(corners[i][0], 6);
    expect(p[1]).toBeCloseTo(corners[i][1], 6);
  });
  const crop = cropAround(corners);
  expect(crop.x).toBeLessThan(2);
  expect(crop.y).toBeLessThan(10);
});
