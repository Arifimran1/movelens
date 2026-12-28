import "@fontsource-variable/anek-latin/standard.css";
import "@fontsource-variable/anek-bangla/standard.css";
import "./style.css";
import { createRecorder, type Detection, type Game, makeBoard, type Model, newGame, type Recorder } from "@chesscam/recorder";
import { Chess } from "chess.js";
import { type Advice, advise, verdict, whiteShare } from "./chess/coach";
import { type Analysis, Engine } from "./chess/engine";
import { EMPTY_BOARD, forcedTurn, impossibleSide, makeFen, type Placement, placementFromFen, problemWith, type Side, squareIndex, squareName } from "./chess/position";
import { asVideo, demoModel, DemoScene } from "./demo";
import { DEMO_FEN } from "./demo-fen";
import { lang, num, pieceName, reasonText, setLang, t, verdictText } from "./i18n";
import { drawBoard } from "./ui/board";
import { type Marks, Stage } from "./ui/overlay";
import { pieceUrl } from "./ui/pieces";
import { keepAligned, loadReader } from "./vision/model";
import { addLesson, applyAdapter, ENOUGH, forgetLessons, learnedSoFar, lessonCount } from "./vision/lessons";
import { disagreements, goodFit, turnPlacement } from "./vision/reading";
import { scanBoard } from "./vision/scanner";

const app = document.querySelector<HTMLElement>("#app")!;
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
/** Squares the model is less sure of than this are pointed out for checking. */
const UNSURE = 0.85;

type Media = HTMLElement & HTMLVideoElement;
interface Source {
  kind: "camera" | "photo" | "demo";
  media: Media;
  model: () => Promise<Model>;
  stop: () => void;
  scene?: DemoScene;
}
type CoachFor = Side | "both";
/** What to show without being asked: 1 the piece, 2 the square it goes to, 3 the whole move. */
type Level = 1 | 2 | 3;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };
let level = (Number(read("level")) || 3) as Level;
/** The side the player sits on. Only their moves are suggested, and their side is taken to be nearest the camera. */
let mySide: Side = read("side") === "b" ? "b" : "w";
let coachFor: CoachFor = mySide;
const setSide = (value: CoachFor): void => {
  coachFor = value;
  if (value === "both") return;
  mySide = value;
  save("side", value);
};
let source: Source | null = null;
/** Scanning to teach the app a board, rather than to play. */
let teaching = false;

/** Corrects a reading for the player's own set. The demo isn't their set. */
const adapt = (update: number[][]): number[][] =>
  source?.kind === "demo" ? update : applyAdapter(learnedSoFar().adapter, update);
/** Undoes the current screen: its timers, loops and listeners. */
let leave: () => void = () => undefined;

const h = (html: string): HTMLElement => {
  const box = document.createElement("template");
  box.innerHTML = html.trim();
  return box.content.firstElementChild as HTMLElement;
};
const show = (screen: HTMLElement, cleanup: () => void = () => undefined): void => {
  leave();
  leave = cleanup;
  app.replaceChildren(screen);
};
const on = (root: HTMLElement, action: string, run: () => void): void =>
  root.querySelectorAll<HTMLElement>(`[data-do="${action}"]`).forEach((el) => { el.onclick = run; });

const segment = (name: string, options: [value: string, label: string][], value: string): string =>
  `<div class="segment" role="radiogroup" aria-labelledby="${name}-label">${options.map(([v, label]) =>
    `<label><input type="radio" name="${name}" value="${v}"${v === value ? " checked" : ""}><span>${label}</span></label>`).join("")}</div>`;

const dropSource = (): void => {
  source?.stop();
  source = null;
};

// ---- Home

