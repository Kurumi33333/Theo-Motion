#!/usr/bin/env python3
"""Sound library catalog: scans assets/sfx and writes assets/sfx/catalog.json (category policy + per-file metrics).

  python scripts/sfx_library.py build     # (re)build the catalog
  python scripts/sfx_library.py list      # print files with category, style and metrics

Policy (decided with the owner of the library):
  allowed   usable in a work                           嗖嗖声 相机 氛围营造 自然 战斗 交互
  reserve   kept for future scenes, gate BLOCKs use     神圣
  excluded  not imported (siren/alarm/notification/...) 其他 城市
A file whose name marks it as dramatic (epic, horror, alarm, heavy hits... in Chinese or English) is style "dramatic":
the gate BLOCKs it unless the cue sets "allow_dramatic": true together with a "reason", because the house style is restrained.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sfx  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
LIB = ROOT / "assets/sfx"
POLICY = {"allowed": ["嗖嗖声", "相机", "氛围营造", "自然", "战斗", "交互"], "reserve": ["神圣"], "excluded": ["其他", "城市"]}
DRAMATIC = ["史诗", "惊悚", "恐怖", "暗黑", "紧张", "悬疑", "重压", "轰鸣", "撞击", "雷鸣", "激光", "警", "野火", "直升机", "飞机", "火箭", "心跳", "重低音", "高能", "戏剧", "呼啸撞击"]
DRAMATIC_EN = ["epic", "impact", "boom", "heavy", "finisher", "cinematic", "charge", "slash"]   # matched case-insensitively (战斗 library)
AUDIO_EXT = {".wav", ".mp3", ".m4a", ".ogg", ".flac"}


def decode(path, seconds=20):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-t", str(seconds), "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(sfx.SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True).stdout.strip()
    return round(float(out), 2) if out else 0.0


def metrics(path):
    x = decode(path)
    x = sfx.sos_filter(x[:, 0], "hp", 90, 2)[:, None] if False else x
    mono = np.stack([sfx.sos_filter(x[:, k], "hp", 90, 2) for k in range(2)], axis=1)
    cen, hi = sfx.brightness(mono)
    return {"peak": round(float(np.max(np.abs(x))), 3), "lufs": round(sfx.lufs(x), 1), "centroid_hz": round(cen), "above_3k": round(hi, 3), "tonal_db": round(sfx.tonality_db(mono), 1)}


def style_of(name):
    low = name.lower()
    if any(w in name for w in DRAMATIC) or any(w in low for w in DRAMATIC_EN):
        return "dramatic"
    if "柔和" in name:
        return "soft"
    return "neutral"


def build():
    files = {}
    for cat_dir in sorted(p for p in LIB.iterdir() if p.is_dir()):
        for f in sorted(cat_dir.iterdir()):
            if f.suffix.lower() not in AUDIO_EXT:
                continue
            rel = f"{cat_dir.name}/{f.name}"
            m = metrics(f)
            files[rel] = {"category": cat_dir.name, "duration": duration(f), "style": style_of(f.name), **m}
    cat = {"version": 1, "policy": POLICY, "dramatic_words": DRAMATIC + DRAMATIC_EN, "files": files}
    (LIB / "catalog.json").write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("catalog: %d files" % len(files))


def load_catalog():
    p = LIB / "catalog.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.is_file() else None


def check_cue(cue, catalog):
    """Return a list of policy problems for one sample cue."""
    rel = cue.get("file", "")
    info = (catalog or {}).get("files", {}).get(rel)
    if info is None:
        return ["%s is not in the sound library catalog (assets/sfx/catalog.json)" % rel]
    cat = info["category"]
    pol = catalog["policy"]
    if cat in pol["reserve"]:
        return ["%s is in the reserved category %s (kept for future scenes, not usable yet)" % (rel, cat)]
    if cat not in pol["allowed"]:
        return ["%s category %s is not allowed" % (rel, cat)]
    if info["style"] == "dramatic" and not sfx.waived(cue, "allow_dramatic"):
        return ["%s is a dramatic cinematic sound; the house style is restrained (set allow_dramatic together with a reason)" % rel]
    return []


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "list"
    if cmd == "build":
        build()
    else:
        cat = load_catalog() or {"files": {}}
        for rel, i in cat["files"].items():
            print("%-34s %-9s %-8s %5.1fs  LUFS %6.1f  centroid %5d  >3k %3d%%  tonal %5.1f" % (rel[-34:], i["category"], i["style"], i["duration"], i["lufs"], i["centroid_hz"], i["above_3k"] * 100, i["tonal_db"]))
