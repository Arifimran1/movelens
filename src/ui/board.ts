import { type Placement, squareIndex, squareName } from "../chess/position";
import { arrowShape, type Marks } from "./overlay";
import { pieceUrl } from "./pieces";

export interface BoardView {
  board: Placement;
  flipped?: boolean;
  marks?: Marks;
  selected?: number | null;
  /** Squares to point out for checking. */
  unsure?: Set<number>;
  targets?: Set<number>;
  last?: string;
  label: (square: string, piece: string) => string;
  onTap?: (square: number) => void;
}

/** A flat diagram, 8 by 8 buttons with an arrow drawn over them. */
export const drawBoard = (el: HTMLElement, view: BoardView): void => {
  const { board, flipped = false, marks = {}, selected = null, unsure, targets, last = "", label, onTap } = view;
  el.className = "board";
  // Keeps keyboard focus on the same square when the board is drawn again
  const focused = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.square : undefined;
  const cells: string[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const i = flipped ? 8 * row + (7 - col) : 8 * (7 - row) + col;
      const name = squareName(i), piece = board[i];
      const classes = [
        (Math.floor(i / 8) + i) % 2 ? "light" : "dark",
        i === selected ? "selected" : "", unsure?.has(i) ? "unsure" : "", targets?.has(i) ? "target" : "",
        name === marks.from || name === marks.to ? "marked" : "",
        last && (name === last.slice(0, 2) || name === last.slice(2, 4)) ? "last" : ""
      ].filter(Boolean).join(" ");
      const coords = (col === 0 ? `<i class="rank">${name[1]}</i>` : "") + (row === 7 ? `<i class="file">${name[0]}</i>` : "");
      const picture = piece === "." ? "" : `<img src="${pieceUrl(piece)}" alt="" draggable="false">`;
      cells.push(`<button type="button" class="sq ${classes}" data-square="${i}" aria-label="${label(name, piece)}"${onTap ? "" : " tabindex=-1"}>${picture}${coords}</button>`);
    }
  }
  const points = marks.arrow && marks.from && marks.to
    ? arrowShape(marks.from, marks.to).map(([x, y]) => (flipped ? [8 - x, 8 - y] : [x, y]).map((v) => v.toFixed(3)).join()).join(" ") : "";
  el.innerHTML = cells.join("") + (points ? `<svg viewBox="0 0 8 8" aria-hidden="true"><polygon points="${points}"/></svg>` : "");
  el.onclick = onTap ? (event) => {
    const square = (event.target as Element).closest<HTMLElement>("[data-square]")?.dataset.square;
    if (square !== undefined) onTap(Number(square));
  } : null;
  if (focused !== undefined) el.querySelector<HTMLElement>(`[data-square="${focused}"]`)?.focus();
};
export { squareIndex };