const home = (): void => {
  dropSource();
  teaching = false;
  coachFor = mySide;
  const scene = new DemoScene(900, 760);
  scene.selfMarked = scene.loop = true;
  scene.pace = 2600;
  scene.play();
  scene.media.setAttribute("aria-hidden", "true");
  const screen = h(`
    <main class="home">
      <div class="hero"></div>
      <div class="intro">
        <div class="top"><h1>MoveLens</h1><button type="button" class="plain" data-do="lang" lang="${lang === "bn" ? "en" : "bn"}">${t.language}</button></div>
        <p class="tagline">${t.tagline}</p>
        <div class="mine"><p id="mine-label">${t.coachFor}</p>${segment("mine", [["w", t.white], ["b", t.black]], mySide)}</div>
        <button type="button" class="primary" data-do="scan">${t.scan}</button>
        <div class="others">
          <button type="button" class="secondary" data-do="photo">${t.photo}</button>
          <button type="button" class="secondary" data-do="manual">${t.manual}</button>
          <button type="button" class="secondary" data-do="teach">${t.teach}</button>
          <button type="button" class="secondary" data-do="demo">${t.demo}</button>
        </div>
        <p class="note">${t.privacy} ${t.download}</p>
        <p class="note">${t.fair}</p>
        <footer>
          <p>${t.builtBy}</p>
          <nav><a href="https://arifimran1.github.io/">${t.portfolio}</a><a href="https://www.linkedin.com/in/arifimran1/">LinkedIn</a><a href="https://github.com/Arifimran1">GitHub</a><a href="/licences.txt">${t.source}</a></nav>
        </footer>
      </div>
    </main>`);
  screen.querySelector(".hero")!.append(scene.media);
  on(screen, "lang", () => { setLang(lang === "bn" ? "en" : "bn"); home(); });
  on(screen, "scan", () => void openCamera());
  screen.querySelectorAll<HTMLInputElement>("input[name=mine]").forEach((el) => { el.onchange = () => setSide(el.value as Side); });
  on(screen, "photo", pickPhoto);
  on(screen, "teach", () => teach());
  on(screen, "manual", () => confirm({ board: placementFromFen(START), unsure: new Set() }));
  on(screen, "demo", openDemo);
  show(screen, () => scene.destroy());
};

const pickPhoto = (): void => {
  const file = document.createElement("input");
  file.type = "file";
  file.accept = "image/*";
  file.onchange = () => { if (file.files?.[0]) void openPhoto(file.files[0]); };
  file.click();
};

// ---- Teach

const teach = (note = ""): void => {
  teaching = true;
  const count = lessonCount();
  const one = (n: number) => num(n.toFixed(1));
  const { adapter, before, after } = learnedSoFar();
  const result = note || (count === 0 ? "" : count < ENOUGH ? t.teachMore : before === 0 ? t.teachFine
    : adapter === null ? t.teachNoGain : t.teachGain(one(before), one(after)));
  const screen = h(`
    <main class="message teach">
      <h2>${t.teach}</h2>
      <p>${t.teachHow}</p>
      <div class="learned" role="status"><strong>${count === 0 ? t.teachNone : t.teachCount(num(count), count === 1)}</strong>${result ? `<p>${result}</p>` : ""}</div>
      <div class="stack">
        <button type="button" class="primary" data-do="scan">${t.scan}</button>
        <button type="button" class="secondary" data-do="photo">${t.photo}</button>
        ${count > 0 ? `<button type="button" class="secondary" data-do="forget">${t.forget}</button>` : ""}
        <button type="button" class="secondary" data-do="home">${t.back}</button>
      </div>
      <p class="note">${t.teachStays}</p>
    </main>`);
  on(screen, "scan", () => { if (source?.kind === "camera") void scan(); else void openCamera(); });
  on(screen, "photo", pickPhoto);
  on(screen, "forget", () => { forgetLessons(); teach(); });
  on(screen, "home", home);
  show(screen);
};

// ---- Where the picture comes from

const camera = async (): Promise<Source> => {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
  });
  const video = document.createElement("video");
  video.muted = video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  return {
    kind: "camera", media: video,
    model: () => loadReader(() => undefined),
    stop: () => stream.getTracks().forEach((track) => track.stop())
  };
};

const openCamera = async (): Promise<void> => {
  message(t.startingCamera, "");
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
    dropSource();
    source = await camera();
    void scan();
  } catch (error) {
    const missing = error instanceof DOMException && (error.name === "NotFoundError" || error.name === "OverconstrainedError");
    message(missing ? t.camMissing : t.camDenied, missing ? t.camMissingTip : t.camDeniedTip, () => void openCamera());
  }
};

const openPhoto = async (file: File): Promise<void> => {
  message(t.readingPhoto, "");
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    dropSource();
    source = { kind: "photo", media: asVideo(canvas), model: () => loadReader(() => undefined), stop: () => undefined };
    void scan();
  } catch {
    message(t.photoFail, t.photoFailTip);
  }
};

