import type { Placement } from "../chess/position";
import { type Adapter, adaptRow, examplesFrom, learn } from "./adapt";
import { guessPosition, LABELS } from "./reading";

/** One scan of the player's own board, with the position they confirmed. */
export interface Lesson { update: number[][]; truth: Placement }

export interface Learned {
  /** Null while the model does as well without it. */
  adapter: Adapter | null;
  /** Squares wrong per board without and with teaching, each judged on boards left out of the teaching. */
  before: number;
  after: number;
}

const HOLD = 0.1;
const STEPS = 200;
/** Fewer than this can't be split into boards to learn from and boards to check on. */
export const ENOUGH = 3;
const MOST = 12;
const KEY = "lessons";

const mistakes = (update: number[][], truth: Placement): number =>
  guessPosition(update).board.filter((p, i) => p !== truth[i]).length;

export const applyAdapter = (adapter: Adapter | null, update: number[][]): number[][] =>
  adapter === null ? update : update.map((row) => adaptRow(adapter, row));

const EMPTY = LABELS.indexOf(".");
/** Clear empty squares all say the same thing, so a few of them are enough. */
const examples = (lessons: Lesson[]) =>
  lessons.flatMap((l) => examplesFrom(l.update, l.truth)).filter((e, i) => e.label !== EMPTY || e.probabilities[EMPTY] < 0.98 || i % 5 === 0);

/** Learns from every lesson, but only keeps the result if it helps on boards it wasn't taught with. */
export const study = (lessons: Lesson[]): Learned => {
  const count = (update: (l: Lesson) => number[][]) => lessons.reduce((sum, l) => sum + mistakes(update(l), l.truth), 0) / Math.max(1, lessons.length);
  const before = count((l) => l.update);
  if (lessons.length < ENOUGH || before === 0) return { adapter: null, before, after: before };
  const folds = Math.min(4, lessons.length);
  const checkers = Array.from({ length: folds }, (_, f) => learn(examples(lessons.filter((_, i) => i % folds !== f)), HOLD, STEPS));
  const after = lessons.reduce((sum, l, i) => sum + mistakes(applyAdapter(checkers[i % folds], l.update), l.truth), 0) / lessons.length;
  if (after >= before) return { adapter: null, before, after: before };
  return { adapter: learn(examples(lessons), HOLD, STEPS), before, after };
};

/** Whether a confirmed position can really be the board that was scanned, and not one set up afresh by hand. */
export const isLesson = ({ update, truth }: Lesson): boolean =>
  truth.filter((p, i) => (p === ".") === (update[i][EMPTY] > 0.5)).length >= 56;

let lessons: Lesson[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Lesson[];
  } catch {
    return [];
  }
})();
let learned: Learned | null = null;

export const lessonCount = (): number => lessons.length;
export const learnedSoFar = (): Learned => (learned ??= study(lessons));

const keep = (next: Lesson[]): void => {
  lessons = next;
  learned = null;
  try { localStorage.setItem(KEY, JSON.stringify(lessons)); } catch { /* private window: kept until the page closes */ }
};

/** Adds a confirmed scan, dropping the oldest when full. False if it doesn't match what was scanned. */
export const addLesson = (lesson: Lesson): boolean => {
  if (!isLesson(lesson)) return false;
  const update = lesson.update.map((row) => row.map((p) => Math.round(p * 1e4) / 1e4));
  keep([...lessons, { update, truth: lesson.truth }].slice(-MOST));
  return true;
};
export const forgetLessons = (): void => keep([]);
