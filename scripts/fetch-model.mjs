// Puts the board-reading model in public/models so the site serves its own copy. Runs before every build.
// If the download fails the build still succeeds, and the app loads the model from Hugging Face in the browser.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MODEL = {
  repo: "PBatch23888/chesscam-mobilenetv4",
  commit: "e9527605d29524e0189413d609fb4646e123c9f6",
  file: "chesscam-mobilenetv4-320-v5-cal-fp16.tflite",
  sha256: "3cff3a3fb69d2143551b17987d9cfbed1716346e3dc3cbd4973644010e9adf3d"
};
const dir = path.resolve(import.meta.dirname, "../public/models");
const target = path.join(dir, MODEL.file);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

if (fs.existsSync(target) && hash(fs.readFileSync(target)) === MODEL.sha256) {
  console.log("Board model already in public/models");
  process.exit(0);
}
const get = async (name) => {
  const res = await fetch(`https://huggingface.co/${MODEL.repo}/resolve/${MODEL.commit}/${name}`);
  if (!res.ok) throw new Error(`${name}: ${res.status} ${res.statusText}`);
  return Buffer.from(await res.arrayBuffer());
};
try {
  console.log("Downloading the board model (about 22 MB)");
  const bytes = await get(MODEL.file);
  if (hash(bytes) !== MODEL.sha256) throw new Error("the file does not match its expected SHA-256");
  fs.mkdirSync(dir, { recursive: true });
  for (const name of ["LICENSE", "NOTICE"]) fs.writeFileSync(path.join(dir, name), await get(name));
  fs.writeFileSync(target, bytes);
  console.log("Board model saved");
} catch (error) {
  console.warn(`Could not bundle the board model (${error.message}). The app will load it from Hugging Face instead.`);
}
