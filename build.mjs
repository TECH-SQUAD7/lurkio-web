// Builds the Chrome extension into dist/ (load it with chrome://extensions → Load unpacked → dist).
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync, copyFileSync } from "node:fs";

if (!existsSync("src/config.js")) {
  copyFileSync("src/config.example.js", "src/config.js");
  console.warn("Created src/config.js from the example. Fill in your Firebase config and App Check debug token, then build again.");
}
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("static", "dist", { recursive: true });
await build({ entryPoints: ["src/panel.js"], bundle: true, format: "esm", target: "chrome139", outfile: "dist/panel.js", minify: true, sourcemap: false, legalComments: "eof" });
console.log("Built dist/. Load it in chrome://extensions with Developer mode on.");
