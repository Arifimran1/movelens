import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";

const RUNTIME = "node_modules/@litertjs/core/wasm";
const version: string = JSON.parse(readFileSync("node_modules/@litertjs/core/package.json", "utf8")).version;
const hasModel = existsSync("public/models/chesscam-mobilenetv4-320-v5-cal-fp16.tflite");
// Lets the board reader use several threads. The same headers are in vercel.json for the live site.
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

// The board reader's runtime is loaded from a folder while the app runs, so it is served as it is
const runtime = (): Plugin => ({
  name: "litert-runtime",
  configureServer(server) {
    server.middlewares.use(`/litert/${version}/`, (req, res, next) => {
      const file = join(RUNTIME, (req.url ?? "").split("?")[0]);
      if (!existsSync(file)) return next();
      res.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : "text/javascript");
      res.end(readFileSync(file));
    });
  },
  generateBundle() {
    for (const name of readdirSync(RUNTIME)) {
      this.emitFile({ type: "asset", fileName: `litert/${version}/${name}`, source: readFileSync(join(RUNTIME, name)) });
    }
  }
});

export default defineConfig({
  plugins: [runtime()],
  define: { __LOCAL_MODEL__: hasModel, __LITERT_VERSION__: JSON.stringify(version) },
  build: { rollupOptions: { input: ["index.html", "bench.html"] } },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@chesscam/recorder", "stockfish"] },
  server: { headers },
  preview: { headers }
});
