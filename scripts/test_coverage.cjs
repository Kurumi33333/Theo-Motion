// Coverage gate: nothing that exists in the repository may silently miss the shelf.
// 1) every runtime function is registered (component, primitive, icon or animation API) or listed as internal with a reason;
// 2) every runtime module is bundled by the shelf or the video build;
// 3) every brand manifest section, token group, asset and doc is represented in the model and rendered on the page.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const shelf = require("./shelf.cjs");
const esc = value => String(value).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[ch]));
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const json = rel => JSON.parse(read(rel));

const registry = json("component-registry.json");
const animationRegistry = json("animation-registry.json");
const manifest = json("brand/theoryu.tokens.json");
const tokens = json("runtime/tokens.json");
const model = shelf.buildModel();
const fresh = shelf.buildShelfHtml({ serve: false });
const dom = fresh.split("<script>")[0];
const visibleText = dom.slice(dom.indexOf("<body")).replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();

// 1. Runtime functions: registered API or explicit internal helper with a reason.
// The allowlist lives once in runtime_inventory.cjs (shared with render.py via anim_contract.cjs).
const { INTERNAL, runtimeFiles: listRuntimeFiles, functionNames } = require("./runtime_inventory.cjs");
const registered = new Set([
  ...Object.values(registry.components).flat(),
  ...registry.primitive,
  ...registry.semantic_icons.map(item => item.name),
  ...animationRegistry.animations.map(item => item.api)
]);
const runtimeFiles = listRuntimeFiles();
const seenInternal = new Set();
for (const file of runtimeFiles) {
  const source = read("runtime/" + file);
  const names = functionNames(source);
  for (const name of names) {
    if (registered.has(name)) continue;
    const allow = INTERNAL[file] || {};
    assert(Object.hasOwn(allow, name), "runtime function not collected anywhere: " + file + " :: " + name + " (register it, render it, or add it to the coverage allowlist with a reason)");
    assert(typeof allow[name] === "string" && allow[name].length > 10, "internal helper needs a reason: " + file + " :: " + name);
    seenInternal.add(file + "::" + name);
  }
}
for (const [file, allow] of Object.entries(INTERNAL)) {
  const source = read("runtime/" + file);
  for (const name of Object.keys(allow)) assert(new RegExp("^function\\s+" + name + "\\b", "m").test(source), "stale coverage allowlist entry: " + file + " :: " + name);
  assert(seenInternal.has(file + "::" + Object.keys(allow)[0]), "internal helper no longer detected: " + file);
}

// 2. Every runtime module is shipped by the shelf page or the video build.
const shelfRuntime = new Set(shelf.RUNTIME_FILES);
const buildPy = read("scripts/build.py");
for (const file of runtimeFiles) {
  const rel = "runtime/" + file;
  const base = file.replace(/\.js$/, "");
  assert(shelfRuntime.has(rel) || buildPy.includes("'" + base + "'") || buildPy.includes(rel), "runtime module not bundled anywhere: " + rel);
}
assert(shelfRuntime.has("runtime/typography.js"), "shelf page must bundle the stepped typography runtime for the text entrance preset");

// 3. Every manifest section maps to a shelf section.
const manifestSections = {
  schemaVersion: "meta", brand: "meta", source: "meta",
  pigments: "colors", roles: "colors", colorSemantics: "semantics",
  typography: "type", motion: "motion", background: "presets", icons: "iconMeta"
};
// Production-only manifest sections: kept in tokens for the build/runtime, never shown as a shelf section.
const SHELF_EXEMPT = {
  layout: "only page width remains, consumed by the generated brand CSS for the page container; runtime tokens carry no layout object",
  geometry: "only topology, titlePlate limits and the IQD rule remain; the duplicate shapeCut / shapeTab / leverProfiles copies were removed"
};
for (const key of Object.keys(manifest)) assert(manifestSections[key] || SHELF_EXEMPT[key], "brand manifest section has no shelf home and no explicit exemption: " + key);
for (const key of Object.keys(SHELF_EXEMPT)) assert(manifest[key] !== undefined, "stale shelf exemption for removed manifest section: " + key);
for (const key of ["semantics", "extraColors", "typeScale", "typeMeta", "iconMeta", "rhythm", "timing"]) {
  assert(model[key] !== undefined && (typeof model[key] !== "object" || Object.keys(model[key]).length > 0 || model[key].length > 0), "shelf model missing manifest section: " + key);
}
assert(model.typeScale.length === Object.keys(manifest.typography.sizes).length, "all nine type sizes must be collected");
assert(model.rhythm.length === Object.keys(manifest.motion.rhythm).length, "all rhythm steps must be collected");
assert(model.extraColors.flatMap(group => group.items).length === tokens.colors.waves.length + tokens.colors.waveLines.length + 7, "all runtime-only colors must be collected");
assert.equal(model.shapes, undefined, "shapes section must be removed from the shelf model");
assert.equal(model.specs, undefined, "specs section must be removed from the shelf model");

