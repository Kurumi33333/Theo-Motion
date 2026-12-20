// Reference work contract gate: the flagship example is the production baseline for visual language,
// engineering shape and QA. `examples/hd2d-texture-pipeline/reference-work.json` records the approved
// values; this test fails when the example source, assets, vendor bundle, timeline, layout, reveal
// stages or the starter template drift from that baseline. Runs in `npm test`.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const project = path.join(root, "examples/hd2d-texture-pipeline");
const ref = JSON.parse(fs.readFileSync(path.join(project, "reference-work.json"), "utf8"));
const job = JSON.parse(fs.readFileSync(path.join(project, "job.json"), "utf8"));
const source = fs.readFileSync(path.join(project, "content.js"), "utf8");
const sha = rel => crypto.createHash("sha256").update(fs.readFileSync(path.join(project, rel))).digest("hex");

// 1. Job contract: timeline, chapters, background, style, vendor.
assert.equal(job.duration, ref.duration, "reference duration drifted");
assert.equal(job.style, ref.style, "reference style profile drifted");
assert.equal(job.background, ref.background, "reference background preset drifted");
assert.equal(job.three, true, "reference work must declare three:true");
assert.deepEqual(job.vendor, Object.keys(ref.vendor).filter(k => k.endsWith(".js")), "reference vendor list drifted");
assert.equal(job.chapters.length, ref.chapters.length, "reference chapter count drifted");
for (let i = 0; i < ref.chapters.length; i++) {
  const got = job.chapters[i], want = ref.chapters[i];
  assert.equal(got.start, want.start, "chapter " + (i + 1) + " start drifted");
  assert.equal(got.en, want.en, "chapter " + (i + 1) + " EN title drifted");
  assert.equal(got.zh, want.zh, "chapter " + (i + 1) + " ZH title drifted");
  assert.equal(got.icon, want.icon, "chapter " + (i + 1) + " icon drifted");
  assert.equal(got.background, ref.background, "chapter " + (i + 1) + " must keep the single background");
}
assert.equal(job.chapters[job.chapters.length - 1].start, ref.reveal.uiStart, "reveal chapter must start at reveal.uiStart");

// 2. Starter template keeps the reference arc (duration + chapter cadence).
const tplJob = JSON.parse(fs.readFileSync(path.join(root, "templates/job.json"), "utf8"));
assert.equal(tplJob.duration, ref.duration, "templates/job.json duration must equal the reference work");
assert.deepEqual(tplJob.chapters.map(c => c.start), ref.chapters.map(c => c.start), "templates/job.json chapter starts must equal the reference arc");
assert.equal(tplJob.background, ref.background, "templates/job.json must use the reference background");
assert.equal(tplJob.style, ref.style, "templates/job.json must use the reference style profile");

