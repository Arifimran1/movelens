import type { Corners, Model, Point, Roi } from "@chesscam/recorder";
import { videoReady } from "@chesscam/recorder";
import { cropAround } from "./geometry";
import type { Side } from "../chess/position";
import { Average, goodFit, guessPosition, type PositionGuess, turnReading, turnsToFace } from "./reading";

export interface ScanResult extends PositionGuess {
  corners: Corners<Point>;
  /** Each square's averaged probabilities, as the model gave them. */
  update: number[][];
}

interface ScanOptions {
  signal: AbortSignal;
  /** Readings to average, at least and at most. */
  reads: [min: number, max: number];
  /** Give up after this many reads without a board; a live camera never does. */
  attempts?: number;
  /** Whose side is nearest the camera. Left out, the model decides from the pieces. */
  near?: Side;
  /** What has been learned about the player's own set. */
  adapt?: (update: number[][]) => number[][];
  onProgress?: (corners: Corners<Point> | null, done: number) => void;
}

/** How far off the fitted squares may be, in squares: to look closer, and to read. The player checks the result. */
const ROUGH = 2.5, CLEAR = 0.9;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Looks for a board, then reads it until the readings agree. Null when there was no board to find or the scan was
 * stopped.
 */
export const scanBoard = async (model: Model, media: HTMLVideoElement, options: ScanOptions): Promise<ScanResult | null> => {
  const { signal, reads: [min, max], attempts = Infinity, near, adapt = (u) => u, onProgress } = options;
  let average = new Average();
  let roi: Roi | null = null;
  let misses = 0;
  let last = "";
  while (!signal.aborted) {
    if (!videoReady(media)) {
      await wait(50);
      continue;
    }
    let detection = await model.detect(media, roi);
    if (signal.aborted) return null;

    if (roi === null && goodFit(detection, ROUGH)) {
      // Found it, but small in the frame: read again, closer in. With few pieces left the board can be harder to
      // place up close, so try more room next, and settle for the first look if that was clear enough.
      const rough = detection;
      for (const room of [1, 2.5]) {
        roi = cropAround(rough.board!.corners, room);
        detection = await model.detect(media, roi);
        if (signal.aborted) return null;
        if (goodFit(detection, CLEAR)) break;
      }
      if (!goodFit(detection, CLEAR) && goodFit(rough, CLEAR)) detection = rough;
    }
    if (!goodFit(detection, CLEAR)) {
      roi = null;
      average = new Average();
      last = "";
      onProgress?.(null, 0);
      if (++misses >= attempts) return null;
      await wait(30);
      continue;
    }

    // Later readings are turned to agree with the first
    if (near !== undefined && average.count === 0) detection = turnReading(detection, turnsToFace(detection.board!.corners, near));
    const aligned = average.add(detection);
    const corners = aligned.board!.corners;
    roi = cropAround(corners);
    const guess = guessPosition(adapt(average.mean));
    const text = guess.board.join("");
    onProgress?.(corners, Math.min(1, average.count / min));
    if ((average.count >= min && text === last) || average.count >= max) return { ...guess, corners, update: average.mean };
    last = text;
    await wait(30);
  }
  return null;
};
