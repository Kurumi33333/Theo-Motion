# Sound design

Every work has sound unless `job.audio` is `"none"`. Sound is sparse, low-key and premium: soft, dark, close to silence between events. The gate (`gate.cjs code`) runs `scripts/sfx.py check`, so a work with a missing or harsh sound design does not build.

Two profiles, chosen with `"profile"` at the top of `audio.json` (default `ambient`):
- **ambient** — the quiet bed under the picture. Equal loudness, sparse, dark, -30 LUFS.
- **impact** — a layered hit mix (combat / action). Raw library layers at absolute gains, stacks of layers under one hit, unfiltered master, about -17.8 LUFS. Used by `projects/combat-hitfeel-v20/`.

## Files
- `PROJECT/audio.json`: cue sheet in UI seconds (`templates/audio.json` is the starter, `examples/hd2d-texture-pipeline/audio.json` the ambient reference, `projects/combat-hitfeel-v20/audio.json` the impact reference). `build.py` copies it next to the html; `render.py` mixes it into the MP4 (`-an` is replaced by an AAC track).
- `assets/sfx/`: the curated sound library, with `catalog.json` (category, style, duration, loudness, brightness, tonality per file). Rebuild after adding files: `python scripts/sfx_library.py build`. `assets/sfx/战斗/README.txt` records the source and licence of the combat pack (Sonniss GDC, royalty-free, no AI/ML training).
- `scripts/sfx.py`: synthesized effects (typewriter, soft taps, dark air, thumps), the mixer, the guards. `python scripts/sfx.py list` lists effect names; `audition` renders every effect once for listening.

## Cue sheet
```
{"cues":[
  {"t":0.08,"sfx":"sample","file":"嗖嗖声/柔和转场音效.mp3","start":0.0,"dur":1.3,"fallback":"intro_swell","gain":0.35},
  {"t":6.17,"sfx":"typing","dur":0.9,"chars":16,"every":2,"gain":0.32},
  {"t":8.35,"sfx":"arrive_shimmer","gain":0.3}],
 "level":{"target_lufs":-30,"ceiling_db":-12}}
```
`sample` slices a library file (`start`, `dur`, optional `hp`, `lp`, `fade_in`, `fade_out`); `fallback` is the synthesized effect used if the file is missing. Synthesized effects: typing, intro_swell, die_roll, ui_open, send_zip, arrive_shimmer, pick_lock, split_whoosh, spark_zip, soft_tap, relight_sweep, swell, scan_tick, clack.

Impact profile example (raw layer, one hit):
```
{"profile":"impact","cues":[
  {"t":19.66,"sfx":"sample","file":"战斗/01_Epic_Impact_021.wav","start":0.0,"dur":1.46,"gain":1.30,
   "allow_dramatic":true,"reason":"combat hit stack"}]}
```

