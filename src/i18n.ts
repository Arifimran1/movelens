import type { PieceSymbol } from "chess.js";
import type { Reason, Verdict } from "./chess/coach";

export type Lang = "en" | "bn";

const en = {
  teach: "Teach it your board",
  teachHow: "Scan positions from the middle of a game and fix any mistakes. Five is a good start. The starting position teaches it very little.",
  teachStays: "What it learns stays on this phone. Boards you correct while playing teach it too.",
  teachCount: (n: string, one: boolean) => one ? "1 board learned" : `${n} boards learned`,
  teachNone: "No boards learned yet",
  teachMore: "Scan a few more, with the pieces in different places, and it will check whether it has improved.",
  teachFine: "It already reads your board without mistakes, so nothing needed changing.",
  teachNoGain: "Teaching hasn't helped yet, so it isn't being used. Try boards with more pieces out, in the light you usually play in.",
  teachGain: (before: string, after: string) => `Mistakes per board are down from ${before} to ${after}, checked on boards it wasn't taught with.`,
  teachSave: "Teach this board",
  teachOdd: "That position doesn't look like the board that was scanned, so it wasn't used.",
  forget: "Forget my board",
  savePhoto: "Save photo",
  tagline: "Point your phone at a chess board. See the best move on the board itself.",
  scan: "Scan a board", photo: "Use a photo", manual: "Set up by hand", demo: "Watch the demo",
  fair: "Made for learning and friendly games. Using it in a rated or tournament game is cheating.",
  privacy: "The camera picture is read on your phone and never uploaded.",
  download: "The first scan downloads about 25 MB.",
  back: "Back", retry: "Try again",
  loadingModel: "Getting the board reader ready", loadingPct: (n: string) => `Downloading the board reader, ${n}%`,
  startingCamera: "Starting the camera", findBoard: "Fit the whole board in view",
  findBoardTip: "Scan from your own side of the board, phone tilted down, so every square shows.",
  noBoardYet: "Still looking for the board",
  noBoardYetTip: "Move higher so pieces don't hide each other, and add light if the room is dark.",
  reading: "Hold still, reading the pieces", readingPhoto: "Reading the photo",
  photoFail: "No board found in this photo", photoFailTip: "Use a photo that shows all four corners, taken from above one player's side. With only a few pieces left, set the board up by hand.",
  camDenied: "The camera is blocked", camDeniedTip: "Allow the camera for this site in your browser settings, then try again.",
  camMissing: "No camera found", camMissingTip: "Use a photo instead, or set the board up by hand.",
  modelFail: "The board reader didn't load", modelFailTip: "Check your connection and try again. You can still set the board up by hand.",
  check: "Does this match your board?", checkSure: "Tap any square that's wrong, then pick the right piece.",
  checkUnsure: (n: string, one: boolean) => one ? "Check the outlined square. The camera wasn't sure of it." : `Check the ${n} outlined squares. The camera wasn't sure of them.`,
  setup: "Set up the position", setupTip: "Tap a square, then pick a piece.",
  turnBoard: "Turn board", startPos: "New game", clear: "Clear", emptySquare: "Empty",
  whoseTurn: "Who moves next?", white: "White", black: "Black", both: "Both", coachFor: "I'm playing", nearYou: "Your side is at the bottom.",
  start: "Start coaching",
  pKings: "Each side needs exactly one king.", pPawns: "Pawns can't be on the first or last row.",
  pCheck: "This side can't move next, because the other king is already in check.", pCrowded: (c: string) => `${c} has more pieces than a game allows. One of its squares is probably wrong.`, pEmpty: "Place the pieces first.", pOver: "This game is already over.",
  thinking: "Thinking", lookPiece: (p: string, s: string) => `Look at your ${p} on ${s}.`, lookSquare: (s: string) => `The key square is ${s}.`,
  hintPiece: "Piece", hintSquare: "Square", hintMove: "Move", hintLabel: "How much to show", more: "Show more",
  waiting: (c: string) => `${c} to move`, waitingTip: "Make the move on the board. The next advice appears by itself.",
  waitingTipBoard: "Tap the piece, then where it goes.",
  tracking: "Following the game", lastMove: (m: string) => `Following the game, last move ${m}`,
  lost: "Can't see the whole board", mismatch: "The board looks different from the game", rescan: "Rescan",
  showBoard: "Diagram", showCamera: "Camera", showPhoto: "Photo", undo: "Undo",
  mateOver: (c: string) => `Checkmate. ${c} wins.`, draw: "Draw", drawTip: "The game is over.", replay: "Replay", newScan: "New scan",
  onlyMove: "Every other move is clearly worse.", engineFail: "The chess engine stopped. Reload the page to start it again.",
  demoNote: "Demo board. The camera reading is simulated.", torch: "Light", language: "বাংলা",
  equal: "Even game", side: { w: "White", b: "Black" }, builtBy: "Built by Imran Arif, Senior Software Engineer",
  portfolio: "Portfolio", source: "Licences"
};
type Text = typeof en;

