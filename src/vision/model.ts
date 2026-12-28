import { DEFAULT_MODEL_URL, type Detection, loadModel, type Model } from "@chesscam/recorder";
import type { Placement } from "../chess/position";
import { alignToPosition } from "./reading";

const CACHE = "movelens-model";
const MODEL_FILE = "chesscam-mobilenetv4-320-v5-cal-fp16.tflite";
const modelUrl = (): string => (__LOCAL_MODEL__ ? new URL(`models/${MODEL_FILE}`, document.baseURI).href : DEFAULT_MODEL_URL);

/** Downloads the model once, reporting progress, and keeps it for later visits. */
const fetchModel = async (onProgress: (fraction: number) => void): Promise<Blob> => {
  const url = modelUrl();
  const cache = await caches.open(CACHE).catch(() => null);
  const kept = await cache?.match(url).catch(() => undefined);
  if (kept) return kept.blob();

  const response = await fetch(url);
  if (!response.ok || response.body === null) throw new Error(`Model download failed (${response.status})`);
  const total = Number(response.headers.get("content-length")) || 21_800_000;
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    onProgress(Math.min(1, size / total));
  }
  const blob = new Blob(chunks);
  await cache?.put(url, new Response(blob)).catch(() => undefined);
  return blob;
};

let loading: Promise<Model> | null = null;
let progress = 0;
const listeners = new Set<(fraction: number) => void>();

/** Loads the board reader, once however often it is asked for. A failed load can be tried again. */
export const loadReader = (onProgress: (fraction: number) => void): Promise<Model> => {
  listeners.add(onProgress);
  onProgress(progress);
  loading ??= (async () => {
    const blob = await fetchModel((fraction) => {
      progress = fraction;
      for (const listener of listeners) listener(fraction);
    });
    return loadModel({
      modelUrl: URL.createObjectURL(blob),
      wasmUrl: new URL(`litert/${__LITERT_VERSION__}/`, document.baseURI).href
    });
  })().catch((error: unknown) => {
    loading = null;
    progress = 0;
    throw error;
  });
  return loading.finally(() => listeners.delete(onProgress));
};

/**
 * The model, with every reading turned the way round that fits the game being tracked. On its own the model works out
 * which side is White from the pieces, which can be wrong late in a game or after the players swap ends.
 */
export const keepAligned = (
  model: Model, expected: () => Placement, adapt: (update: number[][]) => number[][], onReading: (d: Detection) => void
): Model => ({
  locates: model.locates,
  delete: () => undefined,
  detect: async (media, roi) => {
    const reading = await model.detect(media, roi);
    const aligned = alignToPosition({ ...reading, update: adapt(reading.update) }, expected());
    onReading(aligned);
    return aligned;
  }
});
