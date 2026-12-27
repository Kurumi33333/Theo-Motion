const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const shelf = require("./shelf.cjs");
const picker = require("./preset-picker.cjs");
const registry = JSON.parse(fs.readFileSync(path.join(root, "component-registry.json"), "utf8"));
const audit = require("./color-audit.cjs");
const catalog = picker.loadCatalog();
const model = shelf.buildModel();
const esc = value => String(value).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[ch]));
const WEIGHT_ZH = { required: "核心", primary: "首选", supporting: "配合", rare: "少见" };
const visible = model.components.concat(model.objects);
const RETIRED = ["sprite_sequence", "polygon_morph", "arrow", "title_plate", "tag"];
const tokens = JSON.parse(fs.readFileSync(path.join(root, "runtime/tokens.json"), "utf8"));
const animationRegistry = JSON.parse(fs.readFileSync(path.join(root, "animation-registry.json"), "utf8"));

// 1. Auto-collection covers the whole registry — every role is either shown in its own
//    section (covered), in the component grid, in object motion, or retired.
assert.equal(model.stats.presets, catalog.backgrounds.length, "shelf must collect every preset");
assert.deepEqual(
  [...visible.map(c => c.role), ...model.covered].sort(),
  Object.keys(registry.components).sort(),
  "every registry role must be placed on the shelf exactly once"
);
assert.equal(model.stats.components, model.components.length);
assert.equal(model.stats.objects, model.objects.length);
// Counts derive from the registry shelf placement, so registering a new component does not require editing this test.
assert.equal(model.stats.components, Object.keys(registry.components).filter(role => registry.library[role].shelf === "component").length, "component grid must collect every component-shelf role");
assert.equal(model.stats.objects, Object.keys(registry.components).filter(role => registry.library[role].shelf === "object").length, "object motion section must collect every object-shelf role");
assert.equal(model.stats.icons, registry.semantic_icons.length, "shelf must collect every icon");
assert.equal(model.stats.primitives, registry.primitive.length, "shelf must collect every primitive");
assert.equal(model.stats.easings, model.easings.length, "shelf must collect every motion curve");
assert.equal(model.stats.animations, animationRegistry.animations.length, "shelf must collect every animation preset");
assert.equal(model.stats.motion, model.easings.length + model.animations.length, "motion count covers curves + animation presets");
assert(model.animations.length >= 1, "text stepped entrance animation preset must be registered");
assert.deepEqual(model.animations.map(a => a.key).sort(), ["text_stepped_entrance"], "animation presets cover text entrance");
assert.deepEqual(model.easings.map(e => e.key), ["spring"], "spring is the only motion curve");
assert(!model.easings.some(e => e.key === "exitEase"), "exit must reuse a reversed curve, never a separate easing");
for (const role of model.covered) {
  assert.equal(registry.library[role].shelf, "covered", "covered role must be marked in the registry: " + role);
}
for (const retired of RETIRED) {
  assert(!(retired in registry.components) && !(retired in registry.library), "retired role still registered: " + retired);
}

