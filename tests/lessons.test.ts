import { expect, it } from "vitest";
import { type Placement, placementFromFen } from "../src/chess/position";
import { applyAdapter, isLesson, type Lesson, study } from "../src/vision/lessons";
import { guessPosition, LABELS } from "../src/vision/reading";

const FENS = [
  "r1bq1rk1/pp2bppp/2nppn2/8/2P5/1NN3P1/PP2PPBP/R1BQ1RK1", "r1b1k2r/ppp1qp1p/2nbpn2/6N1/Q1BP4/2N1P2P/PP1B1PP1/R3K2R",
  "rnbq1rk1/2p1bppp/p2p1n2/1p2p3/3PP3/1BP2N1P/PP3PP1/RNBQR1K1", "2b1k1r1/1pqp1pPp/1r2pQ2/8/5P2/3B2P1/1PP4P/1K1R3R",
  "r1bqkb1r/pp1ppppp/2n2n2/2p5/4P3/3P2P1/PPP2PBP/RNBQK1NR"
].map(placementFromFen);
/** A model that takes this set's bishops for pawns, but not with full conviction. */
const misread = (truth: Placement): Lesson => ({
  truth,
  update: truth.map((p) => {
    const seen = p === "B" ? "P" : p === "b" ? "p" : p;
    return LABELS.map((l) => (seen === p ? (l === p ? 0.95 : 0.05 / 12) : l === seen ? 0.55 : l === p ? 0.4 : 0.05 / 11));
  })
});

it("learns from corrected scans and reads a new board right", () => {
  const { adapter, before, after } = study(FENS.slice(0, 4).map(misread));
  expect(before).toBeGreaterThan(1);
  expect(after).toBeLessThan(before);
  const unseen = misread(FENS[4]);
  expect(guessPosition(unseen.update).board).not.toEqual(unseen.truth);
  expect(guessPosition(applyAdapter(adapter, unseen.update)).board).toEqual(unseen.truth);
});
it("changes nothing with too few lessons, or when there is nothing to fix", () => {
  expect(study(FENS.slice(0, 2).map(misread)).adapter).toBe(null);
  const right = FENS.map((truth) => ({ truth, update: truth.map((p) => LABELS.map((l) => (l === p ? 0.95 : 0.05 / 12))) }));
  expect(study(right).adapter).toBe(null);
});
it("doesn't learn from a position set up by hand over another scan", () => {
  expect(isLesson(misread(FENS[0]))).toBe(true);
  expect(isLesson({ ...misread(FENS[0]), truth: FENS[3] })).toBe(false);
});
