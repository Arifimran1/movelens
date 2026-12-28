import { describe, expect, it } from "vitest";
import { advise } from "../src/chess/coach";
import { parseInfo, type Score } from "../src/chess/engine";

const even: Score = { type: "cp", value: 20 };
const why = (fen: string, uci: string, score = even, last = "") => advise(fen, uci, score, null, last)?.reason;

describe("reasons", () => {
  it("sees mate", () => expect(why("r2q1bnr/ppp1kBpp/2np4/4N3/4P3/2N4P/PPPP1PP1/R1BbK2R w KQ - 2 8", "c3d5", { type: "mate", value: 1 })).toEqual({ key: "mate" }));
  it("counts mates for the side to move", () => {
    expect(why("6k1/5ppp/8/8/8/8/r7/1r4K1 w - - 0 1", "g1h2", { type: "mate", value: -3 })?.key).not.toBe("mateIn");
  });
  it("sees a knight fork", () => expect(why("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", "b5c7")).toEqual({ key: "fork", a: "k", b: "r" }));
  it("doesn't call it a fork if the piece is just lost", () => expect(why("r2qk3/8/8/1N6/8/8/8/4K3 w - - 0 1", "b5c7")?.key).not.toBe("fork"));
  it("sees a free piece", () => expect(why("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "d1d5")).toEqual({ key: "winsFree", piece: "n", square: "d5" }));
  it("names both pieces in a trade", () =>
    expect(why("r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N1P/PPPP1PP1/R1BQK2R b KQkq - 0 5", "g4f3")).toEqual({ key: "trade", piece: "n", by: "b", square: "f3" }));
  it("sees castling", () => expect(why("r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "e1g1")).toEqual({ key: "castle" }));
  it("sees development", () => expect(why("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "g1f3")).toEqual({ key: "develops", piece: "n" }));
  it("sees promotion", () => expect(why("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7a8q")).toEqual({ key: "promote", piece: "q" }));
  it("rejects a move that isn't legal", () => expect(advise("8/P6k/8/8/8/8/8/K7 w - - 0 1", "h1h5", even, null)).toBe(null));
});

it("flags an only move from either side's view", () => {
  const fen = "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1";
  expect(advise(fen, "d1d5", { type: "cp", value: 500 }, { type: "cp", value: 100 })?.onlyMove).toBe(true);
  expect(advise(fen, "d1d5", { type: "cp", value: 120 }, { type: "cp", value: 100 })?.onlyMove).toBe(false);
});

it("turns the engine's score to White's side", () => {
  const line = "info depth 12 seldepth 15 multipv 1 score cp 35 nodes 1 nps 1 pv e7e5 g1f3";
  expect(parseInfo(line, "x b")).toEqual({ depth: 12, rank: 1, score: { type: "cp", value: -35 }, line: ["e7e5", "g1f3"] });
  expect(parseInfo("info depth 12 score cp 35 lowerbound pv e7e5", "x b")).toBe(null);
});
