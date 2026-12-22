# Sound design

Every work has sound unless `job.audio` is `"none"`. Sound is sparse, low-key and premium: soft, dark, close to silence between events. The gate (`gate.cjs code`) runs `scripts/sfx.py check`, so a work with a missing or harsh sound design does not build.

## Files
- `PROJECT/audio.json`: cue sheet in UI seconds (`templates/audio.json` is the starter, `examples/hd2d-texture-pipeline/audio.json` the reference). `build.py` copies it next to the html; `render.py` mixes it into the MP4 (`-an` is replaced by an AAC track).
- `assets/sfx/`: the curated sound library, with `catalog.json` (category, style, duration, loudness, brightness, tonality per file). Rebuild after adding files: `python scripts/sfx_library.py build`.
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

## Library policy
- allowed: 嗖嗖声, 相机, 氛围营造, 自然. Usable in a work.
- reserve: 神圣. Kept for future scenes; the gate BLOCKs it (`AUDIO_LIBRARY`).
- excluded: 其他, 城市. Not imported (notification dings, alarms, sirens...).
- A file whose name is dramatic (epic, horror, alarm, heavy hit...) has style `dramatic`; the gate BLOCKs it unless the cue sets `allow_dramatic` with a reason. Bright files (camera shutter) are tamed with `lp` / `hp`.
- Never reference files outside `assets/sfx`; never commit rendered audio (`*.sfx.wav`).

## Where cues go
Place cues from the real timeline. Typing starts when the characters start appearing and ends when the last one lands, one key per `every` characters. A transition cue starts about 0.1 s before the cut; impacts land on the visual frame. Typical set: intro swell, a soft whoosh into each big shot change, a dry tap for a pick/lock, typing only where text is really typed, quiet ticks for stage reveals, a soft landing at the closing lockup. Do not sound every animation.

## Frequency budget (mixer rejects the sheet)
Non-typing cues at least 0.8 s apart and at most one per 1.5 s over the work; at most 4 cues with gain >= 0.6 in any 10 s; typing passages at least 3 s apart, at most 16 keys and 10 keys/s per passage. Reference work: 19 cues + 2 typing passages in 34.8 s.

## Never harsh, shrill or bright
- A cue is rejected if its spectral centroid is above 2300 Hz, if more than 20% of its energy is above 3 kHz, or if it has a narrow sustained peak (tonal peak above 70 dB over the 500-6000 Hz floor; a bell is about 150 dB). No bells, dings, chimes, beeps, sparkle, sirens or rising tones.
- Build sounds from soft low taps (felt/wood), dark air, low thumps and the warm typewriter key (synthesized: soft finger tup, wooden clack with inharmonic frame modes, dull platen thump, escapement tick, bar-return tk).

## Level (comfort)
The mixer sets the whole bed to an integrated -30 LUFS (K-weighted, gated, BS.1770) with a soft look-ahead limiter at -12 dBFS, so the loudest moment is about -22 LUFS momentary. Every cue is scaled to equal K-weighted loudness first (impulsive sounds are not louder than soft ones), faded in over 3 ms (no clicks); the master removes everything below 70 Hz and above 6 kHz. Change the level with `"level"` in audio.json; do not raise cue gains.

## Tests
`python scripts/test_sfx.py` (in `npm test`): budget, guards (a bell and hiss are rejected), loudness target, library policy, shipped sheets. `scripts/test_repo_hygiene.cjs` and the `.githooks/pre-commit` hook (enable with `npm run setup:hooks`) keep build output, rendered media, personal paths and oversize files out of Git.
