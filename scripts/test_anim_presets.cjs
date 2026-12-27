// Animation preset gate: text_stepped_entrance matches tokens/registry and retired title_plate preset stays removed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const json = rel => JSON.parse(read(rel));

const tokens = json("runtime/tokens.json");
const animationRegistry = json("animation-registry.json");
const template = read("preview/template.html");
const componentsSrc = read("runtime/components.js");
const renderSrc = read("scripts/render.py");

// 1. Retired slanted title_plate / plate_stepped_entrance must be completely gone.
assert(!fs.existsSync(path.join(root, "runtime/geometry.js")), "runtime/geometry.js must be removed");
assert(!componentsSrc.includes("PLATE_ENTRANCE") && !componentsSrc.includes("function plateCN") && !componentsSrc.includes("function angularPlate"), "plateCN / angularPlate / PLATE_ENTRANCE must be removed from runtime/components.js");
assert(!animationRegistry.animations.some(a => a.key === "plate_stepped_entrance"), "plate_stepped_entrance must be removed from animation-registry.json");
assert(!template.includes("plate_stepped_entrance"), "plate_stepped_entrance demo must be removed from preview/template.html");

// 2. text_stepped_entrance stays in sync with runtime/tokens.json.
const textPreset = animationRegistry.animations.find(a => a.key === "text_stepped_entrance");
assert(textPreset && textPreset.api === "steppedEn", "text_stepped_entrance must register api steppedEn");
assert.equal(textPreset.spec.fps, tokens.motion.typeFPS, "text preset fps must equal tokens.motion.typeFPS");
assert.equal(textPreset.spec.frames, tokens.motion.typeEnterPoses.length, "text preset frames must equal typeEnterPoses length");
assert.equal(textPreset.spec.exitFrames, tokens.motion.typeExitPoses.length, "text preset exitFrames must equal typeExitPoses length");
assert(renderSrc.includes("math.isclose"), "render.py must compare curve samples");

console.log("PASS animation presets: text_stepped_entrance synced, retired plate_stepped_entrance removed");
