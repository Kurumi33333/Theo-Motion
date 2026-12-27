// Motion curve gate: the spring token, the single shared evaluator, the shelf curve card, the
// preview playback and the runtime feedback helper must agree, and the curve must stay a real,
// convergent, reversible step response. Pure node maths (no browser, no screenshots).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const json = rel => JSON.parse(read(rel));
const esc = value => String(value).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[ch]));

const pkg = json("package.json");
const manifest = json("brand/theoryu.tokens.json");
const tokens = json("runtime/tokens.json");
const tokensJs = JSON.parse(read("runtime/tokens.js").replace(/^window\.TOKENS=/, "").trim().replace(/;$/, ""));
const shelf = require("./shelf.cjs");
const model = shelf.buildModel();
const dom = shelf.buildShelfHtml({ serve: false }).split("<script>")[0];
const template = read("preview/template.html");
const componentsSrc = read("runtime/components.js");
const shelfSrc = read("scripts/shelf.cjs");
const spring = manifest.motion.spring;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// ---- C1: one formula, in runtime/draw.js only. ----
const runtimeFiles = fs.readdirSync(path.join(root, "runtime")).filter(file => file.endsWith(".js") && file !== "tokens.js");
const owners = runtimeFiles.filter(file => /^function\s+springResponse\b/m.test(read("runtime/" + file)));
assert.deepEqual(owners, ["draw.js"], "springResponse must be defined once in runtime/draw.js");
assert(!/function\s+springResponse\b/.test(shelfSrc), "shelf.cjs must not keep a second springResponse copy");
assert(!/function\s+springResponse\b/.test(template), "preview/template.html must not shadow the runtime springResponse");
assert(/vm\.runInNewContext\(read\("runtime\/draw\.js"\)/.test(shelfSrc), "shelf.cjs must load the shared spring evaluator from runtime/draw.js");
const ctx = {
  TOKENS: tokens,
  JOB: { title: "motionkit", chapters: [] }
};
const runtime = vm.runInNewContext(read("runtime/draw.js") + "\n" + read("runtime/components.js") + "\n({ springResponse, limitedSpring })", ctx);
const f = runtime.springResponse;
assert.equal(typeof f, "function", "runtime/draw.js must export springResponse");

// ---- C2: token sync across manifest, runtime tokens, shelf model and rendered card. ----
for (const key of ["stiffness", "damping", "mass"]) {
  assert(Number.isFinite(spring[key]) && spring[key] > 0, "spring." + key + " must be a positive finite number");
}
assert.deepEqual(tokens.motion.spring, spring, "runtime/tokens.json must carry the manifest spring curve");
assert.deepEqual(tokensJs.motion.spring, spring, "runtime/tokens.js must carry the manifest spring curve");
assert.deepEqual(Object.keys(manifest.motion).sort(), ["cssDurations", "gsapEase", "promptSpring", "rhythm", "spring"], "manifest.motion keys changed: register new curves in the motion curve gate");
for (const retired of ["settleEase", "waterEase", "exitEase"]) {
  assert(!(retired in manifest.motion) && !(retired in tokens.motion), "retired curve must stay gone: " + retired);
}
const curve = model.easings.find(e => e.key === "spring");
assert(curve && curve.kind === "spring", "shelf must build the spring curve card");
assert.deepEqual(curve.args, [spring.stiffness, spring.damping, spring.mass], "shelf spring args must equal the token");
assert.equal(model.easings.length, 1, "spring is the only curve card");
assert(dom.includes('data-spring="' + curve.args.join(",") + '"'), "rendered curve card must carry the token args");
assert(dom.includes(esc(curve.spec)), "rendered curve card must show the token spec");

// ---- C3: curve maths: starts at 0, rises monotonically, no rebound, converges, settles on time. ----
const w0 = Math.sqrt(spring.stiffness / spring.mass);
const zeta = spring.damping / (2 * Math.sqrt(spring.stiffness * spring.mass));
assert(zeta > 0, "damping ratio must be positive");
assert(near(f(0, spring.stiffness, spring.damping, spring.mass), 0, 1e-9), "spring curve must start at 0");
const samples = Array.from({ length: 2001 }, (_, i) => f(i / 1000, spring.stiffness, spring.damping, spring.mass));
const peak = Math.max(...samples);
assert(peak <= 1 + (zeta >= 1 ? 1e-9 : 0.1), "spring overshoot must stay bounded (peak " + peak + ")");
if (zeta >= 1) {
  for (let i = 1; i < samples.length; i++) assert(samples[i] >= samples[i - 1] - 1e-9, "overdamped spring must rise monotonically without rebound");
}
assert(Math.abs(samples[samples.length - 1] - 1) < 1e-3, "spring curve must converge to 1");
let settle = 0;
for (let ms = 10; ms <= 2000; ms += 10) {
  if (Math.abs(1 - f(ms / 1000, spring.stiffness, spring.damping, spring.mass)) < 0.01) { settle = ms; break; }
}
assert(settle > 0 && settle <= 500, "spring curve must settle within 0.5s (got " + settle + "ms)");
assert.equal(curve.durationMs, settle, "shelf durationMs must equal the recomputed 1% settle time");
// Preview playback timing must cover the real settle time.
const domain = Number((/SPRING_DOMAIN=([0-9.]+)/.exec(template) || [])[1]);
const slowMs = Number((/SLOW_MS=(\d+)/.exec(template) || [])[1]);
const holdMs = Number((/HOLD_MS=(\d+)/.exec(template) || [])[1]);
assert(domain >= settle / 1000 && domain <= 1, "preview SPRING_DOMAIN (" + domain + "s) must cover the settle time (" + settle + "ms) and stay <= 1s");
assert(slowMs >= settle && slowMs <= 3000, "preview SLOW_MS must be slower than the curve settle time");
assert(holdMs > 0, "preview HOLD_MS must be positive");
// Reverse is the exact complement of the forward curve.
assert(template.includes("card.reversed?1-v:v"), "reverse toggle must evaluate 1 - f(t)");
assert(template.includes("rev?1-raw:raw"), "spring graph must mirror the curve when reversed");
assert(template.includes("rev?1-xx:xx"), "spring end points must mirror the curve when reversed");

// ---- C4: runtime feedback helper follows the token curve; no raw spring formulas elsewhere. ----
assert(/function limitedSpring\(t\)\{[^}]*TOKENS\.motion\.spring[^}]*springResponse\(/.test(componentsSrc), "limitedSpring must read tokens.motion.spring through the shared springResponse");
for (const t of [0, 0.03, 0.08, 0.14, 0.2, 0.3, 0.5]) {
  assert(near(runtime.limitedSpring(t), f(t, spring.stiffness, spring.damping, spring.mass), 1e-12), "limitedSpring must follow tokens.motion.spring at t=" + t);
}
assert(near(runtime.limitedSpring(-1), 0, 1e-9), "limitedSpring must clamp negative time to the zero pose");
for (const file of runtimeFiles) {
  if (["draw.js", "ascii-art.js"].includes(file)) continue; // draw.js owns the helper; ascii-art has its own spring gate
  assert(!/Math\.exp\([^)]*\)\s*\*\s*\(Math\.cos/.test(read("runtime/" + file)), "raw damped-cosine spring formula duplicated in runtime/" + file);
}

// ---- C4b: component-owned spring (promptInput) is a registered token, not literals in runtime. ----
const promptSpring = manifest.motion.promptSpring;
for (const key of ["stiffness", "damping", "mass"]) {
  assert(Number.isFinite(promptSpring[key]) && promptSpring[key] > 0, "promptSpring." + key + " must be a positive finite number");
}
assert.deepEqual(tokens.motion.promptSpring, promptSpring, "runtime/tokens.json must carry the manifest promptSpring curve");
assert.deepEqual(tokensJs.motion.promptSpring, promptSpring, "runtime/tokens.js must carry the manifest promptSpring curve");
const pZeta = promptSpring.damping / (2 * Math.sqrt(promptSpring.stiffness * promptSpring.mass));
assert(pZeta > 0.45 && pZeta <= 0.8, "promptSpring damping ratio must stay in the underdamped band 0.45-0.80 (zeta " + pZeta + ")");
assert(near(f(0, promptSpring.stiffness, promptSpring.damping, promptSpring.mass), 0, 1e-9), "promptSpring must start at 0");
assert(Math.abs(f(3, promptSpring.stiffness, promptSpring.damping, promptSpring.mass) - 1) < 1e-3, "promptSpring must converge to 1");
assert(componentsSrc.includes("const spToken=TOKENS.motion.promptSpring;"), "promptInput must read tokens.motion.promptSpring");
assert(/springResponse\(Math\.max\(0,dt\),spToken\.stiffness,spToken\.damping,spToken\.mass\)/.test(componentsSrc), "promptInput must evaluate the shared spring with token args");
assert(!/springResponse\([^)]*\b(?:320|18\.5|0\.65)\b/.test(componentsSrc), "promptInput must not hardcode spring literals");

// ---- C5: timing tokens stay valid and are rendered. ----
const gsapEase = manifest.motion.gsapEase;
assert(typeof gsapEase === "string" && /^(none|linear|(power[1-4]|expo|circ|sine|quad|cubic|quart|quint|back|elastic)\.(in|out|inOut))$/.test(gsapEase), "gsapEase must be a known GSAP ease string: " + gsapEase);
assert.equal(tokens.motion.gsapEase, gsapEase, "runtime gsapEase must match the manifest");
const rhythm = manifest.motion.rhythm;
assert.equal(Object.keys(rhythm).length, 9, "nine rhythm steps expected");
for (const [key, value] of Object.entries(rhythm)) {
  assert(Number.isFinite(value) && value > 0 && value <= 2, "rhythm value out of range: " + key + "=" + value);
}
assert.equal(model.rhythm.length, Object.keys(rhythm).length, "shelf must collect every rhythm step");
for (const [key, value] of Object.entries(manifest.motion.cssDurations || {})) {
  assert(/^[0-9.]+m?s$/.test(value), "CSS duration must use ms/s: " + key + "=" + value);
  const msValue = value.endsWith("ms") ? parseFloat(value) : parseFloat(value) * 1000;
  assert(msValue > 0 && msValue <= 2000, "CSS duration out of range: " + key + "=" + value);
}
for (const key of ["typeFPS", "waveLead", "waveDuration"]) {
  assert(Number.isFinite(tokens.motion[key]) && tokens.motion[key] > 0, "motion timing must be positive: " + key);
}
assert(tokens.motion.typeFPS % 1 === 0, "typeFPS must be an integer");
assert(tokens.motion.waveLead < tokens.motion.waveDuration, "waveLead must stay shorter than waveDuration");
assert(dom.includes(esc(gsapEase)), "rendered page must show the GSAP ease");
for (const item of model.rhythm) assert(dom.includes('data-rhythm="' + item.key + '"'), "rhythm step missing from the page: " + item.key);
assert.equal(tokens.version, pkg.version, "runtime tokens version must follow package.json");
// The render gate samples the same contract helper against the built HTML.
const contract = require("./anim_contract.cjs");
assert(contract.sampleTimes.length >= 8, "anim_contract must expose a curve sample grid");
assert(contract.sampleTimes.includes(-0.1) && contract.sampleTimes.includes(0.6), "anim_contract samples must include clamping and settle range");
contract.sampleTimes.forEach((t, i) => {
  assert(near(contract.spring[i], f(t, spring.stiffness, spring.damping, spring.mass), 1e-12), "anim_contract spring sample drifted at t=" + t);
  assert(near(contract.limited[i], runtime.limitedSpring(t), 1e-12), "anim_contract limitedSpring sample drifted at t=" + t);
});
const renderPy = read("scripts/render.py");
assert(renderPy.includes("brand/theoryu.tokens.json") && renderPy.includes("scripts/anim_contract.cjs"), "render.py must verify the artifact against manifest and contract");
assert(!/typo\s*=\s*page\.evaluate/.test(renderPy), "render.py must not trust the artifact's own gate limits");
assert(renderPy.includes("for name in ('spring','limited')") && renderPy.includes("math.isclose"), "render.py must compare artifact spring samples with the runtime contract");
console.log("PASS motion curves: single spring evaluator, token sync, monotonic settle (" + settle + "ms, zeta " + zeta.toFixed(3) + "), exact 1-f reverse, runtime/timing hygiene");
