import engineUrl from "stockfish/bin/stockfish-19-lite-single.js?url";
import wasmUrl from "stockfish/bin/stockfish-19-lite-single.wasm?url";

/** Centipawns, or moves to mate; positive is good for White. */
export type Score = { type: "cp" | "mate"; value: number };

export interface Analysis {
  fen: string;
  /** Best line, in UCI moves. */
  line: string[];
  score: Score;
  /** The second best move's score, when there is one. */
  second: Score | null;
  depth: number;
  final: boolean;
}

interface Info { depth: number; rank: number; score: Score; line: string[] }

/** A line of the engine's thinking. Null for lines without an exact score. */
export const parseInfo = (text: string, fen: string): Info | null => {
  const t = text.trim().split(/\s+/);
  const after = (key: string) => (t.includes(key) ? t[t.indexOf(key) + 1] : undefined);
  if (t[0] !== "info" || t.includes("lowerbound") || t.includes("upperbound") || !t.includes("pv")) return null;
  const type = after("score");
  if (type !== "cp" && type !== "mate") return null;
  // The engine scores for the side to move
  const sign = fen.split(" ")[1] === "b" ? -1 : 1;
  return {
    depth: Number(after("depth")),
    rank: Number(after("multipv") ?? 1),
    score: { type, value: sign * Number(t[t.indexOf(type) + 1]) },
    line: t.slice(t.indexOf("pv") + 1)
  };
};

const THINK_MS = 1500;
/** Shallower than this the best move still changes a lot, and the arrow would flicker. */
const SHOW_DEPTH = 10;

/** Stockfish in a worker, thinking about one position at a time; a new one replaces the last. */
export class Engine {
  #worker: Worker;
  #ready = false;
  #searching = false;
  #current: string | null = null;
  #pending: string | null = null;
  #best: Info | null = null;
  #second: Info | null = null;
  #onAnalysis: (a: Analysis) => void;

  constructor(onAnalysis: (a: Analysis) => void, onError: (e: unknown) => void) {
    this.#onAnalysis = onAnalysis;
    this.#worker = new Worker(`${engineUrl}#${encodeURIComponent(new URL(wasmUrl, location.href).href)}`);
    this.#worker.onmessage = (e: MessageEvent) => { if (typeof e.data === "string") this.#read(e.data); };
    this.#worker.onerror = (e) => onError(e.message);
    this.#send("uci");
  }

  analyse(fen: string): void {
    if (fen === (this.#pending ?? this.#current)) return;
    this.#pending = fen;
    if (!this.#ready) return;
    if (this.#searching) this.#send("stop");
    else this.#next();
  }

  /** Stops thinking and forgets the position. */
  clear(): void {
    this.#pending = null;
    this.#current = null;
    if (this.#searching) this.#send("stop");
  }

  terminate(): void { this.#worker.terminate(); }

  #send(text: string): void { this.#worker.postMessage(text); }

  #next(): void {
    if (this.#pending === null) return;
    this.#current = this.#pending;
    this.#pending = null;
    this.#best = this.#second = null;
    this.#searching = true;
    this.#send(`position fen ${this.#current}`);
    this.#send(`go movetime ${THINK_MS}`);
  }

  #report(final: boolean): void {
    if (this.#current === null || this.#pending !== null || this.#best === null) return;
    const { line, score, depth } = this.#best;
    this.#onAnalysis({ fen: this.#current, line, score, depth, second: this.#second?.score ?? null, final });
  }

  #read(text: string): void {
    if (text === "uciok") {
      this.#send("setoption name MultiPV value 2");
      this.#ready = true;
      this.#next();
    } else if (text.startsWith("bestmove")) {
      this.#searching = false;
      this.#report(true);
      this.#next();
    } else if (this.#searching && this.#current !== null) {
      const info = parseInfo(text, this.#current);
      if (info === null) return;
      if (info.rank === 2) this.#second = info;
      else {
        this.#best = info;
        if (info.depth >= SHOW_DEPTH) this.#report(false);
      }
    }
  }
}
