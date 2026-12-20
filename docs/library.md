# Runtime Library

The approved reference work `examples/hd2d-texture-pipeline` (see [reference-work.md](reference-work.md)) is a production-quality sample: it shows how `background` (ascii-deconstruct), `promptInput`, `swatches`, `pillessTag`, `semantic`, `text / en / small`, `drawQuadPlate` and one declared `prototype-only` role (`pixel_tile_stage`) can be composed. It is a usage example, not a required kit or a blueprint: its component list belongs to its topic. Pick components by `weight` (`required` / `primary` / `supporting` / `rare`) together with `whenToUse` / `avoid` for the subject at hand, and never add a component just because the reference used it. `templates/` is a neutral starter skeleton.

All components consume theoryu brand tokens. Import them from runtime; do not recreate them in project code. The only exception is a component's registered self-built palette (`PROMPT_INPUT_PALETTE` for `prompt_input`): literals live in that single block and the rest of `runtime/components.js` stays token-only. A component-owned spring is a token too (`motion.promptSpring`, read by `promptInput`).

The repository site reads every component role, icon, primitive and preset from disk. Each component role has `library` metadata in `component-registry.json` (`title / zh / intro / where / weight / whenToUse / avoid / source / shelf`); each icon has `intro / whenToUse / weight`. Pick by `weight` (`required` → automatic/default, `primary` → preferred by semantics, `supporting` → companion, `rare` → only for a matching topic) together with `whenToUse` / `avoid`. `shelf` decides where a role is shown: `component` (default grid), `object` (物体运动 section) or `covered` (already shown in its own section above — title plate, typography, backgrounds and semantic icons — so it is not repeated in the component grid). The shelf flags visible roles that no preview/examples/templates call as `未接入` instead of hiding them. Retired from the public library and repository: `sprite_sequence`, `polygon_morph`, `arrow` (the runtime `arrow()` / `spriteFrame()` / `morphPolygon()` helpers remain internal only where existing demos or `compare` / `flowNodes` call them). `spring` is the only motion curve token (`runtime/tokens.json`); its single evaluator `springResponse` lives in `runtime/draw.js` and is called by the shelf curve card, the preview graph and the runtime feedback helper `limitedSpring`; exits reuse its reverse (`1 - f(t)`) instead of a separate `exitEase`. `scripts/test_anim_curves.cjs` (part of `npm test`) fails on a copied formula, token drift, non-monotonic or rebounding output, timing mismatch or an unknown `gsapEase` string. The former `settleEase` and `waterEase` cubic curves are removed. Animation presets (keyframe/pose sequences, not curves) are registered in `animation-registry.json` with `key / zh / en / api / intro / where / weight / whenToUse / avoid / source / spec`; `plate_stepped_entrance` (底板定格入场) is the title-plate entrance: `PLATE_ENTRANCE` in `runtime/components.js` is the single step table (3 frames on the `tokens.motion.typeFPS` clock, monotonic settle from lower-left with no overshoot into the title, IQD poses stepped, glyph-by-glyph left-anchored reveal); `plateCN` and the shelf 动效 demo both read it, `animation-registry.json` spec mirrors it (including `delay`), and `scripts/test_anim_presets.cjs` fails on table drift, registry mismatch, non-monotonic steps, title collision or re-centred glyph jumps. The shelf lists it in 动效 with a 反向 toggle. `text_stepped_entrance` (文字定格入场) is the companion text preset: `steppedEn` steps the English title through 5 authored poses and `steppedCN` reveals the Chinese title one glyph per frame on the same 12fps clock, with a 4-frame reverse exit (`typeEnterPoses` / `typeExitPoses` in `runtime/typography.js`). `pillessTag` is registered as the `tag` component (a cut-corner text tag without rounded corners). `scripts/test_coverage.cjs` (part of `npm test`) enforces the loop: every runtime function must be registered in a registry or explicitly whitelisted as internal, every runtime module must be bundled, and every token group displayed on the shelf must appear in the generated page (internal repository files are not shown on the page; production-only manifest sections such as `layout` and `geometry` shape tokens are explicitly exempted). `npm run build:preview` regenerates `preview/index.html` (repository) and `preview/preset-picker.html` (selection route); `npm run picker:serve` serves `/` (repository) and `/picker` (picker) with live reload.