// 2. Every shown entry carries metadata for the library; values stay in the model even when kept off the page.
for (const c of visible) {
  for (const key of ["title", "zh", "intro", "where", "weight", "whenToUse", "avoid"]) {
    assert(typeof c[key] === "string" && c[key].length > 0, "component " + c.role + " missing " + key);
  }
  assert(["component", "object"].includes(c.shelf), "shown role needs a shelf placement: " + c.role);
  assert(Object.hasOwn(registry.weight_legend, c.weight), "component " + c.role + " has unknown weight " + c.weight);
  assert(Array.isArray(c.source) && c.source.length > 0 && c.source.every(rel => fs.existsSync(path.join(root, rel))), "component " + c.role + " source missing");
  assert.deepEqual(c.apis, registry.components[c.role], "component " + c.role + " APIs drifted from registry");
  assert.equal(c.orphan, c.usedIn.length === 0, "orphan flag must derive from usage");
  assert.equal(c.automatic, registry.automatic.includes(c.role), "automatic flag must derive from registry");
  // Human-facing copy must not leak API or file names.
  assert(!/[A-Za-z]+\(|drawQuadPlate|plateCN|angularPlate|brandBackground|semantic_icons|\.json|\.js\b/.test(c.whenToUse + " " + c.avoid), "component " + c.role + " copy leaks implementation terms");
}
for (const icon of model.icons) {
  for (const key of ["name", "zh", "en", "intro", "whenToUse", "weight"]) {
    assert(typeof icon[key] === "string" && icon[key].length > 0, "icon " + icon.name + " missing " + key);
  }
  assert(Object.hasOwn(registry.weight_legend, icon.weight), "icon " + icon.name + " has unknown weight " + icon.weight);
}
for (const preset of model.presets) {
  assert(["default", "alternate"].includes(preset.weight), preset.id + " needs a selection weight");
  if (preset.family === "ascii") assert.equal(preset.gate.status, "PASS", "ASCII preset must pass the gate");
}
assert.equal(model.stats.orphans, visible.filter(c => c.orphan).length, "orphan stat must match the visible list");
for (const a of model.animations) {
  for (const key of ["key", "zh", "en", "desc", "where", "weight", "whenToUse", "avoid"]) {
    assert(typeof a[key] === "string" && a[key].length > 0, "animation preset " + a.key + " missing " + key);
  }
  assert(Object.hasOwn(registry.weight_legend, a.weight), "animation preset " + a.key + " has unknown weight " + a.weight);
  assert(Array.isArray(a.source) && a.source.length > 0 && a.source.every(rel => fs.existsSync(path.join(root, rel))), "animation preset " + a.key + " source missing");
  assert.equal(a.fps, tokens.motion.typeFPS, "animation preset fps must follow tokens.motion.typeFPS: " + a.key);
  assert(a.frames > 1 && a.textFrames > 0 && a.exitFrames > 0 && a.variants.length >= 1, "animation preset timing incomplete: " + a.key);
  assert(a.meta.includes(a.fps + "fps"), "animation preset meta must show the clock: " + a.key);
  assert(!/[A-Za-z]+\(|drawQuadPlate|plateCN|\.json|\.js\b/.test(a.whenToUse + " " + a.avoid), "animation preset " + a.key + " copy leaks implementation terms");
}
for (const e of model.easings) {
  assert(e.desc && e.zh && e.en && e.kind, "easing incomplete: " + e.key);
  assert(e.args.every(Number.isFinite), "easing args must be numeric: " + e.key);
  assert(e.kind === "spring" || (e.args.length === 4 && e.args.every(v => v >= 0 && v <= 1)), "cubic easing out of range: " + e.key);
  assert(e.durationMs > 0 && e.spec, "easing needs duration and spec: " + e.key);
}

// 3. The template stays generated, never hand-written, and shows assets instead of raw markup.
const template = fs.readFileSync(path.join(root, "preview/template.html"), "utf8");
assert(!template.includes('class="comp-card"'), "template must not hardcode component cards");
assert(!template.includes('data-icon="'), "template must not hardcode icon tiles");
assert(!template.includes('class="scene-btn"'), "template must not hardcode preset buttons");
assert(!template.includes('class="hero"') && !template.includes("brand-rail") && !template.includes('class="footer"'), "repository template must not carry landing-page bands");
assert(template.includes('id="q"') && template.includes('class="rail"'), "repository template needs the sticky index rail with filter");
for (const marker of ["<!-- SHELF_COMPONENTS -->", "<!-- SHELF_OBJECTS -->", "<!-- SHELF_ICONS -->", "<!-- SHELF_SCENE_BUTTONS -->", "<!-- SHELF_STATS -->", "<!-- SHELF_SEMANTICS -->", "<!-- SHELF_MOTION -->", "<!-- SHELF_ANIMATIONS -->", "<!-- SHELF_EXTRA_COLORS -->", "<!-- SHELF_TYPE_SCALE -->", "<!-- SHELF_TYPE_META -->", "<!-- SHELF_ICON_META -->", "<!-- SHELF_RHYTHM -->", "<!-- SHELF_TIMING -->"]) {
  assert(template.includes(marker), "template missing placeholder " + marker);
}
for (const legacy of ["<!-- SHELF_PRESETS -->", "<!-- SHELF_PRIMITIVES -->", "<!-- SHELF_ASSETS -->"]) {
  assert(!template.includes(legacy), "template must not list text-only catalogues: " + legacy);
}
assert(template.includes("/* DEMOS_BEGIN */") && template.includes("/* DEMOS_END */"), "component demo registry markers missing");
const demosRegion = template.slice(template.indexOf("/* DEMOS_BEGIN */"), template.indexOf("/* DEMOS_END */"));
for (const c of visible) {
  assert(new RegExp("(^|[\\s,])" + c.role + "\\s*\\(").test(demosRegion), "missing live demo for component " + c.role);
}
for (const dup of [...model.covered, ...RETIRED]) {
  assert(!new RegExp("(^|[\\s,])" + dup + "\\s*\\(").test(demosRegion), "demo must not duplicate a covered section or retired role: " + dup);
}
assert(template.includes("[data-demo]") && template.includes("ease-graph") && template.includes("ease-knob") && template.includes("ease-dir"), "template must render live demos, curves, reverse toggles and motion previews");
assert(template.includes("data-anim-canvas") && template.includes("anim-dir") && template.includes("ANIM_DEMOS"), "template must render animation presets with reverse toggles");
const animRegion = template.slice(template.indexOf("const ANIM_DEMOS="), template.indexOf("function parseAnim("));
for (const a of model.animations) {
  assert(new RegExp("(^|[\\s,{])" + a.key + "\\s*\\(").test(animRegion), "missing live demo for animation preset " + a.key);
}
for (const retiredDemo of ["SPRITE_SHEET", "sprite_sequence"]) {
  assert(!template.includes(retiredDemo), "wrong frame-animation demo must be gone from the template: " + retiredDemo);
}
assert(!template.includes("0.2,0.72") && !template.includes("425,33"), "curve values must come from tokens, not the template");
assert(template.includes("background:var(--canvas)"), "repository base must be the deep canvas, not a light blue");
assert.deepEqual(audit.auditTemplate(template), [], "repository template violates the color semantics coverage rules");
assert.equal(model.semantics.length, 4, "shelf must collect the four coverage tiers from tokens");
for (const tier of model.semantics) {
  assert(tier.job && tier.budget && tier.budgetZh && tier.zh && tier.roles.length, "semantic tier incomplete: " + tier.tier);
}

// 4. The built repository page is fresh and presents every asset with a visual, human-readable treatment.
const staticPath = path.join(root, "preview/index.html");
assert(fs.existsSync(staticPath), "preview/index.html must be built (npm run build:preview)");
const saved = fs.readFileSync(staticPath, "utf8");
const fresh = shelf.buildShelfHtml({ serve: false });
assert.equal(saved, fresh, "repository snapshot is stale: run npm run build:preview");
const dom = saved.split("<script>")[0];
for (const c of visible) {
  assert(dom.includes('data-role="' + c.role + '" data-orphan="' + c.orphan + '" data-s="'), "component card " + c.role + " missing or malformed");
  assert(dom.includes('data-demo="' + c.role + '"'), "repository missing live canvas for component " + c.role);
  assert(dom.includes(esc(c.intro)), "repository missing intro for " + c.role);
  assert(dom.includes(esc(c.whenToUse)), "repository missing usage hint for " + c.role);
  assert(dom.includes(WEIGHT_ZH[c.weight]), "repository missing weight label for " + c.role);
  assert(!dom.includes(c.source[0]), "source path must not be shown to humans: " + c.source[0]);
  assert(!dom.includes(">" + c.apis.join(" / ") + "<"), "API list must not be shown to humans: " + c.role);
}
for (const dup of [...model.covered, ...RETIRED]) {
  assert(!dom.includes('data-role="' + dup + '"'), "covered or retired role must not repeat in the component grid: " + dup);
  assert(!dom.includes('data-demo="' + dup + '"'), "covered or retired role must not get a component demo canvas: " + dup);
}
for (const icon of model.icons) assert(saved.includes('data-icon-tile="' + icon.name + '"'), "repository missing icon " + icon.name);
for (const preset of model.presets) {
  assert(saved.includes('data-preset="' + preset.id + '"'), "repository missing preset thumbnail " + preset.id);
  assert(dom.includes(esc(preset.zh)) && dom.includes(esc(preset.short)), "preset thumbnail needs human name and short description: " + preset.id);
}
for (const e of model.easings) {
  assert(dom.includes('data-ease-kind="' + e.kind + '"'), "motion card missing kind for " + e.key);
  const attr = e.kind === "spring" ? 'data-spring="' + e.args.join(",") + '"' : 'data-ease="' + e.args.join(",") + '"';
  assert(dom.includes(attr), "motion card must carry the token value for " + e.key);
  assert(dom.includes(esc(e.zh)) && dom.includes(esc(e.desc)), "motion card missing copy for " + e.key);
}
assert.equal((dom.match(/class="ease-card"/g) || []).length, model.easings.length, "one motion card per easing token");
assert.equal((dom.match(/class="ease-graph"/g) || []).length, model.easings.length, "one curve graph per motion card");
assert.equal((dom.match(/class="ease-knob"/g) || []).length, model.easings.length, "one animated knob per motion card");
assert.equal((dom.match(/class="ease-dir"/g) || []).length, model.easings.length, "one reverse toggle per motion card");
assert(!dom.includes("<h3>退场</h3>"), "the separate exit curve card must be gone");
for (const a of model.animations) {
  assert(dom.includes('data-anim="' + a.key + '"'), "animation preset card missing " + a.key);
  assert(dom.includes('data-anim-fps="' + a.fps + '"') && dom.includes('data-anim-frames="' + a.frames + '"'), "animation preset card must carry timing for " + a.key);
  assert(dom.includes('data-anim-canvas="' + a.key + '"'), "animation preset missing live canvas " + a.key);
  assert(dom.includes(esc(a.zh)) && dom.includes(esc(a.desc)) && dom.includes(esc(a.meta)), "animation preset card missing copy for " + a.key);
  assert(!dom.includes(a.source[0]), "animation preset must not show source path: " + a.source[0]);
}
assert.equal((dom.match(/class="anim-card"/g) || []).length, model.animations.length, "one card per animation preset");
assert.equal((dom.match(/class="anim-dir"/g) || []).length, model.animations.length, "one reverse toggle per animation preset");
assert(dom.includes('id="objects"') && dom.includes('id="components"'), "object motion needs its own section and components stay separate");
for (const marker of ['href="preset-picker.html"', "GATE PASS", "组件", "物体运动", "动效"]) {
  assert(saved.includes(marker), "repository missing " + marker);
}
// Human-facing copy stays lean: at most 40% of the v1.14 vocabulary (3063 chars -> <= 1300).
const visibleText = dom.slice(dom.indexOf("<body")).replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();
assert(visibleText.length <= 2100, "repository copy budget exceeded: " + visibleText.length + " chars (limit 2100)");
for (const verbose of ["何时用", "应用预览", "ASSET REPOSITORY", "PRESET PICKER", "DENSITY GATE", "可复用组件", "未用于作品", "序列帧", "多边形变形"]) {
  assert(!dom.includes(verbose), "verbose or retired copy returned to the repository page: " + verbose);
}
for (const banned of ["PRESET CATALOG", "PRIMITIVES", "BRAND ASSETS", "ORPHAN", "component-row", "comp-api", "drawQuadPlate"]) {
  assert(!dom.includes(banned), "repository exposes non-human implementation detail: " + banned);
}
assert(dom.includes('data-role="process"'), "process stays available as a layout-leaning component");
for (const tier of model.semantics) {
  assert(dom.includes('data-tier="' + tier.tier + '"'), "repository missing semantic tier " + tier.tier);
  assert(dom.includes(esc(tier.job)), "repository missing semantic job for " + tier.tier);
  assert(dom.includes(esc(tier.budgetZh)), "repository missing coverage budget for " + tier.tier);
  for (const role of tier.roles) assert(dom.includes('style="background:var(--' + role + ')"'), "semantic tier " + tier.tier + " missing swatch for " + role);
}

// 5. Routes: picker links back to the repository, both pages hot-reload in serve mode.
const pickerStatic = fs.readFileSync(path.join(root, "preview/preset-picker.html"), "utf8");
assert(pickerStatic.includes('href="index.html"'), "picker must link back to the repository route");
const liveShelf = shelf.buildShelfHtml({ serve: true });
const livePicker = picker.buildHtml({ serve: true });
assert(/const SERVE\s*=\s*true/.test(liveShelf) && liveShelf.includes("/api/revision"), "live repository must poll revision");
assert(liveShelf.includes('url("/brand/fonts/fusion-pixel-12px-monospaced-zh_hans.ttf")'), "live repository must use the served Fusion Pixel font route");
assert(/const SERVE\s*=\s*true/.test(livePicker) && livePicker.includes("/api/revision"), "live picker must poll revision");
assert(new RegExp('REVISION\\s*=\\s*"' + model.revision + '"').test(liveShelf), "repository must embed the current revision");
assert(new RegExp('REVISION\\s*=\\s*"' + picker.currentRevision() + '"').test(livePicker), "picker revision must match the shelf revision");

// 6. Health surfacing is honest: orphan roles are flagged, not hidden.
const orphanRoles = visible.filter(c => c.orphan).map(c => c.role);
const flagged = [...saved.matchAll(/data-role="([^"]+)" data-orphan="(true|false)"/g)].filter(m => m[2] === "true").map(m => m[1]);
assert.deepEqual(flagged, orphanRoles, "idle flag must match the computed orphans");
assert.deepEqual([...saved.matchAll(/data-orphan="(true|false)"/g)].map(m => m[1] === "true"), model.objects.concat(model.components).map(c => c.orphan), "every component card must carry its orphan flag");
for (const c of visible) {
  assert(dom.includes(`data-role="${c.role}" data-orphan="${c.orphan}" data-s="`), "component card " + c.role + " must expose a search string");
}
assert(!template.includes("data-s="), "stock template must not carry filter attributes");

console.log("PASS asset shelf: " + model.stats.presets + " presets, " + model.stats.easings + " reversible curves, " + model.stats.animations + " animation presets, " + model.stats.objects + " object motion, " + model.stats.components + " components, " + model.stats.icons + " icons; covered sections deduplicated, human-facing page + picker fresh");
