import { type Color, Chess, type PieceSymbol, type Square } from "chess.js";
import type { Score } from "./engine";

export type Reason =
  | { key: "mate" } | { key: "mateIn"; n: number }
  | { key: "promote"; piece: PieceSymbol }
  | { key: "winsFree"; piece: PieceSymbol; square: string }
  | { key: "winsBigger"; piece: PieceSymbol; by: PieceSymbol; square: string }
  | { key: "trade"; piece: PieceSymbol; by: PieceSymbol; square: string }
  | { key: "recapture"; piece: PieceSymbol; square: string }
  | { key: "takes"; piece: PieceSymbol; square: string }
  | { key: "fork"; a: PieceSymbol; b: PieceSymbol }
  | { key: "castle" }
  | { key: "escapeCheck" }
  | { key: "saves"; piece: PieceSymbol }
  | { key: "defends"; piece: PieceSymbol; square: string }
  | { key: "check" }
  | { key: "threatens"; piece: PieceSymbol; square: string }
  | { key: "centre" } | { key: "develops"; piece: PieceSymbol } | { key: "passed" } | { key: "openFile" }
  | { key: "quiet" };

export interface Advice {
  san: string;
  from: string;
  to: string;
  piece: PieceSymbol;
  color: Color;
  reason: Reason;
  /** Every other move is clearly worse. */
  onlyMove: boolean;
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const other = (c: Color): Color => (c === "w" ? "b" : "w");

/** Whether `by` could take the piece on `square` and come out ahead, going by the cheapest attacker. */
const hanging = (game: Chess, square: Square, by: Color): boolean => {
  const piece = game.get(square);
  if (!piece) return false;
  const attackers = game.attackers(square, by).map((s) => VALUE[game.get(s)!.type]);
  if (attackers.length === 0) return false;
  const defended = game.attackers(square, piece.color).length > 0;
  return Math.min(...attackers) < VALUE[piece.type] || (!defended && piece.type !== "k");
};

const pieces = (game: Chess, color: Color) =>
  game.board().flat().filter((p) => p !== null && p.color === color) as { square: Square; type: PieceSymbol; color: Color }[];

const isPassed = (game: Chess, square: Square, color: Color): boolean => {
  const file = square.charCodeAt(0), rank = Number(square[1]);
  return !pieces(game, other(color)).some((p) => p.type === "p" && Math.abs(p.square.charCodeAt(0) - file) <= 1 &&
    (color === "w" ? Number(p.square[1]) > rank : Number(p.square[1]) < rank));
};

/** A true, checkable reason for a move: what it does on the board, most forcing first. */
const explain = (before: Chess, after: Chess, m: ReturnType<Chess["move"]>, score: Score, lastTo: string | null): Reason => {
  const me = m.color, them = other(me);
  if (after.isCheckmate()) return { key: "mate" };
  const mating = score.type === "mate" && score.value !== 0 && (score.value > 0) === (me === "w");
  if (mating) return { key: "mateIn", n: Math.abs(score.value) };
  if (m.promotion) return { key: "promote", piece: m.promotion };

  const recapturable = after.attackers(m.to, them).length > 0;
  if (m.captured) {
    if (!recapturable) {
      return m.to === lastTo ? { key: "recapture", piece: m.captured, square: m.to } : { key: "winsFree", piece: m.captured, square: m.to };
    }
    if (VALUE[m.captured] > VALUE[m.piece]) return { key: "winsBigger", piece: m.captured, by: m.piece, square: m.to };
    if (m.to === lastTo) return { key: "recapture", piece: m.captured, square: m.to };
    if (VALUE[m.captured] === VALUE[m.piece]) return { key: "trade", piece: m.captured, by: m.piece, square: m.to };
    return { key: "takes", piece: m.captured, square: m.to };
  }

  const safe = !hanging(after, m.to as Square, them);
  // What the moved piece now attacks that is worth attacking
  const targets = pieces(after, them)
    .filter((p) => after.attackers(p.square, me).includes(m.to as Square))
    .filter((p) => p.type === "k" || VALUE[p.type] > VALUE[m.piece] || after.attackers(p.square, them).length === 0)
    .sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  if (safe && targets.length >= 2) return { key: "fork", a: targets[0].type, b: targets[1].type };
  if (m.isKingsideCastle() || m.isQueensideCastle()) return { key: "castle" };
  if (before.inCheck()) return { key: "escapeCheck" };
  if (m.piece !== "p" && safe && hanging(before, m.from as Square, them)) return { key: "saves", piece: m.piece };

  const rescued = pieces(before, me)
    .filter((p) => p.square !== m.from && p.type !== "k" && hanging(before, p.square, them) && !hanging(after, p.square, them))
    .sort((a, b) => VALUE[b.type] - VALUE[a.type])[0];
  if (rescued) return { key: "defends", piece: rescued.type, square: rescued.square };
  if (after.inCheck()) return { key: "check" };
  if (safe && targets.length === 1) return { key: "threatens", piece: targets[0].type, square: targets[0].square };

  const home = me === "w" ? "1" : "8";
  if ((m.piece === "n" || m.piece === "b") && m.from[1] === home) return { key: "develops", piece: m.piece };
  if (m.piece === "p" && "de".includes(m.to[0]) && "45".includes(m.to[1])) return { key: "centre" };
  if (m.piece === "p" && isPassed(after, m.to as Square, me)) return { key: "passed" };
  if (m.piece === "r" && m.from[0] !== m.to[0] &&
    !pieces(after, me).some((p) => p.type === "p" && p.square[0] === m.to[0])) return { key: "openFile" };
  return { key: "quiet" };
};

const ONLY_MOVE_GAP = 150;
/** The best move's lead over the second best, in centipawns, for the side to move. */
const lead = (best: Score, second: Score, me: Color): number => {
  const cp = (s: Score) => (s.type === "cp" ? s.value : Math.sign(s.value) * (100_000 - 100 * Math.abs(s.value)));
  return (cp(best) - cp(second)) * (me === "w" ? 1 : -1);
};

/** Turns the engine's best move into something to tell the player. Null if it isn't a move here. */
export const advise = (fen: string, uci: string, score: Score, second: Score | null, lastMove = ""): Advice | null => {
  const before = new Chess(fen);
  const after = new Chess(fen);
  let move: ReturnType<Chess["move"]>;
  try {
    move = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
  return {
    san: move.san, from: move.from, to: move.to, piece: move.piece, color: move.color,
    reason: explain(before, after, move, score, lastMove.slice(2, 4) || null),
    onlyMove: before.moves().length > 1 && second !== null && score.type === "cp" && lead(score, second, move.color) >= ONLY_MOVE_GAP
  };
};

export type Verdict = "equal" | "slight" | "clear" | "winning" | "mate";
export const verdict = (s: Score): { side: Color | null; verdict: Verdict } => {
  const side: Color = s.value >= 0 ? "w" : "b";
  if (s.type === "mate") return { side, verdict: "mate" };
  const cp = Math.abs(s.value);
  if (cp < 40) return { side: null, verdict: "equal" };
  return { side, verdict: cp < 120 ? "slight" : cp < 300 ? "clear" : "winning" };
};

/** White's share of the evaluation bar, 0 to 1. */
export const whiteShare = (s: Score): number =>
  s.type === "mate" ? (s.value > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.00368208 * s.value));
