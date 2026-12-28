import { expect, it } from "vitest";
import { placementFromFen } from "../src/chess/position";
import { adaptRow, examplesFrom, learn } from "../src/vision/adapt";
import { LABELS } from "../src/vision/reading";

const start = placementFromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
const read = (likely: (p: string) => string, sure: number) => start.map((p) => {
  const seen = likely(p);
  return LABELS.map((l) => (l === seen ? sure : l === p ? 0.8 * (1 - sure) : (0.2 * (1 - sure)) / 11));
});
const top = (row: number[]) => LABELS[row.indexOf(Math.max(...row))];

it("learns a set whose bishops look like pawns", () => {
  const update = read((p) => (p === "B" ? "P" : p === "b" ? "p" : p), 0.7);
  expect(top(update[2])).toBe("P");
  const adapter = learn(examplesFrom(update, start));
  expect(update.map((row) => top(adaptRow(adapter, row)))).toEqual(start);
});
it("barely touches a set that is already read well", () => {
  const update = read((p) => p, 0.95);
  const adapter = learn(examplesFrom(update, start));
  expect(update.map((row) => top(adaptRow(adapter, row)))).toEqual(start);
  expect(Math.max(...adapter.bias.map(Math.abs))).toBeLessThan(0.5);
});
