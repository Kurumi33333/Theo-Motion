#!/usr/bin/env python3
"""Sound system tests: frequency budget, brightness/tonality guard, loudness target, library policy, shipped cue sheets."""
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


# 1. frequency budget
dense = [{"t": 1.0 + i * 0.3, "sfx": "soft_tap"} for i in range(6)]
check(any("apart" in e for e in sfx.validate(dense, 20)), "cues closer than 0.8 s are rejected")
check(any("cues/s" in e for e in sfx.validate([{"t": i * 1.0, "sfx": "soft_tap"} for i in range(20)], 20)), "more than one cue per 1.5 s on average is rejected")
check(any("keys" in e for e in sfx.validate([{"t": 1, "sfx": "typing", "dur": 1.0, "chars": 40, "every": 1}], 20)), "a typing passage over 16 keys / 10 keys per s is rejected")
check(not sfx.validate([{"t": 1, "sfx": "soft_tap"}, {"t": 4, "sfx": "soft_tap"}], 20), "a sparse sheet passes")

# 2. brightness and tonality guard: a bell and white noise must be rejected
orig = sfx.RENDER["soft_tap"]
sfx.RENDER["soft_tap"] = lambda rng, c: sfx.stereo(sfx.bell([(1568, .5, .9), (2349, .2, .5)], 1.3), 0)
a = []; sfx.mix([{"t": 0.2, "sfx": "soft_tap"}], 2.0, audit=a)
check(any("bell" in e for e in a), "a ding / bell is rejected by the tonality guard")
sfx.RENDER["soft_tap"] = lambda rng, c: sfx.stereo(np.random.default_rng(1).standard_normal(48000) * 0.3, 0)
a = []; sfx.mix([{"t": 0.2, "sfx": "soft_tap"}], 2.0, audit=a)
check(any("bright" in e for e in a), "hissy / bright noise is rejected by the brightness guard")
sfx.RENDER["soft_tap"] = orig
a = []; sfx.mix([{"t": 0.2, "sfx": "soft_tap"}, {"t": 2.0, "sfx": "typing", "dur": 0.9, "chars": 16, "every": 2}], 4.0, audit=a)
check(not a, "the shipped soft tap and typewriter pass the guards")

# 3. loudness target
cues = json.loads((ROOT / "examples/hd2d-texture-pipeline/audio.json").read_text(encoding="utf-8"))["cues"]
out = sfx.mix(cues, 34.83)
l = sfx.lufs(out)
check(abs(l - sfx.LEVEL["target_lufs"]) < 1.0, "integrated loudness lands on the target (%.1f LUFS)" % l)
check(20 * np.log10(np.max(np.abs(out))) <= sfx.LEVEL["ceiling_db"] + 0.3, "peak stays under the ceiling")

# 4. library policy
cat = sfx_library.load_catalog()
check(cat and cat["files"], "assets/sfx/catalog.json exists and lists files")
pol = cat["policy"]
for rel, info in cat["files"].items():
    check(info["category"] in pol["allowed"] + pol["reserve"], "%s sits in a known category" % rel) if False else None
    assert info["category"] in pol["allowed"] + pol["reserve"], rel
    assert (ROOT / "assets/sfx" / rel).is_file(), "catalog entry without file: " + rel
    assert Path(rel).suffix.lower() in sfx_library.AUDIO_EXT, "unsupported extension: " + rel
files = {p.relative_to(ROOT / "assets/sfx").as_posix() for p in (ROOT / "assets/sfx").rglob("*") if p.is_file() and p.suffix.lower() in sfx_library.AUDIO_EXT}
check(files == set(cat["files"]), "every library file is in the catalog and vice versa (run: python scripts/sfx_library.py build)")
reserve = next(r for r, i in cat["files"].items() if i["category"] in pol["reserve"])
check(sfx_library.check_cue({"file": reserve}, cat), "a reserved-category file is rejected")
dramatic = next(r for r, i in cat["files"].items() if i["style"] == "dramatic" and i["category"] in pol["allowed"])
check(sfx_library.check_cue({"file": dramatic}, cat) and not sfx_library.check_cue({"file": dramatic, "allow_dramatic": True}, cat), "a dramatic sound needs an explicit allow_dramatic")
check(sfx_library.check_cue({"file": "其他/火警警报.mp3"}, cat), "a file outside the catalog (excluded category) is rejected")
soft = next(r for r, i in cat["files"].items() if i["style"] == "soft")
check(not sfx_library.check_cue({"file": soft}, cat), "a soft allowed sound passes")

# 5. shipped cue sheets pass the full check
for sheet, dur in (("examples/hd2d-texture-pipeline/audio.json", 34.83), ("templates/audio.json", 9.6)):
    iss = sfx.check_sheet(ROOT / sheet, dur)
    check(not iss, "%s passes the sound check %s" % (sheet, iss))

print("PASS sound system (%d checks)" % len(ok))