const openDemo = (): void => {
  dropSource();
  coachFor = "both";
  const scene = new DemoScene(900, 900);
  source = { kind: "demo", media: scene.media, scene, model: () => Promise.resolve(demoModel(scene)), stop: () => scene.destroy() };
  void scan();
};

/** A plain screen for waiting and for problems, always with a way on. */
const message = (title: string, tip: string, retry?: () => void): void => {
  const failed = tip !== "";
  const screen = h(`
    <main class="message" role="status">
      <h2>${title}</h2>${tip ? `<p>${tip}</p>` : ""}
      ${failed ? `<div class="stack">${retry ? `<button type="button" class="primary" data-do="retry">${t.retry}</button>` : ""}
        <button type="button" class="secondary" data-do="manual">${t.manual}</button>
        <button type="button" class="secondary" data-do="home">${t.back}</button></div>` : ""}
    </main>`);
  if (retry) on(screen, "retry", retry);
  on(screen, "manual", () => { dropSource(); teaching = false; confirm({ board: placementFromFen(START), unsure: new Set() }); });
  on(screen, "home", () => (teaching ? teach() : home()));
  show(screen);
};

// ---- Scan

const scan = async (): Promise<void> => {
  const from = source!;
  const stage = new Stage(from.media, from.kind === "camera");
  stage.outline = true;
  stage.still = from.kind === "photo";
  const stop = new AbortController();
  const screen = h(`
    <main class="play scanning">
      <section class="panel">
        <div class="status" role="status"><h2></h2><p></p></div>
        <progress max="1" value="0"></progress>
        <div class="tools"><button type="button" class="secondary" data-do="home">${t.back}</button></div>
        ${from.kind === "demo" ? `<p class="note">${t.demoNote}</p>` : ""}
      </section>
    </main>`);
  screen.prepend(stage.el);
  on(screen, "home", () => (teaching ? teach() : home()));
  const bar = screen.querySelector("progress")!;
  const say = (title: string, tip = "", value: number | null = 0) => {
    const h2 = screen.querySelector("h2")!, p = screen.querySelector(".status p")!;
    if (h2.textContent !== title) h2.textContent = title;
    if (p.textContent !== tip) p.textContent = tip;
    if (value !== null) bar.value = value;
  };
  show(screen, () => {
    stop.abort();
    stage.destroy();
  });

  let model: Model;
  try {
    say(t.loadingModel);
    if (from.kind !== "demo") {
      await loadReader((f) => { if (f > 0) say(f < 1 ? t.loadingPct(num(Math.round(100 * f))) : t.loadingModel, "", f); });
    }
    model = await from.model();
  } catch (error) {
    console.error(error);
    if (!stop.signal.aborted) message(t.modelFail, t.modelFailTip, () => void scan());
    return;
  }
  if (stop.signal.aborted) return;

  const live = from.kind !== "photo";
  let lost = performance.now();
  say(live ? t.findBoard : t.readingPhoto, live ? t.findBoardTip : "");
  try {
    const result = await scanBoard(model, from.media, {
      signal: stop.signal,
      reads: from.kind === "photo" ? [2, 4] : [4, 12],
      attempts: from.kind === "photo" ? 3 : Infinity,
      adapt,
      near: from.kind === "demo" ? undefined : mySide,
      onProgress: (corners, done) => {
        stage.see(corners);
        if (corners !== null) {
          say(live ? t.reading : t.readingPhoto, "", done);
          lost = performance.now();
        } else if (live) {
          const slow = performance.now() - lost > 9000;
          say(slow ? t.noBoardYet : t.findBoard, slow ? t.noBoardYetTip : t.findBoardTip, 0);
        }
      }
    });
    if (stop.signal.aborted) return;
    if (result === null) return message(t.photoFail, t.photoFailTip);
    navigator.vibrate?.(40);
    const { media } = from;
    const picture = document.createElement("canvas");
    Object.assign(picture, { width: media.videoWidth, height: media.videoHeight });
    picture.getContext("2d")!.drawImage(media, 0, 0);
    confirm({
      board: result.board, corners: result.corners, update: result.update, picture: from.kind === "demo" ? undefined : picture,
      unsure: new Set(result.confidence.flatMap((c, i) => (c < UNSURE ? [i] : [])))
    });
  } catch (error) {
    console.error(error);
    if (!stop.signal.aborted) message(t.modelFail, t.modelFailTip, () => void scan());
  }
};

