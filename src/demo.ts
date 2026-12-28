import type { Corners, Detection, Model, Point } from "@chesscam/recorder";
import { Chess } from "chess.js";
import { type Placement, placementFromFen, squareIndex } from "./chess/position";
import { DEMO_FEN } from "./demo-fen";
import { LABELS } from "./vision/reading";
import { boardMatrix, project } from "./vision/geometry";
import { drawMarks, type Marks } from "./ui/overlay";
import { pieceImage } from "./ui/pieces";

const DEMO_MOVES = ["h3", "Bh5", "Nxe5", "Bxd1", "Bxf7+", "Ke7", "Nd5#"];

type Media = HTMLCanvasElement & HTMLVideoElement;
/** Lets a canvas stand in for the <video> that the board reader and the move tracker expect. */
export const asVideo = (canvas: HTMLCanvasElement): Media => {
  const fixed = { readyState: 4, seeking: false, srcObject: {}, currentSrc: "", playbackRate: 1 };
  for (const [key, value] of Object.entries(fixed)) Object.defineProperty(canvas, key, { value });
  Object.defineProperty(canvas, "videoWidth", { get: () => canvas.width });
  Object.defineProperty(canvas, "videoHeight", { get: () => canvas.height });
  return canvas as unknown as Media;
};

const MOVE_MS = 700;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** A chess set drawn in perspective that plays a short game by itself. */
export class DemoScene {
  readonly media: Media;
  #ctx: CanvasRenderingContext2D;
  #game = new Chess(DEMO_FEN);
  #ply = 0;
  #moving: { from: number; to: number; piece: string; start: number } | null = null;
  #next = Infinity;
  #frame = 0;
  corners: Corners<Point> = [[0, 0], [1, 0], [1, 1], [0, 1]];
  /** Shows the coming move on the board (for the home screen, which has no engine running). */
  selfMarked = false;
  loop = false;
  onEnd: (() => void) | null = null;
  pace = 4200;