const bn: Text = {
  teach: "আপনার বোর্ড চেনান",
  teachHow: "খেলার মাঝামাঝি অবস্থান স্ক্যান করুন এবং ভুল থাকলে ঠিক করে দিন। শুরুতে পাঁচটি যথেষ্ট। শুরুর অবস্থান থেকে এটি খুব কম শেখে।",
  teachStays: "যা শেখে তা এই ফোনেই থাকে। খেলার সময় ঠিক করা বোর্ড থেকেও এটি শেখে।",
  teachCount: (n) => `${n}টি বোর্ড শেখা হয়েছে`,
  teachNone: "এখনো কোনো বোর্ড শেখানো হয়নি",
  teachMore: "ঘুঁটি ভিন্ন ভিন্ন ঘরে রেখে আরও কয়েকটি স্ক্যান করুন, তারপর উন্নতি হয়েছে কি না এটি যাচাই করবে।",
  teachFine: "এটি আপনার বোর্ড আগে থেকেই নির্ভুল পড়ছে, তাই কিছু বদলাতে হয়নি।",
  teachNoGain: "শেখানোয় এখনো লাভ হয়নি, তাই তা ব্যবহার হচ্ছে না। যে আলোতে সাধারণত খেলেন, সেখানে বেশি ঘুঁটিসহ বোর্ড স্ক্যান করুন।",
  teachGain: (before, after) => `প্রতি বোর্ডে ভুল ${before} থেকে কমে ${after} হয়েছে। যেসব বোর্ড শেখানো হয়নি সেগুলোতে যাচাই করা।`,
  teachSave: "এই বোর্ড শেখান",
  teachOdd: "এই অবস্থানটি স্ক্যান করা বোর্ডের সাথে মেলে না, তাই ব্যবহার করা হয়নি।",
  forget: "আমার বোর্ড ভুলে যান",
  savePhoto: "ছবি রাখুন",
  tagline: "দাবার বোর্ডের দিকে ফোন ধরুন। সেরা চালটি বোর্ডের ওপরেই দেখুন।",
  scan: "বোর্ড স্ক্যান করুন", photo: "ছবি ব্যবহার করুন", manual: "নিজে সাজান", demo: "ডেমো দেখুন",
  fair: "শেখা ও বন্ধুত্বপূর্ণ খেলার জন্য তৈরি। রেটেড বা টুর্নামেন্টের খেলায় ব্যবহার করা প্রতারণা।",
  privacy: "ক্যামেরার ছবি আপনার ফোনেই পড়া হয়, কোথাও পাঠানো হয় না।",
  download: "প্রথম স্ক্যানে প্রায় ২৫ MB ডাউনলোড হবে।",
  back: "ফিরে যান", retry: "আবার চেষ্টা করুন",
  loadingModel: "বোর্ড রিডার তৈরি হচ্ছে", loadingPct: (n) => `বোর্ড রিডার ডাউনলোড হচ্ছে, ${n}%`,
  startingCamera: "ক্যামেরা চালু হচ্ছে", findBoard: "পুরো বোর্ডটি ফ্রেমে আনুন",
  findBoardTip: "নিজের দিক থেকে ফোনটি ওপরে ধরে নিচের দিকে কাত করুন, যেন সব ঘর দেখা যায়।",
  noBoardYet: "এখনো বোর্ড খোঁজা হচ্ছে",
  noBoardYetTip: "ফোনটি আরও ওপরে তুলুন যেন এক ঘুঁটি আরেকটিকে না ঢাকে। ঘর অন্ধকার হলে আলো বাড়ান।",
  reading: "স্থির রাখুন, ঘুঁটি পড়া হচ্ছে", readingPhoto: "ছবিটি পড়া হচ্ছে",
  photoFail: "এই ছবিতে বোর্ড পাওয়া যায়নি", photoFailTip: "এমন ছবি দিন যাতে চারটি কোণাই দেখা যায় এবং একজন খেলোয়াড়ের দিক থেকে ওপর থেকে তোলা। অল্প কয়েকটি ঘুঁটি থাকলে নিজে বোর্ড সাজান।",
  camDenied: "ক্যামেরা বন্ধ করা আছে", camDeniedTip: "ব্রাউজারের সেটিংসে এই সাইটকে ক্যামেরার অনুমতি দিন, তারপর আবার চেষ্টা করুন।",
  camMissing: "ক্যামেরা পাওয়া যায়নি", camMissingTip: "এর বদলে ছবি ব্যবহার করুন, অথবা নিজে বোর্ড সাজান।",
  modelFail: "বোর্ড রিডার লোড হয়নি", modelFailTip: "ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন। চাইলে নিজে বোর্ড সাজাতে পারেন।",
  check: "আপনার বোর্ডের সাথে মিলছে?", checkSure: "কোনো ঘর ভুল থাকলে সেটি চাপুন, তারপর সঠিক ঘুঁটি বেছে নিন।",
  checkUnsure: (n, one) => one ? "দাগ দেওয়া ঘরটি দেখুন। ক্যামেরা এটি নিয়ে নিশ্চিত নয়।" : `দাগ দেওয়া ${n}টি ঘর দেখুন। ক্যামেরা এগুলো নিয়ে নিশ্চিত নয়।`,
  setup: "বোর্ড সাজান", setupTip: "একটি ঘর চাপুন, তারপর ঘুঁটি বেছে নিন।",
  turnBoard: "বোর্ড ঘোরান", startPos: "নতুন খেলা", clear: "খালি করুন", emptySquare: "খালি",
  whoseTurn: "এবার কার চাল?", white: "সাদা", black: "কালো", both: "উভয়", coachFor: "আমি খেলছি", nearYou: "আপনার দিকটি নিচে আছে।",
  start: "কোচিং শুরু করুন",
  pKings: "প্রতি পক্ষের ঠিক একটি করে রাজা থাকতে হবে।", pPawns: "প্রথম বা শেষ সারিতে সৈন্য থাকতে পারে না।",
  pCheck: "এই পক্ষের চাল হতে পারে না, কারণ অন্য রাজা আগে থেকেই কিস্তিতে আছে।", pCrowded: (c) => `${c}র ঘুঁটি নিয়মের চেয়ে বেশি। সম্ভবত কোনো একটি ঘর ভুল আছে।`, pEmpty: "আগে ঘুঁটি বসান।", pOver: "এই খেলা শেষ হয়ে গেছে।",
  thinking: "ভাবছে", lookPiece: (p, s) => `${s} ঘরের ${p}টি দেখুন।`, lookSquare: (s) => `মূল ঘরটি হলো ${s}।`,
  hintPiece: "ঘুঁটি", hintSquare: "ঘর", hintMove: "চাল", hintLabel: "কতটুকু দেখাবে", more: "আরও দেখান",
  waiting: (c) => `এবার ${c}র চাল`, waitingTip: "বোর্ডে চালটি দিন। পরের পরামর্শ নিজে থেকেই আসবে।",
  waitingTipBoard: "ঘুঁটিটি চাপুন, তারপর যে ঘরে যাবে সেটি চাপুন।",
  tracking: "খেলা অনুসরণ করছে", lastMove: (m) => `খেলা অনুসরণ করছে, শেষ চাল ${m}`,
  lost: "পুরো বোর্ড দেখা যাচ্ছে না", mismatch: "বোর্ডটি খেলার সাথে মিলছে না", rescan: "স্ক্যান",
  showBoard: "ডায়াগ্রাম", showCamera: "ক্যামেরা", showPhoto: "ছবি", undo: "ফেরান",
  mateOver: (c) => `কিস্তিমাত। ${c} জিতেছে।`, draw: "ড্র", drawTip: "খেলা শেষ।", replay: "আবার চালান", newScan: "নতুন স্ক্যান",
  onlyMove: "অন্য সব চাল স্পষ্টভাবে খারাপ।", engineFail: "দাবার ইঞ্জিন বন্ধ হয়ে গেছে। আবার চালু করতে পেজটি রিলোড করুন।",
  demoNote: "ডেমো বোর্ড। ক্যামেরার পড়াটি কৃত্রিম।", torch: "আলো", language: "English",
  equal: "সমান অবস্থা", side: { w: "সাদা", b: "কালো" }, builtBy: "তৈরি করেছেন ইমরান আরিফ, সিনিয়র সফটওয়্যার ইঞ্জিনিয়ার",
  portfolio: "পোর্টফোলিও", source: "লাইসেন্স"
};

