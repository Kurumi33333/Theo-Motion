# Visual DNA / theoryu.

MotionKit consumes the same brand identity as https://status.theoryu.me. The website is the only source of truth; brand/theoryu.tokens.json is a generated snapshot.

## Reference work is the practical authority

`examples/hd2d-texture-pipeline` (34.82 s, 6 chapters, WebGL / HD-2D) is the approved reference work. Its grammar is the default visual language for every new work:

- **Arc**: six chapters at 0 / 3.22 / 13.02 / 18.72 / 23.02 / 24.67 s — hook → selection/draft → prompt input → style split → 3D relight → pipeline reveal.
- **Layout**: 960×720 logical canvas, safe margin 48; stage viewport `58,152 844×476 r22`; closing lockup baseline 656; footer rule 677; header/plate chrome from the runtime.
- **Type**: 19px floor; ladder 19–120px; English chapter titles uppercase italic, Chinese titles ≤ 5 chars.
- **Color**: ultramarine depth canvas, cobalt plates, cyan accents, frost text; assets are content, not palette.
- **Background**: one `ascii-deconstruct` field for the whole work, the reference wave poses per chapter.
- **Reveal**: one fixed plate camera baked into six stages, wiped left-to-right by a 1.5px hairline scan, 19px+ stage chip, six progress pips, gentle closing push-in.

`docs/reference-work.md` is the executable specification; `examples/hd2d-texture-pipeline/reference-work.json` and `scripts/test_example_reference.cjs` keep the baseline locked; `templates/` is its minimal starter. A new work must match this grammar (six-axis consistency ≥ 90%) before introducing anything new; the rules below apply on top of it.

| Layer | Contract |
|---|---|
| Color | Four pigments. `depth` owns the page canvas; cyan-family light blues (`surface`, `pale`, `water`, `ice`, `plate-signal`) are accents only. Tiers and coverage budgets live in `brand/theoryu.tokens.json` → `colorSemantics`. |
| Canvas | 960×720 logical; 1920×1440 production; 4:3; 60fps. |
| Typography | Theoryu Editorial 400/700, outlined from website font assets. |
| Layout | Website editorial scale, page grid and whitespace. |
| Geometry | IQD independent quadrilaterals; each moving layer has four vertices and its own shape. |
| Background | Exactly one background preset per work (default `ascii-deconstruct`); never mixed or switched mid-loop. |
| Reference | Match `examples/hd2d-texture-pipeline` on arc, layout, typography, color, motion and reveal grammar before adding anything new (see [reference-work.md](reference-work.md)). |
| 3D / WebGL | Only through project-local `job.vendor` (three.js r147 UMD + GLTFLoader, MIT); original assets stay byte-identical; fixed plate camera, six baked stages; no GLB props or free camera in the reveal. |
| ASCII | Dense 192×104 3D glyph field (ASCII 3D / DECK): gather/scatter, dolly, fan; spring-driven spatial channels; low density, off-composition or hard cuts are BLOCK. |
| Icons | Solid semantic glyphs inside reusable IQD badges. |
| Motion | Website rhythm/easing; stepped type exposure; continuous spatial motion. |

Legacy blueprint, radial, split, spectrum, converge and rebuild backgrounds are retired. Do not reintroduce them through project code or aliases. A work commits to one background state from first frame to last; ascii-deconstruct and ocean are alternatives, not a rotation.

Do not author raw color literals or add independent semantic hues. Area follows role, not hue: ultramarine `depth` is the base (≥60% of a page), and light-blue accent roles stay under 10% — selected states, key numbers, badges, rules and hover fills, never a page, chrome, section or card background. Use the generated intent aliases (`--canvas`, `--on-canvas`, `--on-canvas-quiet`, `--line-canvas`, `--accent`, `--accent-soft`, `--accent-fill`) rather than picking raw roles by eye. Background is a composition field selected by the subject, not a looping ornament. Change scale, direction, negative space and focal position between scenes. One focal concept per beat; geometry is structural, not a sticker. No SaaS card stacks, random particles or repeated spring.