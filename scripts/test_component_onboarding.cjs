// Component onboarding gate: a new component is not "added" until it is registered, implemented,
// demonstrated and verified. Runs in npm test; render.py enforces the same rules on the built artifact.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const acorn = require("acorn");
const walk = require("acorn-walk");
const root = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const json = rel => JSON.parse(read(rel));
const registry = json("component-registry.json");
const animationRegistry = json("animation-registry.json");
const pkg = json("package.json");
const { inventory } = require("./runtime_inventory.cjs");
const inv = inventory();
const RETIRED = ["sprite_sequence", "polygon_morph", "arrow", "title_plate", "tag"];
const COPY_LEAK = /[A-Za-z]+\(|drawQuadPlate|plateCN|angularPlate|brandBackground|semantic_icons|\.json|\.js\b/;

// 1. Version and registry shape.
assert.equal(registry.version, pkg.version, "component-registry.json version must equal package.json");
assert.equal(animationRegistry.version, pkg.version, "animation-registry.json version must equal package.json");
const roles = Object.keys(registry.components);
assert.deepEqual(Object.keys(registry.library).sort(), [...roles].sort(), "every components role needs exactly one library entry (covered roles included)");

// 2. Every registered component / animation API is implemented once as a top-level runtime function and is not an internal helper.
const internalNames = new Set(Object.values(inv.internal).flatMap(allow => Object.keys(allow)));
const declared = new Set(Object.values(inv.functionsByFile).flat());
const apiOwner = new Map();
for (const [role, apis] of Object.entries(registry.components)) {
  assert(Array.isArray(apis) && apis.length > 0, "component role needs at least one API: " + role);
  for (const api of apis) {
    assert(!internalNames.has(api), "public component API cannot also be listed as internal: " + api);
    assert(declared.has(api), "registered API has no top-level runtime function: " + role + " -> " + api);
    assert(!apiOwner.has(api), "API " + api + " is registered under both " + apiOwner.get(api) + " and " + role);
    apiOwner.set(api, role);
  }
}
for (const item of animationRegistry.animations) assert(declared.has(item.api), "animation preset API has no runtime function: " + item.key + " -> " + item.api);
assert.deepEqual(inv.missingDefinitions, [], "registered APIs missing implementations: " + inv.missingDefinitions.join(", "));
assert.deepEqual(inv.unregistered, [], "runtime functions not registered and not whitelisted as internal: " + inv.unregistered.join(", "));

// 3. Library metadata for every role, including covered roles the shelf grid does not repeat.
const WEIGHTS = registry.weight_legend || {};
for (const role of roles) {
  const meta = registry.library[role];
  assert(meta && typeof meta === "object", "library metadata missing: " + role);
  for (const key of ["title", "zh", "intro", "where", "weight", "whenToUse", "avoid"])
    assert(typeof meta[key] === "string" && meta[key].trim().length > 0, "library." + role + " missing " + key);
  assert(Object.hasOwn(WEIGHTS, meta.weight), "library." + role + " has unknown weight " + meta.weight);
  assert(["component", "object", "covered"].includes(meta.shelf), "library." + role + " has unknown shelf " + meta.shelf);
  assert(Array.isArray(meta.source) && meta.source.length > 0 && meta.source.every(rel => fs.existsSync(path.join(root, rel))), "library." + role + " source missing: " + JSON.stringify(meta.source));
  assert(!COPY_LEAK.test(meta.whenToUse + " " + meta.avoid), "library." + role + " copy leaks implementation terms");
}

// 4. Names and aliases cannot collide with each other, primitives or retired roles.
for (const retired of RETIRED) {
  assert(!(retired in registry.components) && !(retired in registry.library) && !(retired in registry.aliases), "retired role registered again: " + retired);
}
for (const [alias, target] of Object.entries(registry.aliases)) {
  assert(Object.hasOwn(registry.components, target), "alias " + alias + " points to unknown role " + target);
  assert(!Object.hasOwn(registry.components, alias), "alias " + alias + " shadows a registered role");
  assert(!Object.hasOwn(registry.aliases, target), "alias " + alias + " points to another alias");
}
for (const role of roles) assert(!registry.primitive.includes(role), "role " + role + " collides with a primitive name");

// 5. Preview DEMOS: every component/object role has its own demo; covered roles never get one; demos really call runtime APIs.
const template = read("preview/template.html");
const begin = template.indexOf("/* DEMOS_BEGIN */"), end = template.indexOf("/* DEMOS_END */");
assert(begin >= 0 && end > begin, "template demo markers missing");
const region = template.slice(begin, end);
const demos = acorn.parseExpressionAt(region, region.indexOf("const DEMOS=") + "const DEMOS=".length, { ecmaVersion: "latest" });
const demoNames = demos.properties.map(prop => prop.key.name);
const expectedDemoRoles = roles.filter(role => ["component", "object"].includes(registry.library[role].shelf)).sort();
assert.deepEqual([...demoNames].sort(), expectedDemoRoles, "preview DEMOS keys must equal component/object roles one-to-one: demos=" + demoNames.join(",") + " roles=" + expectedDemoRoles.join(","));
const approvedApis = new Set(Object.values(registry.components).flat());
const primitiveApis = new Set(registry.primitive || []);
for (const prop of demos.properties) {
  const calls = [];
  walk.simple(prop.value.body, { CallExpression(node) { if (node.callee.type === "Identifier") calls.push(node.callee.name); } });
  assert(calls.some(name => approvedApis.has(name) || primitiveApis.has(name)), "demo " + prop.key.name + " draws nothing through the runtime APIs");
}

// 6. Every component plan in the repo (templates + examples) declares unregistered roles as prototypes or reuses registered APIs.
const planPaths = ["templates/component-plan.json", ...fs.readdirSync(path.join(root, "examples"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => "examples/" + d.name + "/component-plan.json")];
const canonical = role => registry.aliases[role] || role;
for (const rel of planPaths) {
  assert(fs.existsSync(path.join(root, rel)), "missing plan: " + rel);
  const plan = json(rel);
  assert(Array.isArray(plan.elements) && plan.elements.length > 0, rel + " needs elements");
  for (const e of plan.elements) {
    assert(typeof e.role === "string" && e.role.trim(), rel + ": " + e.id + " needs a role");
    const role = canonical(e.role);
    if (e.mode === "new") {
      assert(!Object.hasOwn(registry.components, role), rel + ": " + e.id + " role " + e.role + " is registered; plan it as mode:\"reuse\" with its API");
      assert.equal(e.onboarding, "prototype-only", rel + ": " + e.id + " new role " + e.role + " must declare onboarding:\"prototype-only\"");
      assert(typeof e.reason === "string" && e.reason.trim(), rel + ": " + e.id + " new role needs a reason");
      assert(Array.isArray(e.dependencies) && e.dependencies.every(d => Object.hasOwn(registry.components, canonical(d))), rel + ": " + e.id + " dependencies must be registered roles");
    } else {
      assert.equal(e.mode, "reuse", rel + ": " + e.id + " mode must be reuse or new");
      assert(registry.components[role] && registry.components[role].includes(e.api), rel + ": " + e.id + " must reuse a registered API of " + e.role);
    }
  }
}

// 7. The fallback chain stays wired: gate.cjs demands the declaration, render.py verifies the artifact contract.
const gateSrc = read("scripts/gate.cjs");
for (const needle of ["ONBOARDING_DECLARATION", "prototype-only", "onboarding", "ROLE_REQUIRED"]) assert(gateSrc.includes(needle), "gate.cjs onboarding rule missing: " + needle);
const renderPy = read("scripts/render.py");
for (const needle of ["component-registry.json", "Artifact COMPONENT_REGISTRY drifted", "missingDefinitions", "unregistered", "runtimeApis", "onboarding", "prototype-only", "ONBOARDING:", "scripts/runtime_inventory.cjs"]) assert(renderPy.includes(needle), "render.py onboarding fallback missing: " + needle);
const contract = require("./anim_contract.cjs");
assert(contract.inventory && Array.isArray(contract.inventory.missingDefinitions) && Array.isArray(contract.inventory.unregistered), "anim_contract must expose the runtime inventory");
const coverageSrc = read("scripts/test_coverage.cjs");
assert(coverageSrc.includes("runtime_inventory.cjs") && !/const INTERNAL\s*=/.test(coverageSrc), "test_coverage.cjs must share the single INTERNAL allowlist from runtime_inventory.cjs");

console.log("PASS component onboarding: " + roles.length + " roles, " + apiOwner.size + " component APIs implemented, library metadata complete (including covered), aliases clean, " + demoNames.length + " preview demos, " + planPaths.length + " plans declare prototypes, fallback chain wired");
