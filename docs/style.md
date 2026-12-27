# Visual DNA / theoryu.

MotionKit consumes the same brand identity as https://status.theoryu.me. The website is the only source of truth; brand/theoryu.tokens.json is a generated snapshot.

## Reference work is the quality benchmark

`examples/hd2d-texture-pipeline` (34.82 s, 6 chapters, WebGL / HD-2D) is the approved reference work: a production-quality sample and the quality benchmark every new work is reviewed against. It is NOT a structural template. Separate what transfers from what belongs to its topic:

- **Transferable visual grammar (every work)**: 960x720 logical canvas, safe margin 48; the canvas is the stage - elements draw directly on the canvas over the ASCII background, never inside an opaque full-bleed rect/clip container; an opaque plate is only for a beat that genuinely shows a full-frame image (the reference uses `58,152 844x476 r22` in its reveal beat); closing lockup baseline 656; no bottom progress bar or footer strip; zero header/footer chrome (no top-left chapter title or number, no top-right jumping icon, no bottom bar); ASCII backgrounds attenuated with a stage-color scrim (`alpha 0.48`) for foreground legibility; 19px floor and the brand type ladder; four-pigment roles with ultramarine `depth` canvas, cobalt plates, cyan accents, frost text; one background preset per work chosen from the catalog; stepped type + spring spatial motion; restraint (one closing lockup, no filler captions, no micro annotations); at least one full-screen subject + oversized hero-type highlight shot.
- **Not transferable (that work's own choices)**: its 6 chapters, 34.82 s and chapter starts; its chapter names and beat functions (gacha, prompt input, style split, 3D relight); `promptInput` / `dotWave` usage; the 3D-icon highlight shots; the six-stage tile-pipeline reveal with its scanline/pips; its assets and vendor. Another topic may reuse a component only when `whenToUse` matches its own subject.

`docs/reference-work.md` is the executable standard; `examples/hd2d-texture-pipeline/reference-work.json` and `scripts/test_example_reference.cjs` lock that example's own baseline; `templates/` is a neutral, topic-agnostic starter (3 chapters, 9.6 s) that carries the shared grammar and is tested not to clone the reference arc. Do not copy the example project to start a new work.

| Layer | Contract |
|---|---|
| Color | Four pigments. `depth` owns the page canvas; cyan-family light blues (`surface`, `pale`, `water`, `ice`, `plate-signal`) are accents only. Tiers and coverage budgets live in `brand/theoryu.tokens.json` → `colorSemantics`. |
| Canvas | 960×720 logical; 1920×1440 production; 4:3; 60fps. |
| Typography | Theoryu Editorial 400/700, outlined from website font assets. |
| Layout | Website editorial scale, page grid and whitespace. |
| Background | Exactly one background preset per work (default `ascii-deconstruct`); never mixed or switched mid-loop. |
| Reference | Use `examples/hd2d-texture-pipeline` as the quality benchmark (hierarchy, restraint, semantic motion, layout discipline); never copy its chapter arc, timings or topic components (see [reference-work.md](reference-work.md)). |
| 3D / WebGL | Only through project-local `job.vendor` (three.js r147 UMD + GLTFLoader, MIT); original assets stay byte-identical; fixed plate camera and baked stages (stage count follows the work's pipeline); no GLB props or free camera in the reveal. |
| ASCII | Dense 192×104 3D glyph field (ASCII 3D / DECK): gather/scatter, dolly, fan; spring-driven spatial channels; low density, off-composition or hard cuts are BLOCK. |
| Icons | Solid semantic glyphs inside reusable IQD badges. |
| Motion | Website rhythm/easing; stepped type exposure; continuous spatial motion. |

Legacy blueprint, radial, split, spectrum, converge and rebuild backgrounds are retired. Do not reintroduce them through project code or aliases. A work commits to one background state from first frame to last; ascii-deconstruct and ocean are alternatives, not a rotation.

Do not author raw color literals or add independent semantic hues. Area follows role, not hue: ultramarine `depth` is the base (≥60% of a page), and light-blue accent roles stay under 10% — selected states, key numbers, badges, rules and hover fills, never a page, chrome, section or card background. Use the generated intent aliases (`--canvas`, `--on-canvas`, `--on-canvas-quiet`, `--line-canvas`, `--accent`, `--accent-soft`, `--accent-fill`) rather than picking raw roles by eye. Background is a composition field selected by the subject, not a looping ornament. Change scale, direction, negative space and focal position between scenes. One focal concept per beat; geometry is structural, not a sticker. No SaaS card stacks, random particles or repeated spring.