// 3. Source anchors: timeline wrapper, layout, reveal stages/labels/wipes/pips, material pipeline rules.
for (const anchor of ref.contentAnchors) {
  assert(source.includes(anchor), "reference content.js lost anchor: " + anchor.slice(0, 80));
}
assert(source.includes(ref.timeline.wrapperAnchor), "timeline wrapper anchor missing");
assert(source.includes("const STAGE_COUNT = 6;"), "reveal stage count drifted");
assert(source.includes("let layers = null"), "reveal layer baking missing");
assert(source.includes("function bakeRevealLayers()"), "reveal baking function missing");
assert(source.includes("function reveal(t)"), "reveal timeline function missing");
assert(source.includes(ref.reveal.closingLockup), "closing lockup drifted");
for (const stage of ref.reveal.stages) {
  assert(source.includes("'" + stage.num + "', '" + stage.zh + "', '" + stage.en + "'"), "reveal stage label drifted: " + stage.num);
}
const fontSizeHits = [...source.matchAll(/en\(L\[2\], cx2 \+ cnW \+ gap3, base - 4, (\d+),/g)];
assert.equal(fontSizeHits.length, 1, "reveal stage EN label must stay on one 19px call");
assert.equal(Number(fontSizeHits[0][1]), ref.reveal.stageChip.enPx, "reveal stage EN label dropped below min font px");
assert(source.includes("alpha(0.42, () => {\n            clipRounded(x0, y0 + 12, vw, vh, vr"), "stage viewport frame drifted");
const chipSizes = [...source.matchAll(/serifMetrics\(L\[(\d)\], (\d+), 700\)\.width/g)].map(m => Number(m[2]));
assert.deepEqual(chipSizes, [ref.reveal.stageChip.numPx, ref.reveal.stageChip.zhPx, ref.reveal.stageChip.enPx], "stage chip type sizes drifted");
assert(source.includes("for (let i = 0; i < 6; i++) {\n                  const col = i < curStage ? aqua"), "six-stage progress pips drifted");
assert(source.includes("const pipW = 15, pipGap = 6"), "pip geometry drifted");
assert(source.includes("rect(bx - 0.75, y0, 1.5, vh, 'rgba(255,250,236,0.82)');"), "scanline hairline drifted (must stay a thin line, not a beam)");

// 4. Materials: original assets stay byte-identical; no synthesized textures or raw canvas drawing.
for (const [key, meta] of Object.entries(ref.assets)) {
  assert.equal(job.assets[key], meta.path, "asset path drifted: " + key);
  const file = path.join(project, meta.path);
  assert(fs.existsSync(file), "reference asset missing: " + meta.path);
  assert.equal(fs.statSync(file).size, meta.bytes, "reference asset size drifted: " + key);
  assert.equal(sha(meta.path), meta.sha256, "reference asset bytes changed: " + key + " — never swap or re-encode the source textures");
}
assert.deepEqual(Object.keys(job.assets).sort(), Object.keys(ref.assets).sort(), "job.json assets list drifted");
assert(!/gen_textures|candidate.*generated/i.test(source), "reference content must not synthesize replacement textures");
assert(!/(ctx|tc|scratchCtx|compCtx|layerCtx)\.(fillText|strokeText)\s*\(/.test(source), "reference typography must go through runtime text primitives, not raw canvas text");
assert(/\btext\(/.test(source) && /\bserifDraw\(|serifMetrics\(/.test(source), "reference must keep runtime typography primitives for overlay labels");
assert(source.includes("return { init, render, reveal };"), "reference 3D plate must expose HD2D_SCENE { init, render, reveal }");

// 5. Vendor bundle: three.js r147 UMD + GLTFLoader, MIT license, byte-locked.
for (const [rel, meta] of Object.entries(ref.vendor)) {
  if (typeof meta !== "object") continue;
  const file = path.join(project, rel);
  assert(fs.existsSync(file), "vendor file missing: " + rel);
  assert.equal(fs.statSync(file).size, meta.bytes, "vendor file size drifted: " + rel);
  assert.equal(sha(rel), meta.sha256, "vendor file bytes drifted: " + rel);
}
assert(fs.existsSync(path.join(project, ref.vendor.license)), "vendor license file missing");
assert(fs.readFileSync(path.join(project, ref.vendor.license), "utf8").includes("MIT License"), "vendor license must be MIT");
assert(fs.readFileSync(path.join(project, "vendor/three.min.js"), "utf8").includes("Three.js Authors"), "vendored three.js header missing");
assert(fs.readFileSync(path.join(project, "vendor/GLTFLoader.js"), "utf8").includes("THREE.GLTFLoader = GLTFLoader"), "vendored GLTFLoader must register THREE.GLTFLoader");

// 6. Engine wiring: build.py inlines vendor after ASSETS, render/check scripts exist.
const buildPy = fs.readFileSync(path.join(root, "scripts/build.py"), "utf8");
assert(buildPy.includes("job.get('vendor'") && buildPy.includes("parts.extend(vendor)"), "build.py must inline job.vendor");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
assert(pkg.scripts.test.includes("test_example_reference.cjs"), "npm test must run test_example_reference.cjs");
assert(fs.existsSync(path.join(root, "docs/reference-work.md")), "docs/reference-work.md missing");

console.log("PASS reference work: " + ref.slug + " (" + ref.duration + "s, " + ref.chapters.length + " chapters, " + ref.reveal.stages.length + " reveal stages, " + Object.keys(ref.assets).length + " locked assets, " + Object.keys(ref.vendor).filter(k => typeof ref.vendor[k] === "object").length + " vendor files)");