// 4. Every collected value is actually rendered on the page.
for (const group of model.extraColors) {
  for (const item of group.items) {
    assert(dom.includes("background:" + esc(item.value)), "extra color value not rendered: " + item.name);
    assert(dom.includes('title="' + esc(item.name) + '"'), "extra color name not rendered: " + item.name);
  }
}
for (const item of model.typeScale) {
  assert(dom.includes(item.short.toUpperCase()) && dom.includes(esc(item.zh)), "type size row missing: " + item.key);
  assert(dom.includes('title="' + esc(item.value) + '"'), "type size token value missing from tooltip: " + item.key);
}
assert(dom.includes(esc(model.typeMeta.leading.compact)) && dom.includes(esc(model.typeMeta.leading.body)), "leading tokens must be rendered");
assert(dom.includes(model.typeMeta.fontCount + " 个字体文件"), "font asset count must be rendered");
const microLooks = (model.iconMeta.microMotion.match(/\d+ms/g) || []);
for (const step of microLooks) assert(dom.includes(step), "icon micro motion step not rendered: " + step);
assert(dom.includes("示例已用 " + model.iconMeta.usedInWork + " / " + model.icons.length), "icon usage coverage must be rendered");
for (const item of model.rhythm) {
  assert(dom.includes('data-rhythm="' + item.key + '"'), "rhythm key missing: " + item.key);
  assert(dom.includes(item.ms + "ms") && dom.includes(esc(item.zh)), "rhythm step not rendered: " + item.key);
}
const timing = model.timing;
assert(dom.includes(timing.typeFPS + "fps"), "type clock missing");
assert(dom.includes("提前 " + timing.waveLead + "s") && dom.includes("过渡 " + timing.waveDuration + "s"), "wave timings missing");
assert(dom.includes(esc(timing.gsapEase)), "GSAP ease token missing");
for (const css of timing.cssDurations) {
  const ms = String(css.value).endsWith("ms") ? css.value : Math.round(parseFloat(css.value) * 1000) + "ms";
  assert(dom.includes(ms), "CSS duration missing: " + css.key);
}

// 5. Animation preset APIs exist in the runtime and each preset has a live demo; component APIs are called somewhere.
for (const animation of model.animations) {
  const api = (animationRegistry.animations.find(item => item.key === animation.key) || {}).api;
  assert(api, "animation preset needs a runtime api: " + animation.key);
  const found = runtimeFiles.some(file => new RegExp("^function\\s+" + api + "\\b", "m").test(read("runtime/" + file)));
  assert(found, "animation preset api not implemented in runtime: " + api);
}
assert(!templateHasDemo("plate_stepped_entrance") && templateHasDemo("text_stepped_entrance"), "text animation preset needs a live demo and plate preset must be removed");
function templateHasDemo(key) {
  const template = read("preview/template.html");
  const region = template.slice(template.indexOf("const ANIM_DEMOS="), template.indexOf("function parseAnim("));
  return new RegExp("(^|[\\s,{])" + key + "\\s*\\(").test(region);
}

