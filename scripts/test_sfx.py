#!/usr/bin/env python3
"""Sound system tests: real-sample-only policy, frequency budget, brightness/tonality guard, loudness target, library policy, shipped cue sheets."""
import json, sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sfx, sfx_library  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ok = []


def check(cond, msg):
    assert cond, msg
    ok.append(msg)


def sample_cue(t, file="嗖嗖声/柔和转场音效.mp3", start=0.0, dur=0.5, gain=0.35, **kw):
    c = {"t": t, "sfx": "sample", "file": file, "start": start, "dur": dur, "gain": gain}
    c.update(kw)
    return c


def test_bell_stereo(dur=1.3):
    t = np.arange(int(dur * sfx.SR)) / sfx.SR
    y = np.sin(2 * np.pi * 1568 * t) * 0.5 * np.exp(-t / 0.9) + np.sin(2 * np.pi * 2349 * t) * 0.2 * np.exp(-t / 0.5)
    return np.stack([y, y], axis=1)


# 0. procedural / synthesized SFX and fallback are strictly forbidden
check(list(sfx.RENDER.keys()) == ["sample"], "RENDER exposes only real library 'sample' cues")
for bad in ("soft_tap", "typing", "intro_swell", "die_roll", "ui_open", "clack"):
    check(any("forbidden" in e for e in sfx.validate([{"t": 1.0, "sfx": bad}], 20)), "procedural sfx '%s' is rejected" % bad)
check(any("fallback" in e for e in sfx.validate([sample_cue(1.0, fallback="intro_swell")], 20)), "synthesized fallback key is rejected")

# 1. frequency budget
dense = [sample_cue(1.0 + i * 0.3) for i in range(6)]
check(any("apart" in e for e in sfx.validate(dense, 20)), "cues closer than 0.8 s are rejected")
check(any("cues/s" in e for e in sfx.validate([sample_cue(i * 1.0) for i in range(20)], 20)), "more than one cue per 1.5 s on average is rejected")
check(not sfx.validate([sample_cue(1.0), sample_cue(4.0)], 20), "a sparse sheet passes")
check(sfx.validate([sample_cue(1.0)], 20, "loud"), "an unknown profile is rejected")

# 1b. impact profile budget: layer stacks count as one accent; layers, accents and bursts stay bounded
def stacked(accents, layers, gap=1.5, step=0.03, at=0.0):
    return [sample_cue(round(at + i * gap + k * step, 3)) for i in range(accents) for k in range(layers)]

hit_sheet = stacked(6, 8)                                             # six hits of eight layers, one every 1.5 s
check(not sfx.validate(hit_sheet, 6 * 1.5 + 1, "impact"), "impact profile accepts eight-layer hit stacks")
check(any("apart" in e for e in sfx.validate(hit_sheet, 6 * 1.5 + 1)), "the same stack is rejected by the ambient budget")
check(any("layers" in e for e in sfx.validate(stacked(1, 17, step=0.02), 20, "impact")), "more than 16 layers in one accent is rejected")
check(any("accents/s" in e for e in sfx.validate(stacked(30, 1, gap=1.0), 30, "impact")), "more than one accent per 1.5 s on average is rejected")
check(any("within 10s" in e for e in sfx.validate(stacked(11, 1, gap=0.85), 34, "impact")), "more than 10 accents within 10 s is rejected")

# 2. brightness and tonality guard: a bell and white noise must be rejected
orig_sample = sfx.RENDER["sample"]
orig_layer = sfx.layer_slice
sfx.RENDER["sample"] = lambda rng, c: test_bell_stereo()
a = []; sfx.mix([sample_cue(0.2)], 2.0, audit=a)
check(any("bell" in e for e in a), "a ding / bell is rejected by the tonality guard")
sfx.RENDER["sample"] = lambda rng, c: np.repeat((np.random.default_rng(1).standard_normal(48000) * 0.3)[:, None], 2, axis=1)
a = []; sfx.mix([sample_cue(0.2)], 2.0, audit=a)
check(any("bright" in e for e in a), "hissy / bright noise is rejected by the brightness guard")
a = []; sfx.mix([sample_cue(0.2, allow_bright=True)], 2.0, audit=a)
check(any("bright" in e for e in a), "allow_bright without a reason does not waive the guard")
a = []; sfx.mix([sample_cue(0.2, allow_bright=True, reason="test hiss")], 2.0, audit=a)
check(not a, "allow_bright with a reason waives the guard")
sfx.RENDER["sample"] = orig_sample
a = []; sfx.mix([sample_cue(0.2), sample_cue(2.0, file="嗖嗖声/呼啸风声 01.wav", dur=0.9)], 4.0, audit=a)
check(not a, "soft real library samples pass the guards")

# impact profile: a blade shing passes its wider brightness limits, hiss and a bell still do not
sword = [{"t": 0.2, "sfx": "sample", "file": "战斗/01_Sword_Sheath_Draw.wav", "start": 0.0, "dur": 0.6, "gain": 0.3, "allow_dramatic": True, "reason": "test"}]
a = []; sfx.mix(sword, 2.0, audit=a, profile="impact")
check(not a, "impact profile accepts the sword draw (centroid ~7.8 kHz) without a waiver")
a = []; sfx.mix(sword, 2.0, audit=a)
check(any("bright" in e for e in a), "the ambient guard still rejects the sword draw")
sfx.layer_slice = lambda c: test_bell_stereo()
a = []; sfx.mix([sample_cue(0.2)], 2.0, audit=a, profile="impact")
check(any("bell" in e for e in a), "impact profile still rejects a bell")
sfx.layer_slice = orig_layer