## Profiles
- **ambient**: each cue is equalised to the same perceived loudness before `gain` is applied; samples are high-passed at 90 Hz and given a little room; the master removes below 70 Hz and above 6 kHz.
- **impact**: `sample` cues are raw library slices placed as recorded — no equal-loudness normalisation (gain is the layer's absolute gain in the hit), no high-pass unless the cue sets `hp`, no room, only 2 ms / 40 ms edge fades on the cut. The master applies no band filter (sub-bass and transients stay aligned), only loudness and the limiter. Synthesized effects are placed raw too.

## Impact mixing
A hit is a stack of layers from the 战斗 pack timed around one anchor: `02_Large_Sword_Swing` (-0.26 s), `05_Distorted_Finisher_Boom` (-0.16 s), `03_Sword_Slash_Impact` (-0.14 s), `01_Epic_Impact_021` (-0.09 s), `02/03/04_Epic_Impact_*` (-0.06…-0.01 s), `04_Wood_Post_Impact` (-0.02 s). Later hits add layers (045, 059, 038) over the same anchor; `01_Sword_Sheath_Draw`, `02_Epic_Whoosh`, `03_Charge_Energy_Whoosh`, `05_Heavy_Low_Whoosh` and `06_Short_Snap_Whoosh` / `04_Fast_Swish` bridge the shots. `start` picks the segment inside multi-segment files (04 / 05 / 06 hold several takes) and `dur` is the slice length; copy times and offsets from the delivered master rather than inventing them.

## Library policy
- allowed: 嗖嗖声, 相机, 氛围营造, 自然, 战斗. Usable in a work.
- reserve: 神圣. Kept for future scenes; the gate BLOCKs it (`AUDIO_LIBRARY`).
- excluded: 其他, 城市. Not imported (notification dings, alarms, sirens...).
- A file whose name marks it as dramatic (epic, impact, boom, heavy, finisher, cinematic, charge, slash — Chinese or English) has style `dramatic`; the gate BLOCKs it unless the cue sets `"allow_dramatic": true` **and** a `"reason"`. Bright files (camera shutter) are tamed with `lp` / `hp`; in the impact profile the guard itself is wider (see below).
- Never reference files outside `assets/sfx`; never commit rendered audio (`*.sfx.wav`).

## Where cues go
Place cues from the real timeline. Typing starts when the characters start appearing and ends when the last one lands, one key per `every` characters. A transition cue starts about 0.1 s before the cut; impacts land on the visual frame. Typical set: intro swell, a soft whoosh into each big shot change, a dry tap for a pick/lock, typing only where text is really typed, quiet ticks for stage reveals, a soft landing at the closing lockup. Do not sound every animation.

## Frequency budget (mixer rejects the sheet)
- ambient: non-typing cues at least 0.8 s apart and at most one per 1.5 s over the work; at most 4 cues with gain >= 0.6 in any 10 s; typing passages at least 3 s apart, at most 16 keys and 10 keys/s per passage. Reference work: 19 cues + 2 typing passages in 34.8 s.
- impact: cues within 0.6 s of the previous cue are layers of the same **accent** (one hit stack). At most 16 layers per accent, at most one accent per 1.5 s on average over the work and at most 10 accents in any 10 s; typing rules unchanged. Reference work: 114 layers in 27 accents over 45.8 s.

## Never harsh, shrill or bright
- No bells, dings, chimes, beeps, sparkle, sirens or rising tones in any profile; the tonality guard (narrow sustained peak above 70 dB over the 500-6000 Hz floor; a bell is about 150 dB) always applies.
- ambient: a cue is rejected if its spectral centroid is above 2300 Hz or more than 20% of its energy is above 3 kHz. Build sounds from soft low taps (felt/wood), dark air, low thumps and the warm typewriter key (synthesized: soft finger tup, wooden clack with inharmonic frame modes, dull platen thump, escapement tick, bar-return tk).
- impact: the limits open for transients — centroid up to 9000 Hz and up to 87% of the energy above 3 kHz — so the sword draw (`01_Sword_Sheath_Draw`, ~7.8 kHz) and slash impact pass; hiss, white noise and anything shrill still fail. A cue beyond even those limits needs `"allow_bright": true` with a `"reason"` (same waiver rule as `allow_dramatic`).

## Level (comfort)
- ambient: the mixer sets the whole bed to an integrated -30 LUFS (K-weighted, gated, BS.1770) with a soft look-ahead limiter at -12 dBFS, so the loudest moment is about -22 LUFS momentary. Every cue is scaled to equal K-weighted loudness first (impulsive sounds are not louder than soft ones), faded in over 3 ms (no clicks); the master removes everything below 70 Hz and above 6 kHz.
- impact: profile level is -16.5 LUFS pre-limiter with the ceiling at -0.6 dBFS; dense peaks take about 1.3 LU off at the limiter, so a full hit sheet lands near -17.8 LUFS / -0.6 dBFS (the delivered combat master measures -17.78 LUFS / -0.58 dBFS). The 0.6 s closing fade stays.
- Change the level with `"level"` in audio.json; do not raise cue gains to get loudness.

## Tests
`python scripts/test_sfx.py` (in `npm test`): both budgets, guards (a bell and hiss are rejected in both profiles, the sword draw passes only in impact), waivers need a reason, loudness targets, raw layer levels in impact, library policy, shipped sheets (including the impact reference: -17.8 LUFS, peak at -0.6 dBFS). `scripts/test_repo_hygiene.cjs` and the `.githooks/pre-commit` hook (enable with `npm run setup:hooks`) keep build output, rendered media, personal paths and oversize files out of Git.
