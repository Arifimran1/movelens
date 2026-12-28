import type { Corners, Model, Point, Roi } from "@chesscam/recorder";
import { videoReady } from "@chesscam/recorder";
import { cropAround } from "./geometry";
import { Average, goodFit, guessPosition, type PositionGuess } from "./reading";

export interface ScanResult extends PositionGuess {
  corners: Corners<Point>;
  /** Each square's averaged probabilities. */
  update: number[][];
}

interface ScanOptions {
  signal: AbortSignal;
  /** Readings to average, at least and at most. */
  reads: [min: number, max: number];
  /** Give up after this many reads without a board; a live camera never does. */
  attempts?: number;
  onProgress?: (corners: Corners<Point> | null, done: number) => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Looks for a board, then reads it until the readings agree. Null when there was no board to find or the scan was
 * stopped.
 */
export const scanBoard = async (model: Model, media: HTMLVideoElement, options: ScanOptions): Promise<ScanResult | null> => {
  const { signal, reads: [min, max], attempts = Infinity, onProgress } = options;
  let average = new Average();
  let roi: Roi | null = null;
  let misses = 0;
  let last = "";
  while (!signal.aborted) {
    if (!videoReady(media)) {
      await wait(50);
      continue;
    }
    const detection = await model.detect(media, roi);
    if (signal.aborted) return null;

    if (roi === null && detection.board !== null && goodFit(detection, 1.5)) {
      // Found it, but small in the frame: read again, closer in
      roi = cropAround(detection.board.corners);
      continue;
    }
    if (roi === null || detection.board === null || !goodFit(detection)) {
      roi = null;
      average = new Average();
      last = "";
      onProgress?.(null, 0);
      if (++misses >= attempts) return null;
      await wait(30);
      continue;
    }

    const aligned = average.add(detection);
    const corners = aligned.board!.corners;
    roi = cropAround(corners);
    const guess = guessPosition(average.mean);
    const text = guess.board.join("");
    onProgress?.(corners, Math.min(1, average.count / min));
    if ((average.count >= min && text === last) || average.count >= max) return { ...guess, corners, update: average.mean };
    last = text;
    await wait(30);
  }
  return null;
};