const PIECES: Record<Lang, Record<PieceSymbol, string>> = {
  en: { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" },
  bn: { p: "সৈন্য", n: "ঘোড়া", b: "হাতি", r: "নৌকা", q: "মন্ত্রী", k: "রাজা" }
};

const stored = (() => { try { return localStorage.getItem("lang"); } catch { return null; } })();
export let lang: Lang = stored === "bn" || stored === "en" ? stored : navigator.language.startsWith("bn") ? "bn" : "en";
export let t: Text = lang === "bn" ? bn : en;
export const setLang = (next: Lang): void => {
  lang = next;
  t = next === "bn" ? bn : en;
  document.documentElement.lang = next;
  try { localStorage.setItem("lang", next); } catch { /* private window */ }
};

export const pieceName = (p: PieceSymbol): string => PIECES[lang][p];
export const num = (n: number | string): string =>
  lang === "bn" ? String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]) : String(n);

export const reasonText = (r: Reason): string => {
  const P = pieceName, B = lang === "bn";
  switch (r.key) {
    case "mate": return B ? "এক চালেই কিস্তিমাত।" : "Checkmate.";
    case "mateIn": return B ? `${num(r.n)} চালে কিস্তিমাত নিশ্চিত।` : `Forces checkmate in ${r.n}.`;
    case "promote": return B ? `সৈন্যটি ${P(r.piece)} হয়ে যায়।` : `The pawn becomes a ${P(r.piece)}.`;
    case "winsFree": return B ? `${r.square} ঘরের অরক্ষিত ${P(r.piece)}টি বিনা মূল্যে পাওয়া যায়।` : `Takes the ${P(r.piece)} on ${r.square}, and nothing can take back.`;
    case "winsBigger": return B ? `${P(r.by)} দিয়ে আরও দামি ${P(r.piece)} খাওয়া যায়।` : `Takes a ${P(r.piece)} with a less valuable ${P(r.by)}.`;
    case "trade": return B ? `${r.square} ঘরে ${P(r.by)}${r.by === "p" ? "ের" : "র"} বদলে ${P(r.piece)} পাওয়া যায়।` : r.by === r.piece ? `Trades ${P(r.piece)}s on ${r.square}.` : `Trades your ${P(r.by)} for the ${P(r.piece)} on ${r.square}.`;
    case "recapture": return B ? `${r.square} ঘরে পাল্টা ${P(r.piece)}টি খায়।` : `Takes back on ${r.square}.`;
    case "takes": return B ? `${r.square} ঘরের ${P(r.piece)}টি খায়, পাল্টা খেলেও অবস্থান ভালো থাকে।` : `Takes the ${P(r.piece)} on ${r.square}. It holds up even if they take back.`;
    case "fork": return B ? `একসাথে ${P(r.a)} ও ${P(r.b)}কে আক্রমণ করে।` : `Attacks the ${P(r.a)} and the ${P(r.b)} at the same time.`;
    case "castle": return B ? "রাজাকে নিরাপদ করে এবং নৌকাকে খেলায় আনে।" : "Tucks the king away safely and brings the rook into the game.";
    case "escapeCheck": return B ? "কিস্তি থেকে বের হওয়ার সেরা উপায়।" : "The best way out of check.";
    case "saves": return B ? `বিপদে থাকা ${P(r.piece)}টিকে সরিয়ে নেয়।` : `Gets your ${P(r.piece)} out of danger.`;
    case "defends": return B ? `${r.square} ঘরের ${P(r.piece)}টিকে রক্ষা করে।` : `Protects your ${P(r.piece)} on ${r.square}.`;
    case "check": return B ? "রাজাকে কিস্তি দেয়।" : "Gives check and forces a reply.";
    case "threatens": return B ? `${r.square} ঘরের ${P(r.piece)}টিকে আক্রমণ করে।` : `Attacks the ${P(r.piece)} on ${r.square}.`;
    case "centre": return B ? "বোর্ডের মাঝখান দখলে নেয়।" : "Claims space in the centre.";
    case "develops": return B ? `${P(r.piece)}টিকে খেলায় আনে।` : `Brings the ${P(r.piece)} into the game.`;
    case "passed": return B ? "এই সৈন্যের সামনে কোনো বাধা নেই, এগিয়ে গেলে মন্ত্রী হবে।" : "Pushes a pawn that no enemy pawn can stop.";
    case "openFile": return B ? "নৌকাকে খোলা সারিতে আনে।" : "Puts the rook on a file with none of your pawns in its way.";
    case "quiet": return B ? "ইঞ্জিনের প্রথম পছন্দ। এখানে তাৎক্ষণিক কোনো আক্রমণ নেই, অবস্থান ভালো হয়।" : "The engine's first choice. It improves your position rather than winning something now.";
  }
};

export const verdictText = (side: "w" | "b" | null, v: Verdict): string => {
  if (side === null || v === "equal") return t.equal;
  const s = t.side[side];
  if (lang === "bn") return { slight: `${s} সামান্য এগিয়ে`, clear: `${s} এগিয়ে`, winning: `${s} জিতছে`, mate: `${s} কিস্তিমাত করবে` }[v];
  return { slight: `${s} is slightly better`, clear: `${s} is better`, winning: `${s} is winning`, mate: `${s} has a forced mate` }[v];
};
