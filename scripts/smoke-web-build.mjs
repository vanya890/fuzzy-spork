import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const outputDirectory = path.resolve("dist");
const htmlPath = path.join(outputDirectory, "index.html");
const html = await readFile(htmlPath, "utf8");

assert.match(html, /<title>Fuzzy Spork: Starfall<\/title>/, "built page title is missing");

const assetPaths = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
  .map((match) => match[1]);

assert.ok(assetPaths.some((asset) => asset.endsWith(".js")), "JavaScript bundle is missing");
assert.ok(assetPaths.some((asset) => asset.endsWith(".css")), "CSS bundle is missing");

for (const assetPath of assetPaths) {
  const relativePath = assetPath.slice(assetPath.indexOf("assets/"));
  const absolutePath = path.join(outputDirectory, relativePath);
  const assetStats = await stat(absolutePath);
  assert.ok(assetStats.isFile() && assetStats.size > 0, "missing or empty asset: " + assetPath);
}

const assetsDirectory = path.join(outputDirectory, "assets");
const bundles = await readdir(assetsDirectory);
const javascriptBundle = bundles.find((file) => file.endsWith(".js"));
assert.ok(javascriptBundle, "JavaScript bundle was not emitted");

const bundle = await readFile(path.join(assetsDirectory, javascriptBundle), "utf8");
assert.match(bundle, /STARFALL/, "game entry point was not included in the bundle");
assert.match(bundle, /SECTOR LOST/, "game-over state was not included in the bundle");

console.log("Web build smoke test passed: " + assetPaths.length + " assets referenced.");
