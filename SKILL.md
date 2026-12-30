---
name: motionkit
description: Create consistent MG educational videos and technical explainers on the theoryu. brand system with reusable motion components, ASCII 3D backgrounds, hard density and self-check gates, and deterministic HTML-to-MP4 export.
compatibility: Node 18+, npm, Python 3.10+, Playwright Chromium, Pillow, fontTools[woff], FFmpeg and ffprobe. Fonts are vendored.
metadata:
  version: "1.42.0"
  author: "theo"
---
# theoryu. motion

Executable production system, not a style prompt. Visual authority: `brand/theoryu.tokens.json`. Never invent a per-video color, type, geometry or motion theme. Full rules: [docs/constraints.md](docs/constraints.md) (read when a gate fails). Specs: `docs/brand-system.md`, `style.md`, `library.md`, `ascii-art.md`, `reference-work.md`, `qa.md`.

**Quality benchmark:** `examples/hd2d-texture-pipeline/` (34.82 s, 6 chapters). Borrow its visual grammar (layout, type ladder, color roles, motion, direct-on-canvas restraint); never copy its topic, chapter count, timings or components. Never edit it to make another work pass.

## Hard rules (the ones agents break)
1. **Ask the background first.** No `preset-selection.json` → run `npm run picker:serve`, give the user `http://127.0.0.1:4780/picker`, stop and wait for the file, then set `job.json.background` to its `preset`. If the user is talking to you they are interactive; never decide otherwise. Only if they say "you pick" (or a batch run) may you choose from `runtime/presets.json` (`bestFor`/`avoid`; default `ascii-deconstruct`) and pass `--user-unavailable` to gate. One preset per work, never mixed.
2. **New works go in `projects/<name>/`.** Never create or edit anything under `examples/` (gate BLOCKs `PROJECT_LOCATION`). Start from `templates/` (neutral starter), not from the example.
3. **Outputs are one folder per project**: `output/<name>/` holds that work's html, mp4, `.gate.json` and `.storyboard.jpg`; never write files flat into `output/` (build/render refuse it). **Scratch files** (screenshots, probe scripts, logs, backups) go only in `output/_scratch/<task>/`. Delete it before the final report. Nothing in the repo root.
4. Use only registered components/icons from `component-registry.json`; new ones must declare `onboarding:"prototype-only"`. No raw Canvas APIs in 2D content.
5. **Zero frame chrome (no header, no footer/progress bar, no header icon, no chapter number).** Never draw a bottom progress bar, playback scrubber, or footer rule (`PROGRESS_BAR_FORBIDDEN` blocks `t/D` bars and bottom chrome lines/rects at `y>=650`). Never set `chapter.icon` in `job.json` (`HEADER_ICON_FORBIDDEN` blocks it; set `null` or omit). The runtime draws no top-left chapter title, no chapter index number, no top-right icon, and no bottom bar — the entire 960×720 canvas belongs to foreground content over the attenuated ASCII 3D background (`alpha 0.48` stage-color scrim).
6. Do not fake measured data or claim unverified QA.