| Module | Public API | Responsibility |
|---|---|---|
| geometry.js | drawQuadPlate, QUAD_GEOMETRY | IQD independent four-sided plates |
| typography.js | text, en, small, serifDraw, serifMetrics, steppedCN, steppedEn | Theoryu Editorial vector text |
| icons.js | semantic(name,x,y,size) | Deconstructed semantic glyphs, named keys and legacy IDs |
| brand-backgrounds.js | brandBackground(t,mode,index,waves), brandBackgroundMode(job), brandGrid(t,opts), asciiDeconstructField(), armillaryField(), reelField(), headphoneField() | Semantic scene background fields and grid helper |
| ascii-art.js | ASCII_ART.grid(), measure(), audit(), draw(), probe(), SCENE, LIMITS | ASCII 3D / DECK preset: 3D-ASCII engine + scene, density and self-check analysis |
| armillary.js | ARMILLARY.grid(), draw(), measure(), difference(), probe(), audit(), SCENE, LIMITS | ASCII 3D / ARMILLARY preset: solid triangle-rasterized astrolabe with partial-crop composition |
| reel.js | REEL.grid(), draw(), measure(), difference(), probe(), audit(), SCENE, LIMITS | ASCII 3D / REEL preset: reel-to-reel tape deck with chassis housing and partial-crop composition |
| headphone.js | HEADPHONE.grid(), draw(), measure(), difference(), probe(), audit(), SCENE, LIMITS | ASCII 3D / HEADPHONE preset: minimalist wired over-ear headphone with macro close-ups and orbital rotation |
| ocean.js | oceanRibbon(t,times,poses) | Layered flowing wave field |
| presets.json | backgrounds[], default | Background preset catalog: selection guidance, weight, engine, scene, gate data source for shelf + picker |
| shelf.cjs | buildModel(), buildShelfHtml(), buildAll(), serve() | Auto-collects registry/presets/tokens/assets into the repository site + picker route and serves both hot |
| components.js | plateCN, pillessTag, arrow, grid, swatches, dotWave, background, header | Video-level reusable composition (arrow is an internal helper, retired from the public library; the `tag` role maps to `pillessTag`; `dot_wave` maps to `dotWave`) |
| grammar.js | compare, flowNodes, spriteFrame, morphPolygon | Reusable explanation patterns (spriteFrame / morphPolygon retired from the public library) |
| governance.js | element, motionkitTrace | Component scope and runtime audit |

Background states: ascii-deconstruct, ocean, armillary, reel, headphone. A work chooses ONE state based on the concept and keeps it for the whole duration; brandBackgroundMode(job) resolves it once and throws if chapters mix states. Legacy blueprint, radial, split, spectrum, converge and rebuild are removed.

`ascii-deconstruct` is the ASCII 3D / DECK preset: five floating tarot cards on a 192×104 glyph field, rendered by a software 3D camera (gather/scatter, dolly near/far, fan close/open, every channel a spring step). The shared gate checks field density, loop closure, left-biased composition, zoom/dolly/roll/slide channels, spring shape and 60 Hz continuity; see [ascii-art.md](ascii-art.md).

Semantic icons are registered in [component-registry.json](../component-registry.json). Prefer named keys in chapter `icon` and `semantic(name,x,y,size)`. Numeric IDs 0–14 retain their historical semantic mapping; 1 specifically means Nano Banana. New IDs are appended, never reassigned. Unknown values throw rather than draw an unrelated fallback.

| ID | Key | Meaning |
|---|---|---|
| 0 | image | Image / photograph |
| 1 | nano-banana | Nano Banana tool only |
| 2 | grid | Grid / tiles |
| 3 | palette | Color palette |
| 4 | sequence | Ordered frames / filmstrip |
| 5 | focus | Focus / target |
| 6 | search | Search |
| 7 | split | One input branches into multiple outputs |
| 8 | result | Confirmed result / completion |
| 9 | merge | Multiple inputs converge into one |
| 10 | transform | Change of shape / representation |
| 11 | spectrum | Frequency-bin amplitudes |
| 12 | layers | Stacked visual layers |
| 13 | spatial | Three-dimensional space |
| 14 | output | File export / download |
| 15 | generate | Generic creative generation |
| 16 | decompose | Signal decomposition into component waves |

Select by meaning, not by ornament. If no registered symbol fits, omit it or propose a new semantic key for review. The preview must expose every registered icon; tests verify registry coverage, unique names, legacy aliases, dispatch, and invalid-input rejection.

Lucide may be used as a semantic search aid only. Final icons are standalone deconstructed silhouettes, composed of authored semantic fragments and negative space, with no backing plate. Use the optional fifth argument {surface:'light'} on light surfaces; dark is default. New scene components should compose registered geometry, text, background and glyph APIs. A genuinely new capability may be REVIEW; it must not duplicate an existing role. Register a new component through the onboarding checklist in [governance.md](governance.md#new-component-onboarding) and `scripts/test_component_onboarding.cjs` (npm test): runtime API, registry components + complete library metadata for every role, preview DEMOS demo per component/object role, no retired/alias/API collisions; project-local roles must declare `onboarding:"prototype-only"` or gate.cjs BLOCKs.