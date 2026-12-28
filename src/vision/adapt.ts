import type { Placement } from "../chess/position";
import { LABELS } from "./reading";

const N = LABELS.length;
const FLOOR = 1e-4;

/** A correction for one chess set: weights (13 by 13, by rows) then 13 biases, applied to the model's log probabilities. */
export interface Adapter { weights: number[]; bias: number[] }

export interface Example { probabilities: number[]; label: number }

const logs = (row: number[]): number[] => row.map((p) => Math.log(Math.max(FLOOR, p)));

const softmax = (z: number[]): number[] => {
  const top = Math.max(...z);
  const e = z.map((v) => Math.exp(v - top));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
};

export const adaptRow = (a: Adapter, row: number[]): number[] => {
  const x = logs(row);
  return softmax(a.bias.map((b, i) => x.reduce((sum, v, j) => sum + a.weights[i * N + j] * v, b)));
};

export const examplesFrom = (update: number[][], truth: Placement): Example[] =>
  update.map((probabilities, i) => ({ probabilities, label: LABELS.indexOf(truth[i]) }));

/**
 * Learns how the model misreads one set, from squares whose pieces are known. It starts from "change nothing" and is
 * pulled back towards it (`hold`), so a set the model already reads well is left almost alone. Every kind of piece
 * counts equally, although there are 32 empty squares to one queen.
 */
export const learn = (examples: Example[], hold = 0.02, steps = 400): Adapter => {
  const identity = Array.from({ length: N * N }, (_, i) => (i % (N + 1) === 0 ? 1 : 0));
  const weights = [...identity], bias: number[] = new Array(N).fill(0);
  const counts: number[] = new Array(N).fill(0);
  for (const e of examples) counts[e.label]++;
  const kinds = counts.filter((c) => c > 0).length;
  const inputs = examples.map((e) => logs(e.probabilities));
  const size = N * N + N;
  const m = new Float64Array(size), v = new Float64Array(size), g = new Float64Array(size);
  for (let step = 1; step <= steps; step++) {
    g.fill(0);
    examples.forEach(({ label }, n) => {
      const x = inputs[n], share = 1 / (kinds * counts[label]);
      const p = softmax(bias.map((b, i) => x.reduce((sum, value, j) => sum + weights[i * N + j] * value, b)));
      for (let i = 0; i < N; i++) {
        const error = share * (p[i] - (i === label ? 1 : 0));
        for (let j = 0; j < N; j++) g[i * N + j] += error * x[j];
        g[N * N + i] += error;
      }
    });
    // Adam, with the pull towards "change nothing" added to the gradient
    for (let k = 0; k < size; k++) {
      const value = k < N * N ? weights[k] - identity[k] : bias[k - N * N];
      const grad = g[k] + hold * value;
      m[k] = 0.9 * m[k] + 0.1 * grad;
      v[k] = 0.999 * v[k] + 0.001 * grad * grad;
      const change = (0.02 * (m[k] / (1 - 0.9 ** step))) / (Math.sqrt(v[k] / (1 - 0.999 ** step)) + 1e-8);
      if (k < N * N) weights[k] -= change;
      else bias[k - N * N] -= change;
    }
  }
  return { weights, bias };
};