## Workflow
1. `pip install -r requirements.txt`, `npm install`, `npm run setup:browser`, `npm test`.
2. Shape the arc from the topic (as many chapters as it needs; result first, then mechanism, close on one lockup). Canvas is the stage: draw directly over the background, no opaque full-bleed containers. Safe margin 48, closing lockup baseline 656, type floor 19px, <=72 chars in <=10 runs per frame, four brand pigments only. Image quality rules (gate-enforced where marked):
   - **Background must move between shots.** Give every chapter its own `wave` pose in job.json; adjacent poses must differ by >=160 on wave[0..3] (`WAVE_POSE_DELTA`; reference work 229-629; the template's values are a sample, not defaults). Camera moves come from poses: dolly (size), roll, shift. Do not copy one pose to every chapter.
   - **At least one text close-up shot** (`TEXT_CLOSEUP`, `TEXT_CLOSEUP_ICON`): a full-screen typographic beat with `text()` size >=96, staggered entrance and exit, push-in, **and a 3D icon beside the hero word**, placed left of the word at about 34-48 radius, not huge: `solid3d(kind,cx,cy,radius,rxDeg,ryDeg,rzDeg,lit,{t,start,end,from}) (angles in degrees, e.g. 22, -28 + t*24, 6 — never radians)` (12 kinds, hard 3-tier brand lighting, blocks split apart and linked by aqua lines; the 9th argument is the reference's entrance, a tumble with two-hop bounce, spring spread and lock pop, and its exit, extra rotation and blocks flying apart; `SOLID3D_MOTION` blocks a call without it). Pick the kind by meaning: crystal concept, cube unit, die random/pick, core split/fan-out, stack layers, pyramid hierarchy, cylinder data, sphere whole, ring loop, arrow direction, gem value, voxels pixels. Order: icon enters first, the prefix word exits first, the hero word second, the icon last.
   - A zoom into detail uses a magnifier lens (real clip + rim/handle); a snap uses spring settle + aligned guide flash, not a bare scale change.
   - **Several beats per chapter**: change the main subject roughly every 3-5 s with a bridging motion (fly-in, split, wipe), not one static diagram per chapter. Motion must carry the meaning; show a fact once, caption only the closing lockup.
   - Prefer registered components over a custom diagram when the topic matches their `whenToUse`; a prototype-only element is the exception.
3. Before authoring read the pitfall list in [docs/constraints.md](docs/constraints.md) (draw only inside `element()`, no runtime-global names, titles <=5 zh / 16 chars, 72 chars per frame, no `≠`-style symbols). Declare every element in `component-plan.json`; run `node scripts/gate.cjs plan PROJECT`, author `content.js`, then `node scripts/gate.cjs code PROJECT`.
4. Build: `python scripts/build.py PROJECT` (writes `output/<name>/<name>.html`); check: `python scripts/render.py output/<name>/<name>.html --check-only` (writes `output/<name>/<name>.mp4` beside it). Inspect first/last frames and every chapter boundary. Fix project content, never locked brand tokens or built HTML.
5. **Sound is part of every work** (gate `AUDIO_MISSING` blocks a work without `PROJECT/audio.json`, unless `job.audio` is `"none"`). Start from `templates/audio.json`, time the cues to your real shots, read [docs/sound.md](docs/sound.md). Default profile `ambient`: sparse (cues >=0.8 s apart, about one per 1.5 s), soft and dark (no bells, dings, beeps or sparkle; the mixer rejects bright and tonal sounds), **procedural / synthesized / AI-generated SFX are strictly forbidden** (every cue must be `"sfx": "sample"` from real recorded files in `assets/sfx`, list via `python scripts/sfx.py list`, no `fallback`; allowed: 嗖嗖声 相机 氛围营造 自然 战斗 交互; 神圣 reserved; dramatic files need `allow_dramatic` + `reason`, bright waivers `allow_bright` + `reason`). Level is fixed at -30 LUFS, peak -12 dBFS. A work whose subject is a layered hit / impact sound sets `"profile": "impact"`: raw library layers at absolute gains, up to 16 layers per accent (cues within 0.6 s), one accent per 1.5 s on average, master near -17.8 LUFS / -0.6 dBFS; follow `projects/combat-hitfeel-v20/audio.json`. Build copies audio.json next to the html and render muxes it into the MP4.
6. Export MP4 only when requested (same command without `--check-only`).

## Maintaining the repo
Editing `runtime/`, `scripts/`, `brand/` or presets: bump version, `npm run relock`, `npm run build:preview`, `npm run picker`, `npm test`. Never hand-edit lock hashes or `preview/*.html`. Details in [docs/constraints.md](docs/constraints.md).

## Output
Playable HTML, project source and storyboard; MP4 on request. Report actual checks and limitations.

## Product & UI Demo Architecture (`ui_surface` + `ui_cursor`)
- **Two-layer separation**: keep TheoryU brand tokens (`TOKENS.colors`, `Fusion Pixel`, `solid3d`, `ascii-deconstruct`) on the **outer stage and intro/outro beats**, while rendering authentic software/app interfaces inside `uiSurface(x, y, w, h, {theme:'dark'|'light'}, ui => ...)` (role `ui_surface`). Never force brand ultramarine `#0C1A4B` or 19px pixel text onto a realistic product UI, and never wrap it in macOS/OS desktop chrome.
- **Prefer real HTML/CSS/SVG (`uiDomStage` + `uiDomCursor`) for realistic software UI**: mount real DOM/CSS/SVG over the `<canvas>` stage with `uiDomStage(id, {theme, html, css}, api => ...)` and float crisp SVG pointers with `uiDomCursor(id, t, keyframes)`. Use Canvas `uiSurface` only for lightweight schematic UI.
- **Anti-AI-slop product UI rules (mandatory)**:
  1. **One protagonist per beat + camera framing (`api.focus(cx, cy, zoom)`)**: never dump sidebar + toolbar + inspector + status pills + export bar all at 1:1 on one static dashboard screen; push in for close-ups on the active action (drag, click, scrub) and pull back for the reveal.
  2. **Restrained real-software copy**: ban marketing/AI-slop badges (`✦ 一键生成`, `比例误差 0 px`, `像素对齐`, `比例锁定`) and loud neon green/blue block buttons; use real filenames (`knight_v2.ase`), hairline SVG tool icons, subtle selection states, and generous whitespace.
  3. **Critically-damped spring virtual camera + clustered zooms**: drive `api.focus(cx, cy, zoom)` with a deterministic 120Hz critically-damped spring (`zeta = 1.0`, zero overshoot, `wPos ≈ 8.4`, `wZoom ≈ 7.6`) in logarithmic zoom space (`ln(zoom)`) for $C^\infty$ velocity continuity—never piecewise start-stop keyframes or continuous micro-zoom drift during holds. Cluster closely related toolbar actions into **one continuous zoom** (lead-in ~0.35s before click, rock-steady hold, airy release to `1.00x`). Note: `clamp(x)` in runtime is 1-arg `[0,1]`, so bound timeline `t` with `Math.max(0, Math.min(D, t))`. Keep cursor travel crisp via `uiDomCursor` asymmetric fast-attack curves and keep 4-step demos to 12–15s.
  4. **Restrained cursor physics**: `uiDomCursor` enforces `0°` tilt on short moves (`<= 220px`), `<= 4°` lean on long moves, `0.88x` click press + `2px` dip, and subtle `0.28` ring opacity — with zero macOS window chrome.

## Product & UI Demo Interaction (`ui_cursor`)
- For software or product demos, reuse `uiCursor(t, keyframes)`, `uiClick(t, at)` and `uiDrag(t, from, to, start, dur)` from `runtime/components.js` (role `ui_cursor`). Follow **hand-first state changes**: the brand-native vector cursor arrives, hesitates, clicks or drags, and only then does the target button, drop zone, slider or preview react — keeping pure TheoryU brand visuals with zero external OS chrome.

## Real-Asset Pipeline & UI Director Rules (v1.42.0)
- **特写与动作的因果铁律 (`CLICK_CAUSAL_WINDOW`)**：镜头推近到控件后必须立刻触发点击并完成状态变化（例如抽屉关闭、按钮触发），状态落地后再拉远；严禁“特写到位干等”或“镜头缩回全景后才执行动作”（要求 `zoomInEnd <= clickT <= zoomOutStart`）。
- **多实例“2 + N 瀑布流”节奏法则**：同构操作（如 5 次换皮、批量资产生成）只完整演示前 2 次“特写打字 → 点击 → `dotWave` 加载”，剩余项直接在全景下用错峰 `dotWave` 并发完成，避免机械重复凑时长。
- **移动端可读性与仿真 UI 比例**：算法拆解帧对比优先使用 `2×N` / `3×N` 网格放大单帧面积，不要挤成单行细条；仿真 UI 按钮严格 `fit-content` + 紧凑高度（`28–32px`），禁止拉成通栏长条；外阴影柔化收敛，避免被舞台边缘裁切。
- **管线资产一贯性**：像素化/降色步骤之后的章节（如循环帧检测、最终交付）必须严格使用该阶段产出的真实像素化透明帧，禁止混用前一阶段的未像素化抠图素材；透明序列帧须通过 `chroma_key_safe.py` 与 `ALPHA_FRAME_FLICKER`（单帧相对中位数掉帧不得超过 15%）。
- **时间轴停泊与双时钟规范**：当用时间映射（`mapOrigTime`）停泊主时间轴去驱动独立章节时，所有局部组件（如 `dotWave`、光标、镜头）必须显式传入真实播放时间 `tRaw`，避免误读停泊后的 `t` 导致加载动画卡死。
- **官方品牌尾帧与全段零报错巡检**：品牌尾帧与侧边栏优先接入真实官方 Logo 与 `brandLockup`（`BRAND_LOGO_PLACEHOLDER` 提醒单字母占位块）；构建后用 `node scripts/playwright_smoke.cjs <output.html>` 巡检全时间轴零 `pageerror`。