  constructor(width: number, height: number) {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width, height });
    this.media = asVideo(canvas);
    this.#ctx = canvas.getContext("2d")!;
    for (const letter of "PNBRQKpnbrqk") pieceImage(letter);
    const tick = (now: number) => {
      this.#step(now);
      this.#draw(now);
      this.#frame = requestAnimationFrame(tick);
    };
    this.#frame = requestAnimationFrame(tick);
  }

  play(delay = this.pace): void { this.#next = performance.now() + delay; }
  restart(): void {
    this.#game = new Chess(DEMO_FEN);
    this.#ply = 0;
    this.#moving = null;
    this.play();
  }
  destroy(): void { cancelAnimationFrame(this.#frame); }

  #step(now: number): void {
    if (this.#moving !== null && now - this.#moving.start > MOVE_MS) {
      this.#moving = null;
      if (this.#ply === DEMO_MOVES.length) {
        this.onEnd?.();
        this.#next = this.loop ? now + 3500 : Infinity;
      }
    }
    if (now < this.#next) return;
    if (this.#ply === DEMO_MOVES.length) return this.restart();
    const move = this.#game.move(DEMO_MOVES[this.#ply++]);
    const piece = move.color === "w" ? move.piece.toUpperCase() : move.piece;
    this.#moving = { from: squareIndex(move.from), to: squareIndex(move.to), piece, start: now };
    this.#next = this.#ply === DEMO_MOVES.length ? Infinity : now + this.pace;
  }

  /** What a camera would see: a piece in someone's hand is on neither square. */
  get visible(): Placement {
    const board = placementFromFen(this.#game.fen());
    if (this.#moving !== null) board[this.#moving.to] = ".";
    return board;
  }

  #draw(now: number): void {
    const ctx = this.#ctx, { width: w, height: h } = this.media;
    // A pinhole camera above White's side, swaying a little as if hand held
    const sway = calm.matches ? 0 : 1;
    const yaw = 0.1 + sway * 0.05 * Math.sin(now / 2600), pitch = 0.92 + sway * 0.02 * Math.sin(now / 1900);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), distance = 15;
    const raw = (x: number, y: number, z = 0): Point => {
      const rx = x * cy - y * sy, ry = x * sy + y * cy;
      const up = ry * sp + z * cp, depth = distance + ry * cp - z * sp;
      return [rx / depth, -up / depth];
    };
    const outer = [raw(-4.4, 4.4), raw(4.4, 4.4), raw(4.4, -4.4), raw(-4.4, -4.4)];
    const xs = outer.map((p) => p[0]), ys = outer.map((p) => p[1]);
    const spanX = Math.max(...xs) - Math.min(...xs), spanY = Math.max(...ys) - Math.min(...ys);
    const scale = Math.min((0.96 * w) / spanX, (0.8 * h) / spanY);
    const midX = (Math.max(...xs) + Math.min(...xs)) / 2, midY = (Math.max(...ys) + Math.min(...ys)) / 2;
    const at = (x: number, y: number, z = 0): Point => {
      const [px, py] = raw(x, y, z);
      return [w / 2 + (px - midX) * scale, 0.54 * h + (py - midY) * scale];
    };
    this.corners = [at(-4, 4), at(4, 4), at(4, -4), at(-4, -4)];

    ctx.fillStyle = "#143a2e";
    ctx.fillRect(0, 0, w, h);
    const quad = (points: Point[], fill: string) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const drop = 0.012 * h;
    quad(outer.map((_, i) => { const [x, y] = [at(-4.4, 4.4), at(4.4, 4.4), at(4.4, -4.4), at(-4.4, -4.4)][i]; return [x, y + drop]; }), "#0a2019");
    quad([at(-4.4, 4.4), at(4.4, 4.4), at(4.4, -4.4), at(-4.4, -4.4)], "#ece7cf");
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) - 4, y = Math.floor(i / 8) - 4;
      if ((Math.floor(i / 8) + i) % 2 === 0) quad([at(x, y + 1), at(x + 1, y + 1), at(x + 1, y), at(x, y)], "#3f7d5c");
    }
    quad([at(-4, 4), at(4, 4), at(4, 3.97), at(-4, 3.97)], "#3f7d5c");
    ctx.fillStyle = "#2b5a42";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 8; i++) {
      const [ax, ay] = at(i - 3.5, -4.2), [bx, by] = at(-4.2, i - 3.5);
      ctx.font = `600 ${0.028 * Math.min(w, h)}px "Anek Latin Variable", sans-serif`;
      ctx.fillText("abcdefgh"[i], ax, ay);
      ctx.fillText(String(i + 1), bx, by);
    }

    if (this.selfMarked && this.#moving === null && this.#ply < DEMO_MOVES.length) {
      const next = new Chess(this.#game.fen()).move(DEMO_MOVES[this.#ply]);
      const marks: Marks = { from: next.from, to: next.to, arrow: true };
      drawMarks(ctx, boardMatrix(this.corners), marks);
    }

    // Standing pieces, far ones first
    const standing = this.visible.map((piece, i) => ({ piece, x: (i % 8) - 3.5, y: Math.floor(i / 8) - 3.5, lift: 0 })).filter((p) => p.piece !== ".");
    if (this.#moving !== null) {
      const { from, to, piece, start } = this.#moving;
      const p = Math.min(1, (now - start) / MOVE_MS), ease = p * p * (3 - 2 * p);
      const mix = (a: number, b: number) => a + (b - a) * ease - 3.5;
      standing.push({ piece, x: mix(from % 8, to % 8), y: mix(Math.floor(from / 8), Math.floor(to / 8)), lift: 0.5 * Math.sin(Math.PI * p) });
    }
    standing.sort((a, b) => b.y - a.y);
    for (const { piece, x, y, lift } of standing) {
      const [bx, by] = at(x, y - 0.24), size = 1.12 * Math.abs(at(x + 0.5, y)[0] - at(x - 0.5, y)[0]);
      ctx.fillStyle = "rgb(10 32 25 / .3)";
      ctx.beginPath();
      ctx.ellipse(bx + 0.06 * size, by, 0.36 * size, 0.13 * size, 0, 0, 7);
      ctx.fill();
      const image = pieceImage(piece);
      if (image.complete && image.naturalWidth > 0) ctx.drawImage(image, bx - size / 2, by - size * (0.88 + lift), size, size);
    }
  }
}

/**
 * Stands in for the board reader in the demo. It reports the scene's own position in the model's format, slightly
 * unsure of one knight, so the rest of the app runs exactly as with a camera.
 */
export const demoModel = (scene: DemoScene): Model => ({
  locates: true,
  delete: () => undefined,
  detect: async (): Promise<Detection> => {
    const board = scene.visible;
    const corners = scene.corners.map((c) => [...c]) as Corners<Point>;
    await new Promise((resolve) => setTimeout(resolve, 90));
    const update = board.map((piece, i) => {
      const sure = i === squareIndex("c6") && piece === "n" ? 0.62 : 0.97;
      const row: number[] = new Array(LABELS.length).fill((1 - sure) / (LABELS.length - 1));
      row[LABELS.indexOf(piece)] = sure;
      return row;
    });
    const top = project(boardMatrix(corners), 4, 0), bottom = project(boardMatrix(corners), 4, 8);
    return { update, direction: [top[0] - bottom[0], top[1] - bottom[1]], board: { corners, inliers: 64, sigma: 0.2 } };
  }
});
