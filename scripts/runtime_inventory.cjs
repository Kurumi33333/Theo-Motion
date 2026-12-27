// Single source for the runtime function inventory and the internal-helper allowlist.
// Consumed by scripts/test_coverage.cjs (npm test) and scripts/anim_contract.cjs (render.py artifact check),
// so the allowlist and the "registered API has an implementation" rule cannot drift between the two.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");

// Runtime helpers that are intentionally not public components; every entry needs a reason.
const INTERNAL = {
  "brand-backgrounds.js": { brandBackgroundMode: "resolves the one background state for a work" },
  "draw.js": { springResponse: "shared spring step-response evaluator for the motion curve token" },
  "components.js": {
    arrow: "internal route arrow used by compare / flowNodes; retired from the public library",
    chapterAt: "timeline lookup used by background wave pose transitions"
  },
  "engine.js": { load: "asset loader for the video boot script" },
  "governance.js": { element: "element scope wrapper", traceAPI: "audit trace recorder", installTrace: "audit wrapper installer" },
  "grammar.js": { morphPolygon: "retired public helper kept internal", spriteFrame: "retired public helper kept internal" },
  "icons.js": { resolveSemanticIcon: "resolves an icon name or legacy numeric id" },
  "ocean.js": { oceanPose: "wave pose interpolation behind oceanRibbon" },
  "typography.js": { poseAt: "stepped pose lookup behind steppedEn / steppedCN" }
};

const SKIP_FILES = new Set(["tokens.js"]);

function runtimeFiles() {
  return fs.readdirSync(path.join(root, "runtime")).filter(file => file.endsWith(".js") && !SKIP_FILES.has(file));
}

// Only top-level function declarations count as shared runtime APIs (the coverage contract).
function functionNames(source) {
  return [...source.matchAll(/^function\s+([A-Za-z0-9_$]+)/gm)].map(match => match[1]);
}

function inventory() {
  const registry = JSON.parse(read("component-registry.json"));
  const animationRegistry = JSON.parse(read("animation-registry.json"));
  const functionsByFile = {};
  for (const file of runtimeFiles()) {
    functionsByFile["runtime/" + file] = functionNames(read("runtime/" + file));
  }
  const componentApis = Object.values(registry.components).flat();
  const animationApis = animationRegistry.animations.map(item => item.api);
  const primitiveApis = registry.primitive || [];
  const expectedApis = [...new Set([...componentApis, ...animationApis])];
  const declared = new Set(Object.values(functionsByFile).flat());
  const registered = new Set([
    ...componentApis,
    ...primitiveApis,
    ...registry.semantic_icons.map(item => item.name),
    ...animationApis
  ]);
  const unregistered = [];
  for (const [rel, names] of Object.entries(functionsByFile)) {
    const allow = INTERNAL[rel.replace(/^runtime\//, "")] || {};
    for (const name of names) {
      if (registered.has(name) || Object.hasOwn(allow, name)) continue;
      unregistered.push(rel + "::" + name);
    }
  }
  return {
    functionsByFile,
    expectedApis,
    missingDefinitions: expectedApis.filter(name => !declared.has(name)),
    unregistered,
    internal: INTERNAL
  };
}

module.exports = { INTERNAL, runtimeFiles, functionNames, inventory };
