import type { Corners, Point } from "@chesscam/recorder";
import { squareIndex } from "../chess/position";
import { boardMatrix, type Matrix, project, squareOrigin } from "../vision/geometry";

export interface Marks { from?: string; to?: string; arrow?: boolean; check?: string }

/** An arrow between two squares as a shape in board coordinates. */
export const arrowShape = (from: string, to: string): Point[] => {
  const [fx, fy] = squareOrigin(squareIndex(from)), [tx, ty] = squareOrigin(squareIndex(to));
  const dx = tx - fx, dy = ty - fy, length = Math.hypot(dx, dy);
  const ux = dx / length, uy = dy / length;
  const at = (along: number, across: number): Point => [fx + 0.5 + ux * along - uy * across, fy + 0.5 + uy * along + ux * across];
  const tip = length + 0.12, neck = tip - 0.62, half = 0.13, head = 0.36;
  return [at(0.18, half), at(neck, half), at(neck, head), at(tip, 0), at(neck, -head), at(neck, -half), at(0.18, -half)];
};

const MARIGOLD = "#ffc21a", INK = "#0c261e";

const trace = (ctx: CanvasRenderingContext2D, points: Point[]) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

/** Draws marks lying on the board, in its perspective. `m` goes from board to canvas coordinates. */
export const drawMarks = (ctx: CanvasRenderingContext2D, m: Matrix, marks: Marks): void => {
  const at = (x: number, y: number) => project(m, x, y);
  const unit = Math.hypot(at(4.5, 4)[0] - at(3.5, 4)[0], at(4.5, 4)[1] - at(3.5, 4)[1]);
  ctx.lineJoin = "round";
  for (const [square, strong] of [[marks.from, !marks.arrow], [marks.to, !marks.arrow]] as const) {
    if (square === undefined) continue;
    const [x, y] = squareOrigin(squareIndex(square));
    trace(ctx, [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)]);
    ctx.fillStyle = strong ? "rgb(255 194 26 / .5)" : "rgb(255 194 26 / .2)";
    ctx.fill();
    ctx.lineWidth = Math.max(2, unit * 0.07);
    ctx.strokeStyle = MARIGOLD;
    ctx.stroke();
  }
  if (marks.arrow && marks.from && marks.to) {
    trace(ctx, arrowShape(marks.from, marks.to).map(([x, y]) => at(x, y)));
    ctx.lineWidth = Math.max(3, unit * 0.1);
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = MARIGOLD;
    ctx.fill();
  }
};

export const drawOutline = (ctx: CanvasRenderingContext2D, corners: Point[]): void => {
  trace(ctx, corners);
  ctx.lineJoin = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgb(12 38 30 / .7)";
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = MARIGOLD;
  ctx.stroke();
};

/**
 * The picture (camera, photo or demo) with a drawing layer on top that follows the board. Readings come a few times a
 * second, so the layer glides between them, ignores tiny jitter, and fades when the board hasn't been seen for a bit.
 */
export class Stage {
  readonly el = document.createElement("div");
  #canvas = document.createElement("canvas");
  #media: HTMLElement & { videoWidth: number; videoHeight: number };
  #cover: boolean;
  #target: Corners<Point> | null = null;
  #shown: Corners<Point> | null = null;
  #seen = 0;
  #frame = 0;
  marks: Marks = {};
  outline = false;
  /** Keep showing the last corners: a photo doesn't move. */
  still = false;

  constructor(media: HTMLElement & { videoWidth: number; videoHeight: number }, cover: boolean) {
    this.#media = media;
    this.#cover = cover;
    this.el.className = "stage";
    media.classList.add("media");
    this.#canvas.className = "layer";
    this.#canvas.setAttribute("aria-hidden", "true");
    this.el.append(media, this.#canvas);
    // Browsers pause a video when it leaves the page, as it does between screens, or when the app is put away
    document.addEventListener("visibilitychange", this.#resume);
    queueMicrotask(this.#resume);
    const loop = () => {
      this.#draw();
      this.#frame = requestAnimationFrame(loop);
    };
    this.#frame = requestAnimationFrame(loop);
  }

  see(corners: Corners<Point> | null): void {
    if (corners === null) return;
    // After a gap the board may be anywhere, so jump rather than glide
    if (performance.now() - this.#seen > 2500) this.#shown = null;
    this.#target = corners;
    this.#seen = performance.now();
  }

  forget(): void { this.#target = this.#shown = null; }
  #resume = (): void => {
    if (this.#media instanceof HTMLVideoElement && this.#media.paused && !document.hidden) {
      void this.#media.play().catch((error: unknown) => console.error("The camera picture didn't start again", error));
    }
  };

  destroy(): void {
    document.removeEventListener("visibilitychange", this.#resume);
    cancelAnimationFrame(this.#frame);
    this.el.remove();
  }

  #draw(): void {
    const { videoWidth: mw, videoHeight: mh } = this.#media;
    const cw = this.el.clientWidth, ch = this.el.clientHeight;
    if (!mw || !mh || !cw || !ch) return;
    // Fills the space, but never crops so much that part of the board is likely to be out of sight
    const whole = Math.min(cw / mw, ch / mh);
    const scale = this.#cover ? Math.min(Math.max(cw / mw, ch / mh), 1.25 * whole) : whole;
    const left = (cw - mw * scale) / 2, top = (ch - mh * scale) / 2;
    Object.assign(this.#media.style, { width: `${mw * scale}px`, height: `${mh * scale}px`, left: `${left}px`, top: `${top}px` });

    const ratio = Math.min(2, devicePixelRatio);
    const w = Math.round(cw * ratio), h = Math.round(ch * ratio);
    if (this.#canvas.width !== w || this.#canvas.height !== h) Object.assign(this.#canvas, { width: w, height: h });
    const ctx = this.#canvas.getContext("2d")!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (this.#target === null) return;

    const width = Math.hypot(this.#target[1][0] - this.#target[0][0], this.#target[1][1] - this.#target[0][1]);
    this.#shown = this.#shown === null ? this.#target : this.#target.map(([x, y], i) => {
      const [sx, sy] = this.#shown![i];
      const pull = Math.min(0.35, 0.03 + (2 * Math.hypot(x - sx, y - sy)) / width);
      return [sx + (x - sx) * pull, sy + (y - sy) * pull];
    }) as Corners<Point>;
    const age = performance.now() - this.#seen;
    ctx.globalAlpha = this.still ? 1 : Math.max(0, Math.min(1, 1 - (age - 1800) / 700));
    const corners = this.#shown.map(([x, y]) => [x * scale + left, y * scale + top]) as Corners<Point>;
    if (this.outline) drawOutline(ctx, corners);
    drawMarks(ctx, boardMatrix(corners), this.marks);
    ctx.globalAlpha = 1;
  }
}
