# theoryu. Brand System / MotionKit

The local Theo-Motion manifest is the single source of truth. MotionKit is a dynamic-media adapter of the theoryu. identity, not a second theme and not a Persona 3 clone.

Canonical source: brand/theoryu.tokens.json in Theo-Motion.

The four independent pigments are cyan (#42E8FF), cobalt (#245BCF), ultramarine (#2409A8), and frost (#EAF7FF). All other roles, tints, transparencies and gradients must be derived from these anchors. Do not add independent colors.

## Color semantics: area follows role

Hue is not a layout instruction. `brand/theoryu.tokens.json` → `colorSemantics` assigns every color role to one coverage tier, and `node scripts/sync-brand.mjs` emits intent aliases into `brand/theoryu.css`:

| Tier | Roles | Budget | Job |
|---|---|---|---|
| canvas | depth, abyss, dive, work-water, contact-water | ≥ 60% of viewport | Page and full-bleed base; may own the viewport |
| plate | cobalt, cobalt-strong, plate-stock, plate-face, ocean-mid | ≤ 25% combined | Bounded panels, wells, media frames, structure on canvas |
| accent | surface, pale, water, ice, plate-signal, plate-cut, plate-paper, edge-blue, edge-ice, hover-on-depth, heat-surface | ≤ 10% combined; single block ≤ 4% | Selected state, key numbers, badges, rules, hover fills — never a page, chrome, section or card background |
| text | ink, quiet, on-depth, on-depth-quiet, line, line-depth, focus-on-depth, ink-shadow, heat-foreground, heat-muted, heat-border | text / strokes only | Text and rules; on canvas use `on-depth-*`, on light plates use `ink` / `quiet` |

The deep base of theoryu-status is the ultramarine `depth` field (the site's fixed ocean layer), not the light `surface` role: `depth` appears 40 times in the site CSS, while `surface`, `pale`, `ice` and `plate-signal` appear only as badges, rules, selection, hover fills and small buttons. Use the generated aliases instead of picking roles by eye:

`--canvas` (`depth`) · `--canvas-work` (`work-water`) · `--canvas-contact` (`contact-water`) · `--on-canvas` (`on-depth`) · `--on-canvas-quiet` (`on-depth-quiet`) · `--line-canvas` (`line-depth`) · `--accent` (`brand-cyan`) · `--accent-soft` (`pale`) · `--accent-fill` (`surface`)

Enforcement: `sync-brand.mjs` rejects a manifest where any color role is unclassified or `depth` does not own canvas; `scripts/color-audit.cjs` blocks raw accent-role backgrounds and accent fills outside the small-control allowlist (run by `npm test`); `scripts/test_color_coverage.py` verifies the rendered pages (deep canvas ≥ 60%, accent ≤ 10%). Both generated pages use the deep canvas: page body, chrome bar and sections are `--canvas` with `--on-canvas` text; cyan appears only as highlights.

Typography: Theoryu Editorial 400/700. Verify the four committed font assets with python scripts/fetch_brand_fonts.py. No network access is needed. Video text is converted to vector outlines at build time; missing fonts or glyphs are build errors. Video retains 4:3 but follows website type scale, leading, page width and whitespace.

Geometry uses IQD: every independently moving solid layer is its own convex quadrilateral with four vertices. Never stack translated copies. Reuse drawQuadPlate for plates and semantic for badges. Title plates carry their width limit in `geometry.titlePlate` (`maxChars: 5`, `maxWidthRatio: 3`): keep plate width ≤ 3× height and titles at 5 characters or fewer; the runtime and Gate both enforce it.

Background states: ascii-deconstruct (ASCII 3D / DECK — a 3D perspective scene rendered into a 192×104 glyph field: gather/scatter, dolly near/far, fan close/open, all spring-driven) and ocean (layered flowing wave field, for flow/water concepts and as the second general field). One work uses exactly ONE state for its entire duration: the two fields are alternatives, never mixed, never switched mid-loop. The build validator blocks a job whose chapters mix states. Legacy blueprint, radial, split, spectrum, converge and rebuild fields are retired and rejected by the build validator. The background is semantic, not a perpetual wave loop. The approved reference work (`examples/hd2d-texture-pipeline`, 34.82 s, single `ascii-deconstruct` field with its own `wave` poses — sample coordinates for its scene, not defaults to copy) is the baseline for how every rule in this document is applied in practice — see [reference-work.md](reference-work.md).

ASCII is a structural image material, not sparse terminal decoration. The shared implementation uses a 192×104 field, high-density focal structure, layered glyph tones and a seamless 12-second, 10-phase cycle. The density + scene self-check gate is a hard BLOCK for sparse, off-composition, static or hard-cut fields. See docs/ascii-art.md. New scenes reuse the same engine and gate; the density floor, spring contract and brand constraints do not bend.

Icons are deconstructed filled glyph silhouettes with no backing plate (`tokens.icons.construction`); Lucide is a planning aid, not the final asset. Icon entrance uses the micro-motion durations in `tokens.icons.microMotion` (140 / 420 / 560ms). Use website motion tokens: feedback 140ms, quick 190ms, presence 290ms, content 250ms, scene 720ms; settle (.20,.72,.22,1), exit (.45,0,.72,.35), water (.22,.82,.22,1). Spring is local feedback only. The typography scale has 9 levels (`text-hero` … `text-meta`) with two leading values; the section rhythm has 9 steps; both are read from the manifest and rendered in the shelf.

Verify local tokens before production, run plan/code Gate, reuse existing components, then render and inspect. Token compliance is not a substitute for art direction.