// ---- Confirm

interface Guess {
  board: Placement;
  unsure: Set<number>;
  corners?: NonNullable<Detection["board"]>["corners"];
  update?: number[][];
  picture?: HTMLCanvasElement;
}

const confirm = (guess: Guess): void => {
  let { board, corners, update } = guess;
  let unsure = new Set(guess.unsure);
  let selected: number | null = unsure.size > 0 ? [...unsure][0] : null;
  const scanned = source !== null;
  // Whoever scans wants a move now, so it's most likely their turn; a new game always starts with White
  const likelyTurn = (): Side =>
    forcedTurn(board) ?? (coachFor === "b" && makeFen(board, "w").split(" ")[0] !== START ? "b" : "w");
  let turn = likelyTurn();

  const screen = h(`
    <main class="confirm">
      <div class="diagram"><div></div></div>
      <section class="panel">
        <div class="status"><h2>${scanned ? t.check : t.setup}</h2><p role="status"></p></div>
        <div class="palette"></div>
        <div class="tools">
          <button type="button" class="secondary" data-do="turn">${t.turnBoard}</button>
          <button type="button" class="secondary" data-do="start-pos">${t.startPos}</button>
          <button type="button" class="secondary" data-do="clear">${t.clear}</button>
          ${guess.picture ? `<button type="button" class="secondary" data-do="save" disabled>${t.savePhoto}</button>` : ""}
        </div>
        <div class="choices"${teaching ? " hidden" : ""}>
          <div><p id="turn-label">${t.whoseTurn}</p>${segment("turn", [["w", t.white], ["b", t.black]], turn)}</div>
          <div><p id="for-label">${t.coachFor}</p>${segment("for", [["w", t.white], ["b", t.black], ["both", t.both]], coachFor)}</div>
        </div>
        <p class="problem" role="alert"></p>
        <div class="stack row go"><button type="button" class="primary" data-do="go">${teaching ? t.teachSave : t.start}</button>
        <button type="button" class="secondary" data-do="back">${scanned ? t.rescan : t.back}</button></div>
      </section>
    </main>`);
  const boardEl = screen.querySelector<HTMLElement>(".diagram > div")!;
  const palette = screen.querySelector<HTMLElement>(".palette")!;
  const go = screen.querySelector<HTMLButtonElement>("[data-do=go]")!;
  palette.innerHTML = [..."KQRBNPkqrbnp"].map((p) =>
    `<button type="button" data-piece="${p}" aria-label="${p < "a" ? t.white : t.black} ${pieceName(p.toLowerCase() as "k")}"><img src="${pieceUrl(p)}" alt=""></button>`).join("") +
    `<button type="button" data-piece="." class="erase">${t.emptySquare}</button>`;

  const problem = (): string => {
    if (teaching) return ""; // Any arrangement will do to learn from
    const crowded = impossibleSide(board);
    if (crowded !== null) return t.pCrowded(t.side[crowded]);
    const fen = makeFen(board, turn);
    const found = problemWith(fen);
    if (found !== null) return { "empty": t.pEmpty, "kings": t.pKings, "pawns-on-backrank": t.pPawns, "opposite-check": t.pCheck }[found];
    return new Chess(fen).isGameOver() ? t.pOver : "";
  };
  const draw = () => {
    drawBoard(boardEl, {
      board, unsure, selected, flipped: coachFor === "b",
      label: (square, piece) => `${square} ${piece === "." ? t.emptySquare : pieceName(piece.toLowerCase() as "k")}`,
      onTap: (i) => { selected = i; draw(); }
    });
    screen.querySelector(".status p")!.textContent = !scanned ? t.setupTip : source!.kind !== "demo" && unsure.size === 0 ? `${t.checkSure} ${t.nearYou}` : unsure.size > 0 ? t.checkUnsure(num(unsure.size), unsure.size === 1) : t.checkSure;
    palette.classList.toggle("idle", selected === null);
    palette.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
      b.disabled = selected === null;
      b.classList.toggle("current", selected !== null && board[selected] === b.dataset.piece);
    });
    const text = problem();
    screen.querySelector(".problem")!.textContent = text;
    go.disabled = text !== "";
  };
  const setTurn = (side: Side) => {
    turn = side;
    screen.querySelector<HTMLInputElement>(`input[name=turn][value=${side}]`)!.checked = true;
  };
  const change = (next: Placement) => {
    board = next;
    const forced = forcedTurn(board);
    if (forced !== null) setTurn(forced);
    draw();
  };
  const replace = (next: Placement) => { unsure = new Set(); selected = null; change(next); };

  palette.onclick = (event) => {
    const piece = (event.target as Element).closest<HTMLElement>("[data-piece]")?.dataset.piece;
    if (piece === undefined || selected === null) return;
    const next = [...board];
    next[selected] = piece;
    unsure.delete(selected);
    // On to the next square the camera wasn't sure of; when setting up, stay put
    if (unsure.size > 0) selected = [...unsure][0];
    change(next);
  };
  const turnBy = (quarters: number) => {
    const move = <T,>(squares: T[]) => turnPlacement(EMPTY_BOARD.map((_, i) => String(i)), quarters).map((i) => squares[Number(i)]);
    const marks = move(EMPTY_BOARD.map((_, i) => unsure.has(i)));
    unsure = new Set(marks.flatMap((m, i) => (m ? [i] : [])));
    selected = null;
    if (update) update = move(update);
    if (corners) corners = [0, 1, 2, 3].map((i) => corners![(i + quarters) % 4]) as typeof corners;
    change(move(board));
  };
  on(screen, "turn", () => turnBy(1));
  on(screen, "start-pos", () => replace(placementFromFen(START)));
  on(screen, "clear", () => replace([...EMPTY_BOARD]));
  on(screen, "back", () => (scanned ? void scan() : home()));
  on(screen, "go", () => {
    const used = update !== undefined && source?.kind !== "demo" && addLesson({ update, truth: board });
    if (teaching) teach(used ? "" : t.teachOdd);
    else void coach(makeFen(board, turn), corners);
  });
  // Named by its position, so the photo can be used to test or train the reader
  guess.picture?.toBlob((blob) => {
    const button = screen.querySelector<HTMLButtonElement>("[data-do=save]");
    if (blob === null || button === null) return;
    button.disabled = false;
    button.onclick = () => void savePhoto(new File([blob], `${makeFen(board, turn).split(" ")[0].replaceAll("/", "-")}.jpg`, { type: "image/jpeg" }));
  }, "image/jpeg", 0.92);
  screen.querySelectorAll<HTMLInputElement>("input[name=turn]").forEach((el) => { el.onchange = () => { turn = el.value as Side; draw(); }; });
  screen.querySelectorAll<HTMLInputElement>("input[name=for]").forEach((el) => {
    el.onchange = () => {
      const before = mySide;
      setSide(el.value as CoachFor);
      // The side nearest the camera is theirs, so changing sides turns the scan round
      if (scanned && source!.kind !== "demo" && mySide !== before) turnBy(2);
      setTurn(likelyTurn());
      draw();
    };
  });
  draw();
  show(screen);
};