// 6. Human-facing text stays clean: no raw implementation names leaked into visible copy.
for (const term of ["drawQuadPlate", "plateCN", "pillessTag", "brandLinear", "steppedEn", "component-registry.json", "runtime/"]) {
  assert(!visibleText.includes(term), "visible copy leaks implementation detail: " + term);
}
const templateSource = read("preview/template.html");
const tagDemoRegion = templateSource.slice(templateSource.indexOf("/* DEMOS_BEGIN */"), templateSource.indexOf("/* DEMOS_END */"));
assert(!tagDemoRegion.includes("brandLinear("), "tag demo must not call removed gradient helper");
assert(!tagDemoRegion.includes("brandGrid("), "tag demo must not call grid helper");
// 09 规范 section and the 04 光晕 (wash) tier are removed: no markup, helpers or tokens may linger.
assert(!templateSource.includes('id="system"') && !templateSource.includes('id="sys-header"') && !templateSource.includes('id="sys-gradient"') && !templateSource.includes('id="sys-grid-persp"'), "spec section markup must be removed");
assert(!templateSource.includes("SHELF_SHAPES") && !templateSource.includes("SHELF_SPECS"), "spec section placeholders must be removed");
assert(!templateSource.includes("brandLinear(") && !templateSource.includes("perspective:true"), "removed gradient / perspective helpers must not be rendered");
assert(!templateSource.includes("header(tt)") && !templateSource.includes("background(tt)"), "spec section header/footer demo must be removed");
assert(!read("runtime/brand-backgrounds.js").includes("function brandLinear"), "brandLinear helper must be removed from the runtime");
assert(!read("runtime/brand-backgrounds.js").includes("perspective"), "brandGrid perspective branch must be removed");
assert(!read("runtime/governance.js").includes("brandLinear"), "brandLinear trace wrapper must be removed");
assert(!JSON.stringify(registry).includes("brandLinear"), "brandLinear registry entry must be removed");
assert(!manifest.colorSemantics.tiers.wash && !manifest.colorSemantics.coverage.wash, "wash coverage tier must be removed from the brand manifest");
assert(!tokens.brand.colorSemantics.tiers.wash && !tokens.brand.colorSemantics.coverage.wash, "wash coverage tier must be removed from runtime tokens");
assert(!manifest.roles["wash-cyan"] && !manifest.roles["wash-frost"] && !manifest.roles.sun, "wash roles must be removed from the brand manifest");
assert(!tokens.colors.washCyan && !tokens.colors.washFrost, "wash colors must be removed from runtime tokens");
assert(!dom.includes('data-tier="wash"'), "光晕 tier must not render");
assert(!dom.includes('title="wash-cyan"') && !dom.includes('title="wash-frost"') && !dom.includes('title="sun"'), "wash roles must not be listed");
// Invisible / duplicate tokens are removed: no role, layout duplicate, shape copy or empty gradient sample may return.
assert(!("ease-water" in manifest.roles), "unused ease-water role must be removed from the brand manifest");
assert(manifest.layout.page && manifest.layout.hitTarget === undefined && manifest.layout.focusWidth === undefined, "duplicate layout tokens must be removed; page width stays");
assert(manifest.geometry.shapeCut === undefined && manifest.geometry.shapeTab === undefined && manifest.geometry.leverProfiles === undefined, "invisible geometry shape tokens must be removed");
assert(manifest.geometry.topology === "independent-quadrilateral" && manifest.geometry.titlePlate && manifest.geometry.rule, "geometry runtime fields must stay");
assert(tokens.layout === undefined, "runtime layout token object must be removed");
assert(!read("brand/theoryu.css").includes("--ease-water"), "ease-water CSS variable must be removed");
assert(!read("runtime/tokens.js").includes("ease-water"), "runtime tokens must not carry ease-water");
assert(!templateSource.includes("var(--sun)") && !templateSource.includes('title="SUN"'), "empty sun gradient sample must be removed");
assert((dom.match(/class="sec"/g) || []).length === 7, "repository page must carry seven sections");
assert(!templateSource.includes('id="files"') && !templateSource.includes("SHELF_FILES") && !templateSource.includes("filesSection"), "files inventory section must be removed");
assert.equal(model.assets, undefined, "asset inventory must be removed from the shelf model");
assert(!dom.includes('<h2>文件</h2>') && !dom.includes('href="#files"'), "files section heading and nav link must be gone");
assert(!dom.includes('<h2>规范</h2>') && !dom.includes('href="#system"'), "spec section heading and nav link must be gone");
assert(!read("scripts/shelf.cjs").includes("filesSection") && !read("scripts/shelf.cjs").includes("SHELF_FILES"), "shelf generator must not carry the files inventory");

console.log("PASS coverage: " + runtimeFiles.length + " runtime modules, " + (registered.size + seenInternal.size) + " runtime functions accounted for, " + model.typeScale.length + " type sizes, " + model.rhythm.length + " rhythm steps, 7 sections rendered");
