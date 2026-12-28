import photos from "./bench-photos.json";
import { type Placement, placementFromFen } from "./chess/position";
import { asVideo } from "./demo";
import { applyAdapter, study } from "./vision/lessons";
import { loadReader } from "./vision/model";
import { alignToPosition, guessPosition } from "./vision/reading";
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
  say(`${title}: ${(total / shots.length).toFixed(2)} wrong a board, worst ${sorted.at(-1)}, <=2 on ${sorted.filter((n) => n <= 2).length}/${shots.length} (${pieces} pieces) ` +
    `[${[...mix].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} ${n}`).join(", ")}]`);
};

// Ways of making the boards look like nothing the model has seen
const LOOKS: Record<string, string> = {
  "As photographed": "none",
  "Red and brown set": "sepia(1) saturate(3) hue-rotate(-35deg) contrast(0.8)",
  "Blue and purple set": "hue-rotate(190deg) saturate(3)",
  "Dim evening light": "brightness(0.35) contrast(0.7) sepia(0.6)",
  "Out of focus": "blur(5px)",
  "Washed out": "contrast(0.35) brightness(1.3)"
};

const run = async () => {
  out.textContent = "";
  const model = await loadReader((f) => { state.textContent = `Model ${Math.round(100 * f)}%`; });
  const names = photos;
  const pictures: ImageBitmap[] = [];
  for (const [n, name] of names.entries()) {
    state.textContent = `Fetching photo ${n + 1} of ${names.length}`;
    const blob = await (await fetch(BASE + encodeURIComponent(name))).blob();
    pictures.push(await createImageBitmap(blob, { resizeWidth: 1600, resizeQuality: "medium" }));
  }
  for (const [look, filter] of Object.entries(LOOKS)) {
    const shots: Shot[] = [];
    const missed: string[] = [];
    for (const [n, name] of names.entries()) {
      state.textContent = `${look}: photo ${n + 1} of ${names.length}`;
      const canvas = document.createElement("canvas");
      canvas.width = pictures[n].width;
      canvas.height = pictures[n].height;
      const ctx = canvas.getContext("2d")!;
      ctx.filter = filter;
      ctx.drawImage(pictures[n], 0, 0);
      const truth = placementFromFen(name.replace(/(_\d+)?\.JPG$/i, "").replaceAll("-", "/"));
      const result = await scanBoard(model, asVideo(canvas), { signal: new AbortController().signal, reads: [2, 4], attempts: 3 });
      if (result === null) missed.push(name.split(".")[0]);
      else shots.push({ name, truth, update: alignToPosition({ update: result.update, direction: null, board: null }, truth).update });
      if (n === 5) pics.append(canvas);
    }
    say(`\n## ${look}. Found ${shots.length} of ${names.length}. Missed: ${missed.length > 12 ? missed.length : missed.join(" ")}`);
    const isStart = (s: Shot) => s.name.startsWith("rnbqkbnr-pppppppp-8-8-8-8-");
    const others = shots.filter((s) => !isStart(s));
    // Every shot is judged by what was learned from others: one in three teaches, the rest test
    for (const count of [3, 6, 12]) {
      const step = Math.max(2, Math.floor(others.length / count));
      const lessons = others.filter((_, i) => i % step === 0).slice(0, count), tests = others.filter((s) => !lessons.includes(s));
      const begin = performance.now();
      const { adapter, before, after } = study(lessons);
      const ms = Math.round(performance.now() - begin);
      report(`Untaught, on the ${tests.length} left`, tests, (u) => u);
      report(`Taught ${lessons.length} (own check ${before.toFixed(2)} to ${after.toFixed(2)}, ${adapter ? "used" : "not used"}, ${ms} ms)`, tests, (u) => applyAdapter(adapter, u));
    }
  }
  state.textContent = "Finished";
};
document.querySelector<HTMLButtonElement>("#go")!.onclick = () => void run().catch((e: unknown) => { state.textContent = `Failed: ${String(e)}`; });