const savePhoto = async (file: File): Promise<void> => {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    // Closing the share sheet without choosing is fine
    await navigator.share({ files: [file] }).catch(() => undefined);
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
};

// ---- Coach

const coach = async (startFen: string, corners?: Guess["corners"]): Promise<void> => {
  const from = source;
  const stage = from === null ? null : new Stage(from.media, from.kind === "camera");
  let game: Game = newGame(startFen);
  let analysis: Analysis | null = null;
  let advice: Advice | null = null;
  let revealed: Level = level;
  let selected: number | null = null;
  let diagram = stage === null;
  let recorder: Recorder | null = null;
  let seen = performance.now();
  let differentSince: number | null = null;
  let engineFailed = false;
  let closed = false;

  const screen = h(`
    <main class="play coaching">
      <div class="diagram" hidden><div></div></div>
      <section class="panel">
        <div class="bar" role="img"><i></i></div>
        <div class="advice" aria-live="polite"></div>
        <div class="hint"><p id="level-label">${t.hintLabel}</p>${segment("level", [["1", t.hintPiece], ["2", t.hintSquare], ["3", t.hintMove]], String(level))}</div>
        <div class="tools">
          ${stage ? `<button type="button" class="secondary" data-do="view"></button>` : ""}
          <button type="button" class="secondary" data-do="undo">${t.undo}</button>
          ${from && from.kind !== "demo" ? `<button type="button" class="secondary" data-do="rescan">${t.rescan}</button>` : ""}
          ${from?.kind === "demo" ? `<button type="button" class="secondary" data-do="replay">${t.replay}</button>` : ""}
          <button type="button" class="secondary" data-do="home">${t.back}</button>
        </div>
        ${from?.kind === "demo" ? `<p class="note">${t.demoNote}</p>` : ""}
      </section>
    </main>`);
  const diagramEl = screen.querySelector<HTMLElement>(".diagram")!;
  const boardEl = diagramEl.firstElementChild as HTMLElement;
  const adviceEl = screen.querySelector<HTMLElement>(".advice")!;
  const chip = h(`<p class="chip" role="status"></p>`);
  if (stage) {
    if (corners) stage.see(corners);
    stage.still = from!.kind === "photo";
    stage.el.append(chip);
    screen.prepend(stage.el);
  }

  const engine = new Engine((a) => {
    if (a.fen !== game.fen) return;
    analysis = a;
    advice = advise(a.fen, a.line[0], a.score, a.second, game.lastMove);
    draw();
  }, (error) => {
    console.error(error);
    engineFailed = true;
    draw();
  });

  const turn = (): Side => game.fen.split(" ")[1] as Side;
  const coached = () => coachFor === "both" || coachFor === turn();
  const marks = (): Marks => {
    if (advice === null || !coached()) return {};
    if (revealed === 1) return { from: advice.from };
    if (revealed === 2) return { to: advice.to };
    return { from: advice.from, to: advice.to, arrow: true };
  };

  const drawAdvice = () => {
    const chess = new Chess(game.fen);
    const colour = (side: Side) => (side === "w" ? t.white : t.black);
    let html: string;
    if (chess.isCheckmate()) {
      html = `<h2>${t.mateOver(colour(turn() === "w" ? "b" : "w"))}</h2><p>${t.drawTip}</p>`;
    } else if (chess.isGameOver()) {
      html = `<h2>${t.draw}</h2><p>${t.drawTip}</p>`;
    } else if (engineFailed) {
      html = `<h2>${t.waiting(colour(turn()))}</h2><p>${t.engineFail}</p>`;
    } else if (!coached()) {
      html = `<h2>${t.waiting(colour(turn()))}</h2><p>${stage && from!.kind !== "photo" ? t.waitingTip : t.waitingTipBoard}</p>`;
    } else if (advice === null) {
      html = `<h2 class="busy">${t.thinking}</h2><p>&nbsp;</p>`;
    } else if (revealed < 3) {
      const text = revealed === 1 ? t.lookPiece(pieceName(advice.piece), advice.from) : t.lookSquare(advice.to);
      html = `<h2 class="hinted">${text}</h2><button type="button" class="secondary" data-more>${t.more}</button>`;
    } else {
      const letter = advice.color === "w" ? advice.piece.toUpperCase() : advice.piece;
      html = `<h2 class="move"><img src="${pieceUrl(letter)}" alt=""><span>${advice.san}</span></h2>
        <p>${reasonText(advice.reason)}${advice.onlyMove ? ` ${t.onlyMove}` : ""}</p>`;
    }
    // Unchanged advice is left alone, so screen readers don't say it again with each deeper look
    if (adviceEl.dataset.html !== html) {
      adviceEl.dataset.html = html;
      adviceEl.innerHTML = html;
      const more = adviceEl.querySelector<HTMLElement>("[data-more]");
      if (more) more.onclick = () => { revealed = Math.min(3, revealed + 1) as Level; draw(); };
    }
    const bar = screen.querySelector<HTMLElement>(".bar")!;
    if (analysis !== null) {
      bar.style.setProperty("--white", String(whiteShare(analysis.score)));
      const v = verdict(analysis.score);
      bar.setAttribute("aria-label", verdictText(v.side, v.verdict));
      bar.dataset.text = verdictText(v.side, v.verdict);
    }
  };

  const draw = () => {
    if (closed) return;
    drawAdvice();
    if (stage) stage.marks = marks();
    diagramEl.hidden = !diagram;
    if (stage) {
      stage.el.classList.toggle("behind", diagram);
      screen.querySelector("[data-do=view]")!.textContent = !diagram ? t.showBoard : from!.kind === "photo" ? t.showPhoto : t.showCamera;
    }
    screen.querySelector<HTMLButtonElement>("[data-do=undo]")!.disabled = game.moves === "";
    if (!diagram) return;
    const chess = new Chess(game.fen);
    const targets = selected === null ? undefined
      : new Set(chess.moves({ square: squareName(selected) as "e4", verbose: true }).map((m) => squareIndex(m.to)));
    drawBoard(boardEl, {
      board: placementFromFen(game.fen), flipped: coachFor === "b", marks: marks(), selected, targets, last: game.lastMove,
      label: (square, piece) => `${square} ${piece === "." ? t.emptySquare : pieceName(piece.toLowerCase() as "k")}`,
      onTap: (i) => {
        if (selected !== null && targets!.has(i)) play(squareName(selected) + squareName(i));
        else {
          const piece = placementFromFen(game.fen)[i];
          selected = piece !== "." && (piece < "a" ? "w" : "b") === turn() ? i : null;
          draw();
        }
      }
    });
  };

  /** A new position: from the camera, a tap on the diagram, or an undo. */
  const update = (next: Game) => {
    const moved = next.fen !== game.fen;
    game = next;
    if (!moved) return;
    selected = null;
    advice = null;
    revealed = level;
    differentSince = null;
    if (new Chess(game.fen).isGameOver()) engine.clear();
    else engine.analyse(game.fen);
    draw();
  };
  const edit = (change: (board: ReturnType<typeof makeBoard>) => void) => {
    const board = makeBoard(game);
    change(board);
    recorder?.setGame({ moves: board.moves, start: game.start });
    update({ ...game, moves: board.moves, fen: board.fen, lastMove: board.lastMove });
  };
  const play = (uci: string) => edit((board) => { if (board.playUci(uci) === null) board.playUci(`${uci}q`); });

  const status = () => {
    if (stage === null || from!.kind === "photo") return;
    const now = performance.now();
    const different = differentSince !== null && now - differentSince > 5000;
    const text = now - seen > 3500 ? t.lost : different ? t.mismatch : game.lastMove ? t.lastMove(lastSan()) : t.tracking;
    chip.classList.toggle("warn", now - seen > 3500 || different);
    if (chip.textContent !== text) chip.textContent = text;
  };
  const lastSan = () => game.moves.split(" ").at(-1) ?? "";
  const timer = setInterval(status, 400);

  // Phones dim the screen during a long think otherwise
  let lock: { release: () => Promise<void> } | null = null;
  const stayAwake = async () => {
    if (stage === null || document.hidden) return;
    lock = await navigator.wakeLock?.request("screen").catch(() => null) ?? null;
  };
  document.addEventListener("visibilitychange", stayAwake);
  void stayAwake();

  if (coachFor === "b" && stage === null) diagram = true;
  on(screen, "home", home);
  on(screen, "rescan", () => void scan());
  on(screen, "undo", () => edit((board) => board.undo()));
  on(screen, "view", () => { diagram = !diagram; selected = null; draw(); });
  on(screen, "replay", () => {
    recorder?.reset(DEMO_FEN);
    from!.scene!.restart();
    update(newGame(DEMO_FEN));
  });
  screen.querySelectorAll<HTMLInputElement>("input[name=level]").forEach((el) => {
    el.onchange = () => {
      revealed = level = Number(el.value) as Level;
      save("level", el.value);
      draw();
    };
  });

  show(screen, () => {
    closed = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", stayAwake);
    void lock?.release().catch(() => undefined);
    recorder?.destroy();
    engine.terminate();
    stage?.destroy();
  });
  engine.analyse(game.fen);
  draw();
  status();

  if (from === null || from.kind === "photo") return;
  const model = await from.model();
  if (closed) return;
  recorder = createRecorder({
    model: keepAligned(model, () => placementFromFen(game.fen), adapt, (reading) => {
      if (closed || !goodFit(reading)) return;
      seen = performance.now();
      stage!.see(reading.board!.corners);
      if (disagreements(reading.update, placementFromFen(game.fen)) < 4) differentSince = null;
      else differentSince ??= seen;
    }),
    video: from.media, start: startFen, timed: false,
    onUpdate: update,
    onError: (error) => console.error(error)
  });
  recorder.start();
  from.scene?.play(6000);
};

document.documentElement.lang = lang;
home();