# 3. loudness target
cues = json.loads((ROOT / "examples/hd2d-texture-pipeline/audio.json").read_text(encoding="utf-8"))["cues"]
out = sfx.mix(cues, 34.83)
l = sfx.lufs(out)
check(abs(l - sfx.LEVEL["target_lufs"]) < 1.0, "integrated loudness lands on the target (%.1f LUFS)" % l)
check(20 * np.log10(np.max(np.abs(out))) <= sfx.LEVEL["ceiling_db"] + 0.3, "peak stays under the ceiling")

# 3b. impact profile: raw layer gains (no equal loudness), hot master, unfiltered spectrum
two = [{"t": 0.1, "sfx": "sample", "file": "战斗/01_Epic_Impact_021.wav", "start": 0.0, "dur": 1.5, "gain": 1.0, "allow_dramatic": True, "reason": "test"},
       {"t": 3.1, "sfx": "sample", "file": "战斗/03_Sword_Slash_Impact.wav", "start": 0.0, "dur": 1.0, "gain": 1.0, "allow_dramatic": True, "reason": "test"}]
imp = sfx.mix(two, 5.0, profile="impact", level={"target_lufs": -18.0, "ceiling_db": -0.5})
amb = sfx.mix(two, 5.0)
def kw(x, a, b):
    s = x[int(a * sfx.SR): int(b * sfx.SR)].mean(axis=1)
    return 10 * np.log10(float(np.mean(sfx.k_weight(s) ** 2)) + 1e-12)
gap_imp = kw(imp, 3.1, 4.1) - kw(imp, 0.1, 1.6)      # slash impact (bright, loud) vs epic impact 021 (sub-bass, quiet)
gap_amb = kw(amb, 3.1, 4.1) - kw(amb, 0.1, 1.6)
check(gap_imp > 4.0 and abs(gap_amb) < 2.0, "impact keeps raw layer levels (%.1f dB apart); ambient equalises them (%.1f dB)" % (gap_imp, gap_amb))

# 4. library policy
cat = sfx_library.load_catalog()
check(cat and cat["files"], "assets/sfx/catalog.json exists and lists files")
pol = cat["policy"]
for rel, info in cat["files"].items():
    assert info["category"] in pol["allowed"] + pol["reserve"], rel
    assert (ROOT / "assets/sfx" / rel).is_file(), "catalog entry without file: " + rel
    assert Path(rel).suffix.lower() in sfx_library.AUDIO_EXT, "unsupported extension: " + rel
files = {p.relative_to(ROOT / "assets/sfx").as_posix() for p in (ROOT / "assets/sfx").rglob("*") if p.is_file() and p.suffix.lower() in sfx_library.AUDIO_EXT}
check(files == set(cat["files"]), "every library file is in the catalog and vice versa (run: python scripts/sfx_library.py build)")
reserve = next(r for r, i in cat["files"].items() if i["category"] in pol["reserve"])
check(sfx_library.check_cue({"file": reserve}, cat), "a reserved-category file is rejected")
dramatic = next(r for r, i in cat["files"].items() if i["style"] == "dramatic" and i["category"] in pol["allowed"])
check(sfx_library.check_cue({"file": dramatic}, cat), "a dramatic sound needs allow_dramatic")
check(sfx_library.check_cue({"file": dramatic, "allow_dramatic": True}, cat), "allow_dramatic without a reason is rejected")
check(not sfx_library.check_cue({"file": dramatic, "allow_dramatic": True, "reason": "combat hit stack"}, cat), "a dramatic sound passes with allow_dramatic and a reason")
check(sfx_library.check_cue({"file": "其他/火警警报.mp3"}, cat), "a file outside the catalog (excluded category) is rejected")
soft = next(r for r, i in cat["files"].items() if i["style"] == "soft")
check(not sfx_library.check_cue({"file": soft}, cat), "a soft allowed sound passes")
check("战斗" in pol["allowed"] and any(r.startswith("战斗/") for r in cat["files"]), "the 战斗 category is allowed and catalogued")

# 5. shipped cue sheets pass the full check (all real samples, zero procedural sfx)
for sheet, dur in (("examples/hd2d-texture-pipeline/audio.json", 34.83), ("templates/audio.json", 9.6), ("projects/combat-hitfeel-v20/audio.json", 45.8), ("projects/pp-video4/audio.json", 34.0)):
    iss = sfx.check_sheet(ROOT / sheet, dur)
    check(not iss, "%s passes the sound check %s" % (sheet, iss))

# 6. the impact reference work lands on the delivered master: about -17.8 LUFS, peaks at -0.6 dBFS
sheet = json.loads((ROOT / "projects/combat-hitfeel-v20/audio.json").read_text(encoding="utf-8"))
out = sfx.mix(sheet["cues"], 45.8, profile=sheet.get("profile", "ambient"), level=sheet.get("level"))
l = sfx.lufs(out)
check(abs(l - (-17.8)) < 0.5, "impact reference mix lands on the master loudness (%.1f LUFS)" % l)
check(20 * np.log10(np.max(np.abs(out))) <= -0.6 + 0.2, "impact reference peaks at the ceiling")

print("PASS sound system (%d checks)" % len(ok))
