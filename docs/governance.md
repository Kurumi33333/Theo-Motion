# Component governance

## Reference work is the quality benchmark

`examples/hd2d-texture-pipeline/` (34.82 s, 6 chapters, WebGL / HD-2D) is the quality benchmark sample every new work is reviewed against - not a structural template. Its own contract is machine-checked: `examples/hd2d-texture-pipeline/reference-work.json` records the approved timeline, chapter titles, layout, reveal stages/labels/wipes/pips, content anchors, asset hashes and vendor hashes; `scripts/test_example_reference.cjs` (part of `npm test`) fails on drift in the example, and separately checks the neutral starter template (it must pass the gate and must not clone the reference arc, chapter count or topic components). `docs/reference-work.md` separates the transferable grammar from the reference's topic choices. New projects start from `templates/` (the neutral starter) or their own project - never by copying the example. Shared visual, structural and QA changes go to the reference work first, then through `npm run relock && npm run build:preview && npm test`. The old 2D hd2d example is discarded - do not restore it. Use a registered component only when the topic matches its `whenToUse` (e.g. no prompt input means no `prompt_input`).

## Reference work updates

A change to the baseline is a versioned change: edit the example source (never a built HTML), update `reference-work.json` and the docs that quote its numbers, bump `package.json`, run `npm run relock`, rebuild the example with `scripts/build.py` and verify with `scripts/render.py --check-only`. Built artifacts stay under ignored `output/`; the source in `examples/` is the deliverable.

A known role must use its registered API. A new role is permitted as a project-local prototype (REVIEW), not an error or automatic library approval. New input-field behavior may be implemented with primitives, but its text and plate must reuse the text and title_plate APIs. No duplicate implementation of known capabilities.

## Mandatory ASCII gate

The shared ASCII background is checked on every plan/code Gate run. A field below the density, focal-coverage, connected-structure, glyph-variety or sampled-motion thresholds is BLOCK. Sparse punctuation and disconnected noise are not accepted as an ASCII-art background. See [ASCII Deconstruct](ascii-art.md).

## Typography gate

Text is bounded by `brand/theoryu.tokens.json` → `typography.gate` (`minFontPx`, `maxCharsPerLine`, `maxCharsPerFrame`, `maxTextRunsPerFrame`). `gate.cjs` BLOCKs text calls whose literal font size is below `minFontPx`, literal strings longer than `maxCharsPerLine` and chapter `en` titles longer than `maxCharsPerLine`. `render.py` wraps `serifDraw` on the built page, records every text run of every sampled frame, and fails when a frame drops below `minFontPx` or exceeds the per-frame character / text-run budget; the measured maxima are written to `*.gate.json` under `text_gate`. Keep secondary labels on `small()` (19px) and draw readouts directly on the canvas instead of nesting card panels.

## New component onboarding

Two tiers, never mixed:

- **Project-local prototype** — a role that is not in `component-registry.json` must declare `mode:"new"`, `reason`, `dependencies` and `onboarding:"prototype-only"` in `component-plan.json`. `gate.cjs` returns REVIEW with an `onboarding` echo (`library:false`) and BLOCKs a missing or different declaration (`ONBOARDING_DECLARATION`); `render.py` records the same list under `*.gate.json → onboarding.prototype_only` and prints an `ONBOARDING:` line. It never enters the shelf or the library.
- **Shared library component** — register it, then plan the project as `mode:"reuse"` with its registered API. Every item below is mandatory; `scripts/test_component_onboarding.cjs` (part of `npm test`) fails when one is missing:
  1. Top-level runtime function(s) in `runtime/<module>.js`; an API belongs to one role only; an API cannot also be an internal helper.
  2. `component-registry.json`: `components[role] = [api, ...]` plus `library[role] = {title, zh, intro, where, weight, whenToUse, avoid, source, shelf}` for every role — `covered` roles need the same metadata. `shelf` is `component`, `object` or `covered`; `weight` is in `weight_legend`; every `source` file exists; copy must not leak API or file names.
  3. No collision with retired roles (`sprite_sequence`, `polygon_morph`, `arrow`), aliases, primitives or another role's API.
  4. `preview/template.html` `/* DEMOS_BEGIN */ … /* DEMOS_END */` carries a demo for every `component` / `object` role and none for `covered` roles; each demo calls runtime APIs. The shelf collects the role automatically — regenerate with `npm run build:preview`.
  5. `scripts/runtime_inventory.cjs` stays clean: it scans top-level `function` declarations, so keep component-private helpers nested inside the component function (preferred for self-contained helpers), or list any top-level helper in `INTERNAL` with a reason; every registered API must exist as a top-level runtime function.
  6. Colors and motion must run through tokens. A component whose visual identity needs hues the brand tokens do not carry may register one self-built palette block (`PROMPT_INPUT_PALETTE = Object.freeze({...})`, component-prefixed, top of `runtime/components.js`): every literal stays inside that block, the component paints only through it, and exactly one block is allowed — `test_brand.cjs` strips it before the hex scan and fails on any hex elsewhere. A component-specific spring (e.g. `motion.promptSpring`) is registered in `brand/theoryu.tokens.json → motion`, mirrored to runtime tokens by `sync:brand`, and read by the component; hardcoded `springResponse(t, stiffness, damping, mass)` literals fail `test_anim_curves.cjs`.
  7. Bump `package.json`, run `npm run relock`, `npm run build:preview` and `npm test`; when the change reaches a video, also run `gate plan` / `code`, `build.py` and `render.py --check-only` on an example.

Fallback chain: `gate.cjs` blocks undeclared new roles in plan and code → `render.py` re-checks the built artifact (artifact registry identical to the repository, every registered API is a runtime function in the artifact, runtime inventory clean, prototype-only elements listed in `*.gate.json`) → `test_component_onboarding.cjs` checks registry, metadata, demos and plans in `npm test` → CI runs the same suite on every push. A missing or invented role is always BLOCK.

## Reference work build

Reference work (`examples/hd2d-texture-pipeline`) is the canonical build path: `node scripts/gate.cjs plan examples/hd2d-texture-pipeline` → `node scripts/gate.cjs code examples/hd2d-texture-pipeline` → `python scripts/build.py examples/hd2d-texture-pipeline --out output/hd2d-texture-pipeline/hd2d-texture-pipeline.html` → `python scripts/render.py output/hd2d-texture-pipeline/hd2d-texture-pipeline.html --out output/hd2d-texture-pipeline/hd2d-texture-pipeline.mp4 --check-only`. `build.py` inlines project-local `job.vendor` after `ASSETS` (three.js r147 UMD + GLTFLoader for this work, MIT license committed) and rejects paths outside the project. Runtime `installTrace()` covers every registered component API (`dotWave`, `promptInput`, `brandBackground`, field adapters included) so `render.py` records actual execution of each planned scope. `render.py` launches Chromium with ANGLE/SwiftShader fallbacks so the WebGL plate also renders on headless CI.

## Commands
```sh
npm install
npm test
node scripts/ascii-density-gate.cjs
node scripts/gate.cjs plan PROJECT
node scripts/gate.cjs code PROJECT
python scripts/build.py PROJECT --out PROJECT/video.html
python scripts/render.py PROJECT/video.html --out PROJECT/video.mp4 --check-only --width 960
```

Plan JSON declares id, role, mode, api for reuse; reason, dependencies and `onboarding: "prototype-only"` for new. Use one literal element(id, inline callback) scope per logical element. Runtime automatically handles the default header/background; no plan entry needed for these automatic elements. Every custom drawing belongs to a scope. Use the registry's exact role names. New roles require human/visual review of semantic overlap and dependencies. Gate checks AST, scope, known role matching, declared dependencies, raw canvas drawing/text, literal hex colors, sampled actual calls, onboarding declarations and the shared ASCII density contract. It cannot infer arbitrary visual intent, prove a call painted visible pixels, prevent deliberate obfuscation or detect every undeclared dependency. Do not treat PASS as aesthetic approval. Review code and rendered results. A new component enters the shared library only after explicit approval, test and versioned lock update.