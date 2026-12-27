#!/usr/bin/env node
// Preset picker: generates a self-contained HTML chooser from the live catalog,
// runtime and gate. `--serve` keeps it hot: the page reloads when any source
// file changes and writes the user's choice to preset-selection.json.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const json = rel => JSON.parse(read(rel));

const WATCH_FILES = [
  "runtime/presets.json",
  "runtime/ascii-art.js",
  "runtime/ocean.js",
  "runtime/armillary.js",
  "runtime/reel.js",
  "runtime/headphone.js",
  "runtime/brand-backgrounds.js",
  "runtime/draw.js",
  "runtime/icons.js",
  "runtime/typography.js",
  "runtime/serif.js",
  "runtime/components.js",
  "runtime/grammar.js",
  "runtime/tokens.json",
  "brand/theoryu.tokens.json",
  "brand/theoryu.css",
  "component-registry.json",
  "animation-registry.json",
  "package.json",
  "preview/template.html",
  "scripts/preset-picker.template.html"
];
const RUNTIME_FILES = [
  "runtime/draw.js",
  "runtime/icons.js",
  "runtime/ocean.js",
  "runtime/armillary.js",
  "runtime/reel.js",
  "runtime/headphone.js",
  "runtime/ascii-art.js",
  "runtime/brand-backgrounds.js"
];

function currentRevision() {
  const h = crypto.createHash("sha256");
  for (const rel of WATCH_FILES) h.update(rel + "\0" + fs.readFileSync(path.join(root, rel)));
  return h.digest("hex").slice(0, 12);
}

function loadCatalog() {
  const catalog = json("runtime/presets.json");
  if (!catalog || !Array.isArray(catalog.backgrounds) || !catalog.backgrounds.length) throw new Error("runtime/presets.json must declare a non-empty backgrounds array");
  const ids = catalog.backgrounds.map(p => p.id);
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate preset id in runtime/presets.json");
  const source = read("runtime/brand-backgrounds.js");
  const match = source.match(/const BRAND_BACKGROUND_STATES\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) throw new Error("BRAND_BACKGROUND_STATES missing in runtime/brand-backgrounds.js");
  const states = JSON.parse(match[1]);
  if (JSON.stringify(states) !== JSON.stringify(ids)) throw new Error("Catalog mismatch: runtime/presets.json ids " + JSON.stringify(ids) + " != BRAND_BACKGROUND_STATES " + JSON.stringify(states));
  if (!ids.includes(catalog.default)) throw new Error("Catalog default is not a registered preset: " + catalog.default);
  for (const p of catalog.backgrounds) {
    for (const key of ["id", "family", "name", "zh", "short", "weight", "tagline", "bestFor", "avoid", "engine", "density"]) {
      if (p[key] === undefined || p[key] === null || p[key] === "") throw new Error("Preset " + p.id + " missing field: " + key);
    }
    if (String(p.short).length > 24) throw new Error("Preset " + p.id + " short text must stay one line (<=24 chars): " + p.short);
    if (!["default", "alternate"].includes(p.weight)) throw new Error("Preset " + p.id + " weight must be default or alternate");
    if (!Array.isArray(p.bestFor) || !p.bestFor.length || !Array.isArray(p.avoid) || !p.avoid.length) throw new Error("Preset " + p.id + " must list bestFor and avoid");
    if (!fs.existsSync(path.join(root, p.engine))) throw new Error("Preset " + p.id + " engine not found: " + p.engine);
    if (p.family === "ascii") {
      if (!/^\d+×\d+$/.test(p.density) || typeof p.cycle !== "number" || typeof p.phases !== "number" || !p.scene) throw new Error("ASCII preset " + p.id + " needs density (W×H), cycle, phases and scene");
    } else if (p.family !== "ocean") throw new Error("Unknown preset family: " + p.family);
  }
  return catalog;
}

let cachedGate = null;
function asciiGate() {
  if (cachedGate) return cachedGate;
  const report = require("./ascii-density-gate.cjs").auditRuntime();
  const frames = report.frames || [];
  const avg = key => frames.reduce((sum, f) => sum + f.metrics[key], 0) / Math.max(1, frames.length);
  cachedGate = {
    status: report.status,
    issues: report.issues.length,
    coverage: Number(avg("coverage").toFixed(4)),
    focalCoverage: Number(avg("focalCoverage").toFixed(4)),
    uniqueGlyphs: Math.max.apply(null, frames.map(f => f.metrics.uniqueGlyphs))
  };
  return cachedGate;
}

function buildData() {
  const catalog = loadCatalog();
  const presets = catalog.backgrounds.map(p => {
    const entry = Object.assign({}, p);
    if (p.family === "ascii") entry.gate = asciiGate();
    return entry;
  });
  return { default: catalog.default, presets };
}

const brandCssCache = new Map();
function brandCss({ serve = false } = {}) {
  const key = serve ? "serve" : "static";
  if (brandCssCache.has(key)) return brandCssCache.get(key);
  // Inline the single brand stylesheet so the picker consumes the real design tokens
  // instead of a parallel palette. Theoryu Editorial woff2 faces are a subset (Latin +
  // the site's CJK glyphs), so they are embedded as data URIs; the missing CJK glyphs
  // must fall back to the vendored full Noto Serif CJK SC OTF, never to a system font.
  // Static snapshots resolve the OTF relative to preview/; the live server serves it
  // from /brand/fallback-fonts/. Both keep CJK on one face.
  let css = read("brand/theoryu.css");
  if (serve) css = css.split('url("../brand/fonts/').join('url("/brand/fonts/');
  brandCssCache.set(key, css);
  return css;
}

function buildHtml({ revision = currentRevision(), serve = false } = {}) {
  const pkg = json("package.json");
  const tokens = json("runtime/tokens.json");
  const data = buildData();
  const prelude = "const TOKENS=" + JSON.stringify(tokens).replace(/</g, "\\u003c") + ";\nconst W=960,H=720,D=30,T=[0,4,8,12,16,20,24,28,30];let c=null;\nconst {ink,paper,blue,aqua,dim,white}=TOKENS.colors;\n";
  const runtime = RUNTIME_FILES.map(rel => read(rel)).join("\n");
  if (/<\/script/i.test(runtime)) throw new Error("Runtime contains a script-closing sequence");
  const live = serve ? "true" : "false";
  const shell = fs.readFileSync(path.join(__dirname, "preset-picker.template.html"), "utf8");
  return shell
    .replace("@@BRAND_CSS@@", () => brandCss({ serve }))
    .replace("@@VERSION@@", () => pkg.version)
    .replace("@@REVISION@@", () => revision)
    .replace("@@SERVE@@", () => live)
    .replace("@@DATA@@", () => JSON.stringify(data).replace(/</g, "\\u003c"))
    .replace("@@RUNTIME@@", () => prelude + runtime);
}

function writeStatic() {
  const out = path.join(root, "preview/preset-picker.html");
  const html = buildHtml({ serve: false });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  const data = buildData();
  console.log("wrote " + out + " (" + data.presets.length + " presets, revision " + currentRevision() + ")");
  return out;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node scripts/preset-picker.cjs\n  Writes the static selection page (preview/preset-picker.html).\n  For the repository + hot server use: node scripts/shelf.cjs --build | --serve");
  } else {
    writeStatic();
  }
}

module.exports = { loadCatalog, buildData, buildHtml, writeStatic, currentRevision, brandCss, WATCH_FILES };
