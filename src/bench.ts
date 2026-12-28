import photos from "./bench-photos.json";
import { type Placement, placementFromFen } from "./chess/position";
import { asVideo } from "./demo";
import { adaptRow, examplesFrom, learn } from "./vision/adapt";
import { loadReader } from "./vision/model";
import { alignToPosition, goodFit, guessPosition } from "./vision/reading";
import { scanBoard } from "./vision/scanner";

const BASE = "https://raw.githubusercontent.com/samryan18/chess-dataset/62a8f5b0a45a931c91fd11bf6e1fe0c9fa0d25d9/labeled_originals/";
const state = document.querySelector("#state")!, out = document.querySelector("#out")!, pics = document.querySelector("#pics")!;
const say = (line: string) => { out.textContent += `${line}\n`; };

interface Shot { name: string; truth: Placement; update: number[][] }

const wrong = (update: number[][], truth: Placement): [string, string][] => {
  const { board } = guessPosition(update);
  return truth.flatMap((p, i) => (board[i] === p ? [] : [[p, board[i]] as [string, string]]));
};

const report = (title: string, shots: Shot[], fix: (u: number[][]) => number[][]) => {
  const errors = shots.map((s) => wrong(fix(s.update), s.truth));
  const sorted = errors.map((e) => e.length).sort((a, b) => a - b);
  const pieces = shots.reduce((n, s) => n + s.truth.filter((p) => p !== ".").length, 0);
  const total = sorted.reduce((a, b) => a + b, 0);
  const mix = new Map<string, number>();
  for (const [a, b] of errors.flat()) mix.set(`${a}>${b}`, (mix.get(`${a}>${b}`) ?? 0) + 1);
  say(`${title}: ${shots.length} boards, squares right ${(100 * (1 - total / (64 * shots.length))).toFixed(1)}%, ` +
    `wrong per board: middle ${sorted[sorted.length >> 1]}, worst ${sorted.at(-1)}, perfect ${sorted.filter((n) => n === 0).length}, two or fewer ${sorted.filter((n) => n <= 2).length}, pieces ${pieces}`);
  say(`   common mistakes ${[...mix].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} ${n}`).join(", ")}`);
};

const run = async () => {
  out.textContent = "";
  const model = await loadReader((f) => { state.textContent = `Model ${Math.round(100 * f)}%`; });
  const shots: Shot[] = [];
  let missed = 0, time = 0, turned = 0;
  for (const [n, name] of photos.entries()) {
    state.textContent = `Photo ${n + 1} of ${photos.length}`;
    const picture = await createImageBitmap(await (await fetch(BASE + encodeURIComponent(name))).blob());
    const scale = 1600 / Math.max(picture.width, picture.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    const truth = placementFromFen(name.replace(/(_\d+)?\.JPG$/i, "").replaceAll("-", "/"));
    const media = asVideo(canvas);
    const start = performance.now();
    const result = await scanBoard(model, media, { signal: new AbortController().signal, reads: [2, 4], attempts: 3 });
    time += performance.now() - start;
    if (result === null) {
      missed++;
      const raw = await model.detect(media, null);
      say(`no board: ${name} ${raw.board ? `inliers ${raw.board.inliers} sigma ${raw.board.sigma.toFixed(2)} ok ${goodFit(raw, 1.5)}` : "no fit"}`);
    } else {
      const reading = { update: result.update, direction: null, board: null };
      const aligned = alignToPosition(reading, truth).update;
      if (aligned !== reading.update) turned++;
      shots.push({ name, truth, update: aligned });
      const ctx = canvas.getContext("2d")!;
      ctx.strokeStyle = "red"; ctx.lineWidth = 8; ctx.beginPath();
      result.corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath(); ctx.stroke();
      if (pics.childElementCount < 6) pics.append(canvas);
      say(`${wrong(aligned, truth).length} wrong  ${name}`);
    }
  }
  say(`\nboards found ${shots.length} of ${photos.length}, not found ${missed}, wrong way round ${turned}, ${Math.round(time / photos.length)} ms a photo\n`);
  const isStart = (s: Shot) => s.name.startsWith("rnbqkbnr-pppppppp-8-8-8-8-");
  const lessons = shots.filter(isStart), tests = shots.filter((s) => !isStart(s));
  report("As it is", tests, (u) => u);
  for (const count of [1, 2, 4]) {
    for (const hold of [0.1, 0.02, 0.005]) {
      const adapter = learn(lessons.slice(0, count).flatMap((s) => examplesFrom(s.update, s.truth)), hold);
      report(`Taught with ${count} starting positions, hold ${hold}`, tests, (u) => u.map((row) => adaptRow(adapter, row)));
    }
  }
  state.textContent = "Finished";
};
document.querySelector<HTMLButtonElement>("#go")!.onclick = () => void run().catch((e: unknown) => { state.textContent = `Failed: ${String(e)}`; });
