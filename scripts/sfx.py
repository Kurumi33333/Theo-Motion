#!/usr/bin/env python3
"""Real-sample sound-effect cue-sheet mixer and validator (assets/sfx only; no procedural/AI synthesis).

Usage:
  python scripts/sfx.py mix PROJECT/audio.json --duration 34.83 --out out.wav
  python scripts/sfx.py check PROJECT/audio.json --duration 34.83
  python scripts/sfx.py list

Cue sheet (audio.json):
  {"cues":[{"t":0.08,"sfx":"sample","file":"嗖嗖声/柔和转场音效.mp3","start":0.0,"dur":1.3,"gain":0.35}]}

Two profiles (audio.json "profile", default "ambient"):
  ambient  the quiet bed under the picture: sparse cues, equal loudness, soft and dark.
  impact   a layered hit mix (combat / action): raw library layers whose gains are absolute,
           stacks of layers that count as one accent, no band filter, mastered hot.

Procedural / synthesized / AI-generated SFX are forbidden: every cue must use "sfx": "sample"
referencing a real recorded file in assets/sfx/ (no fallback synthesis).
Frequency is constrained on purpose (see BUDGET / IMPACT_BUDGET): the mixer refuses a cue sheet that is too busy.
"""
import argparse, json, math, sys
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000

# --- frequency budget (hard limits; the mix fails when exceeded) ------------------------------
BUDGET = {
    "min_gap": 0.8,            # seconds between two cues
    "max_density": 1 / 1.5,    # cues per second, averaged over the whole work
    "max_major_per_10s": 4,    # cues with gain >= 0.6 in any 10 s window
}


# --- brightness guard: nothing harsh, shrill or sizzly may ship ----------------------------
BRIGHT = {"max_centroid_hz": 2300, "max_share_above_3k": 0.20, "max_tonal_db": 70}


def brightness(x):
    m = x.mean(axis=1) if x.ndim > 1 else x
    sp = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2
    f = np.fft.rfftfreq(len(m), 1 / SR)
    tot = sp.sum() + 1e-12
    return float((sp * f).sum() / tot), float(sp[f > 3000].sum() / tot)


def tonality_db(x):
    """Peak-to-median ratio of the 500-6000 Hz spectrum. A ring, ding or whistle is a narrow sustained peak."""
    m = x.mean(axis=1) if x.ndim > 1 else x
    f, p = signal.welch(m, SR, nperseg=min(8192, len(m)))
    band = (f > 500) & (f < 6000)
    return float(10 * np.log10(p[band].max() / (np.median(p[band]) + 1e-18) + 1e-12))


# --- loudness (ITU-R BS.1770 K-weighting, gated integrated LUFS) --------------------------------
_K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_K2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])
LEVEL = {"target_lufs": -30.0, "ceiling_db": -12.0}   # quiet bed under the picture; peaks never above -12 dBFS

# --- impact profile: layered hit mix -----------------------------------------------------------------
# A hit is a stack of raw library layers (swing, slash, wood, impacts, boom) at their own gains, plus
# whooshes between hits. Layers are not equalised: gain is the layer's absolute place in the hit.
IMPACT_LEVEL = {"target_lufs": -16.5, "ceiling_db": -0.6}  # pre-limiter target; dense peaks land the master near -17.8 LUFS
IMPACT_BRIGHT = {"max_centroid_hz": 9000, "max_share_above_3k": 0.87, "max_tonal_db": 70}  # a blade shing is allowed; hiss and ringing are not
IMPACT_BUDGET = {
    "stack": 0.6,                 # cues less than this after the previous cue belong to the same accent (one hit stack)
    "max_layers": 16,             # cues in one accent (eight hit layers plus their whooshes)
    "max_accents_per_s": 1 / 1.5, # accents per second, averaged over the work (same pace as the ambient bed)
    "max_accents_per_10s": 10,
}
PROFILES = {
    "ambient": {"budget": BUDGET, "equal_loudness": True, "level": LEVEL, "bright": BRIGHT, "master": {"hp": 70, "lp": 6000}},
    "impact": {"budget": IMPACT_BUDGET, "equal_loudness": False, "level": IMPACT_LEVEL, "bright": IMPACT_BRIGHT, "master": None},
}


def waived(cue, flag):
    """allow_dramatic / allow_bright only count when the cue also carries a written reason."""
    r = cue.get("reason")
    return bool(cue.get(flag)) and isinstance(r, str) and bool(r.strip())


def k_weight(x):
    return signal.lfilter(_K2[0], _K2[1], signal.lfilter(_K1[0], _K1[1], x))


def lufs(x):
    """Integrated loudness of a (n,) or (n,2) array at 48 kHz, absolute -70 LUFS and relative -10 LU gates."""
    ch = [x] if x.ndim == 1 else [x[:, i] for i in range(x.shape[1])]
    kw = [k_weight(c) for c in ch]
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    ms = []
    for i in range(0, max(1, len(kw[0]) - blk + 1), hop):
        ms.append(sum(float(np.mean(c[i:i + blk] ** 2)) for c in kw))
    ms = np.array(ms)
    ld = -0.691 + 10 * np.log10(ms + 1e-12)
    keep = ms[ld > -70]
    if not len(keep):
        return -70.0
    rel = -0.691 + 10 * np.log10(keep.mean()) - 10
    keep = ms[ld > max(-70, rel)]
    return float(-0.691 + 10 * np.log10(keep.mean() + 1e-12))


def limit(x, ceiling_db, attack=0.004, release=0.12):
    """Smooth look-ahead limiter: no hard clipping, no pumping."""
    ceil = 10 ** (ceiling_db / 20)
    env = np.max(np.abs(x), axis=1) if x.ndim > 1 else np.abs(x)
    need = np.minimum(1.0, ceil / (env + 1e-9))
    la = int(attack * SR)
    # look-ahead: take the minimum over the next `la` samples
    pad = np.pad(need, (0, la), constant_values=1.0)
    ahead = np.min(np.lib.stride_tricks.sliding_window_view(pad, la + 1), axis=1)
    g = np.empty_like(ahead)
    rel = math.exp(-1 / (release * SR))
    cur = 1.0
    for i, v in enumerate(ahead):
        cur = v if v < cur else rel * cur + (1 - rel) * v
        g[i] = cur
    g = np.convolve(g, np.ones(int(attack * SR)) / int(attack * SR), mode="same")
    return x * (g[:, None] if x.ndim > 1 else g)


# --- DSP helpers for sample filtering & room tail --------------------------------------------
def _rng(seed):
    return np.random.default_rng(seed)


def sos_filter(x, kind, freq, order=2):
    nyq = SR / 2
    if kind == "bp":
        lo, hi = max(20, freq[0]), min(nyq * 0.98, freq[1])
        sos = signal.butter(order, [lo / nyq, hi / nyq], btype="band", output="sos")
    else:
        f = min(nyq * 0.98, max(20, freq))
        sos = signal.butter(order, f / nyq, btype=kind, output="sos")
    return signal.sosfilt(sos, x)


def room(x, rng, wet=0.12, tail=0.09):
    n = int(tail * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (n * 0.28))
    ir = sos_filter(ir, "lp", 6500, 1)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    y = np.pad(signal.fftconvolve(x, ir), (0, 1))[: len(x) + n]
    return np.pad(x, (0, n)) * (1 - wet) + y * wet * 1.8


def room_stereo(buf, rng):
    return np.stack([room(buf[:, 0], rng, 0.1)[: len(buf)], room(buf[:, 1], rng, 0.1)[: len(buf)]], axis=1)


# --- real recorded sample library loader & slicers -------------------------------------------
_LIB = {"root": None, "cache": {}}
DEFAULT_LIB = Path(__file__).resolve().parents[1] / "assets/sfx"


def load_sample(rel):
    """Decode a file from the sound library to 48 kHz stereo float (cached)."""
    import os, subprocess
    root = _LIB["root"] or os.environ.get("SFX_LIBRARY") or DEFAULT_LIB
    path = Path(root) / rel
    if not path.is_file():
        raise FileNotFoundError(str(path))
    if rel not in _LIB["cache"]:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                             capture_output=True, check=True).stdout
        _LIB["cache"][rel] = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    return _LIB["cache"][rel]


def r_sample(rng, cue):
    """A slice of a real recording: window [start, start+dur], soft fades, optional hp/lp.
    Impulsive sub-bass is cut (hp 90 Hz by default) and the brightness/tonality guard still applies."""
    x = load_sample(cue["file"])
    a = int(float(cue.get("start", 0)) * SR)
    b = min(len(x), a + int(float(cue["dur"]) * SR))
    y = x[a:b].copy()
    fi = int(float(cue.get("fade_in", 0.05)) * SR)
    fo = int(float(cue.get("fade_out", min(0.3, cue["dur"] * 0.35))) * SR)
    if fi:
        y[:fi] *= np.linspace(0, 1, fi)[:, None]
    if fo:
        y[-fo:] *= np.linspace(1, 0, fo)[:, None]
    y = np.stack([sos_filter(y[:, k], "hp", float(cue.get("hp", 90)), 2) for k in range(2)], axis=1)
    if cue.get("lp"):
        y = np.stack([sos_filter(y[:, k], "lp", float(cue["lp"]), 2) for k in range(2)], axis=1)
    return room_stereo(y, rng)


def layer_slice(cue):
    """Impact profile: a raw library slice placed as recorded — no high-pass, no room, no loudness
    normalisation (the sub-bass and the attack are the material). Only the cut edges are faded."""
    x = load_sample(cue["file"])
    a = int(float(cue.get("start", 0)) * SR)
    b = min(len(x), a + int(float(cue["dur"]) * SR))
    y = x[a:b].copy()
    n = len(y)
    fi = min(n, int(float(cue.get("fade_in", 0.002)) * SR))
    fo = min(n, int(float(cue.get("fade_out", 0.04)) * SR))
    if fi:
        y[:fi] *= np.linspace(0, 1, fi)[:, None]
    if fo:
        y[-fo:] *= np.linspace(1, 0, fo)[:, None]
    if cue.get("hp"):
        y = np.stack([sos_filter(y[:, k], "hp", float(cue["hp"]), 2) for k in range(2)], axis=1)
    if cue.get("lp"):
        y = np.stack([sos_filter(y[:, k], "lp", float(cue["lp"]), 2) for k in range(2)], axis=1)
    return y


# Only real library samples are permitted; procedural/synthesized SFX are strictly removed.
RENDER = {
    "sample": r_sample,
}


# --- budget validation -----------------------------------------------------------------------
def accents(cues):
    """Group cues into accents: a cue that starts less than `stack` seconds after the
    previous one is another layer of the same hit; a longer pause opens a new accent."""
    plain = sorted(cues, key=lambda c: c["t"])
    groups = []
    for c in plain:
        if groups and c["t"] - groups[-1][-1]["t"] < IMPACT_BUDGET["stack"]:
            groups[-1].append(c)
        else:
            groups.append([c])
    return groups


def validate(cues, duration, profile="ambient"):
    errs = []
    if profile not in PROFILES:
        return ["unknown profile '%s' (known: %s)" % (profile, ", ".join(sorted(PROFILES)))]
    for c in cues:
        if c["sfx"] not in RENDER:
            errs.append("forbidden/unknown sfx '%s': only real library 'sample' cues from assets/sfx are allowed" % c["sfx"])
        if "fallback" in c:
            errs.append("cue@%.2f has 'fallback': synthesized fallback sfx is forbidden" % float(c.get("t", 0)))
    if profile == "impact":
        groups = accents(cues)
        for g in groups:
            if len(g) > IMPACT_BUDGET["max_layers"]:
                errs.append("%d cues stacked from %.2fs (max %d layers per accent)" % (len(g), g[0]["t"], IMPACT_BUDGET["max_layers"]))
        if duration and len(groups) / duration > IMPACT_BUDGET["max_accents_per_s"] + 1e-9:
            errs.append("%d accents in %.1fs exceeds %.2f accents/s (one accent per %.1fs)" % (len(groups), duration, IMPACT_BUDGET["max_accents_per_s"], 1 / IMPACT_BUDGET["max_accents_per_s"]))
        starts = [g[0]["t"] for g in groups]
        for t0 in starts:
            k = sum(1 for t in starts if t0 <= t < t0 + 10)
            if k > IMPACT_BUDGET["max_accents_per_10s"]:
                errs.append("%d accents within 10s of %.2f (max %d)" % (k, t0, IMPACT_BUDGET["max_accents_per_10s"]))
                break
    else:
        plain = sorted(cues, key=lambda c: c["t"])
        for a, b in zip(plain, plain[1:]):
            if b["t"] - a["t"] < BUDGET["min_gap"]:
                errs.append("cues %s@%.2f and %s@%.2f are %.2fs apart (min %.1fs)" % (a["sfx"], a["t"], b["sfx"], b["t"], b["t"] - a["t"], BUDGET["min_gap"]))
        if duration and len(plain) / duration > BUDGET["max_density"] + 1e-9:
            errs.append("%d cues in %.1fs exceeds %.2f cues/s" % (len(plain), duration, BUDGET["max_density"]))
        major = [c["t"] for c in plain if c.get("gain", 1) >= 0.6]
        for t0 in major:
            k = sum(1 for t in major if t0 <= t < t0 + 10)
            if k > BUDGET["max_major_per_10s"]:
                errs.append("%d loud cues (gain>=0.6) within 10s of %.2f (max %d)" % (k, t0, BUDGET["max_major_per_10s"]))
                break
    return errs


def _equal_loudness(s):
    """Scale a cue so its K-weighted RMS over the audible part is constant (impulsive sounds are not louder than soft ones),
    after a 3 ms fade-in that removes clicks."""
    s = s.copy()
    a = int(0.003 * SR)
    s[:a] *= np.linspace(0, 1, a)[:, None] if s.ndim > 1 else np.linspace(0, 1, a)
    m = s.mean(axis=1) if s.ndim > 1 else s
    k = k_weight(m)
    env = np.abs(k)
    act = env > 0.05 * env.max()
    rms = math.sqrt(float(np.mean(k[act] ** 2))) + 1e-9
    return s * (0.07 / rms)


def mix(cues, duration, seed=1, audit=None, level=None, profile="ambient"):
    prof = PROFILES[profile]
    br = prof["bright"]
    n = int((duration + 2.0) * SR)
    out = np.zeros((n, 2))
    for idx, c in enumerate(cues):
        if c["sfx"] not in RENDER:
            raise ValueError("forbidden/unknown sfx '%s': only real library 'sample' cues are allowed" % c["sfx"])
        rng = _rng(seed * 1000 + idx)
        if profile == "impact" and c["sfx"] == "sample":
            s = layer_slice(c)
        else:
            s = RENDER[c["sfx"]](rng, c)
        if prof["equal_loudness"]:
            s = _equal_loudness(s)                                # every cue starts at the same perceived level; gain sets its place in the mix
        if audit is not None:
            cen, hi = brightness(s)
            ton = tonality_db(s)
            ok = waived(c, "allow_bright")
            if ton > br["max_tonal_db"] and not ok:
                audit.append("%s@%.2f rings like a bell/ding: tonal peak %.0f dB above the spectrum floor (max %d)" % (c["sfx"], c["t"], ton, br["max_tonal_db"]))
            if (cen > br["max_centroid_hz"] or hi > br["max_share_above_3k"]) and not ok:
                audit.append("%s@%.2f is too bright: centroid %.0f Hz (max %d), %.0f%% above 3 kHz (max %.0f%%)" % (c["sfx"], c["t"], cen, br["max_centroid_hz"], hi * 100, br["max_share_above_3k"] * 100))
        g = float(c.get("gain", 1.0))
        i = int(max(0, c["t"]) * SR)
        j = min(n, i + len(s))
        out[i:j] += s[: j - i] * g
    out = out[: int(duration * SR)]
    # master: ambient removes rumble and sizzle; impact keeps the raw spectrum (sub-bass and transients stay aligned)
    if prof["master"]:
        hp, lp = prof["master"]["hp"], prof["master"]["lp"]
        out = np.stack([sos_filter(sos_filter(out[:, k], "hp", hp, 2), "lp", lp, 2) for k in range(2)], axis=1)
    # set the integrated loudness of the whole bed, then limit softly
    lv = dict(prof["level"], **(level or {}))
    cur = lufs(out)
    out = out * 10 ** ((lv["target_lufs"] - cur) / 20)
    out = limit(out, lv["ceiling_db"])
    fade = int(0.6 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return out.astype(np.float32)


def write_wav(path, data):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    wavfile.write(str(path), SR, (np.clip(data, -1, 1) * 32767).astype(np.int16))


def check_sheet(path, duration):
    """Everything the gate needs to know about a cue sheet: structure, frequency budget, library policy,
    brightness/tonality of every rendered cue. Returns a list of {code, msg}."""
    issues = []
    try:
        sheet = json.loads(Path(path).read_text(encoding="utf-8"))
        cues = sheet["cues"]
        assert isinstance(cues, list) and cues
    except Exception as e:
        return [{"code": "AUDIO_SHEET", "msg": "audio.json must be {\"cues\":[...]} with at least one cue (%s)" % e}]
    for c in cues:
        if "t" not in c or "sfx" not in c or not (0 <= float(c["t"]) < duration):
            issues.append({"code": "AUDIO_SHEET", "msg": "cue needs t within the work and an sfx: %s" % json.dumps(c, ensure_ascii=False)})
    if issues:
        return issues
    profile = sheet.get("profile", "ambient")
    if profile not in PROFILES:
        return [{"code": "AUDIO_SHEET", "msg": "unknown profile '%s' (known: %s)" % (profile, ", ".join(sorted(PROFILES)))}]
    for e in validate(cues, duration, profile):
        issues.append({"code": "AUDIO_BUDGET", "msg": e})
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import sfx_library
    catalog = sfx_library.load_catalog()
    for c in cues:
        if c["sfx"] == "sample":
            for e in sfx_library.check_cue(c, catalog):
                issues.append({"code": "AUDIO_LIBRARY", "msg": e})
    if issues:
        return issues
    _LIB["root"] = sheet.get("library")
    bright = []
    try:
        mix(cues, duration, audit=bright, level=sheet.get("level"), profile=profile)
    except Exception as e:
        return [{"code": "AUDIO_RENDER", "msg": str(e)}]
    return [{"code": "AUDIO_HARSH", "msg": b} for b in bright]


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("mix"); m.add_argument("audio", type=Path); m.add_argument("--duration", type=float, required=True); m.add_argument("--out", type=Path, required=True)
    sub.add_parser("list")
    ck = sub.add_parser("check"); ck.add_argument("audio", type=Path); ck.add_argument("--duration", type=float, required=True)
    a = ap.parse_args()
    if a.cmd == "list":
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import sfx_library
        cat = sfx_library.load_catalog()
        allowed = set(cat["policy"]["allowed"])
        print("\n".join(sorted(k for k, v in cat["files"].items() if v["category"] in allowed)))
        return
    if a.cmd == "check":
        issues = check_sheet(a.audio, a.duration)
        print(json.dumps({"status": "BLOCK" if issues else "PASS", "issues": issues}, ensure_ascii=False))
        sys.exit(1 if issues else 0)
    sheet = json.loads(a.audio.read_text(encoding="utf-8"))
    _LIB["root"] = sheet.get("library")
    cues = sheet["cues"]
    profile = sheet.get("profile", "ambient")
    errs = validate(cues, a.duration, profile)
    if errs:
        print("AUDIO BUDGET FAILED:\n  " + "\n  ".join(errs), file=sys.stderr); sys.exit(1)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    bright = []
    data = mix(cues, a.duration, audit=bright, level=sheet.get("level"), profile=profile)
    if bright:
        print("AUDIO TOO BRIGHT (harsh sounds are not allowed):\n  " + "\n  ".join(bright), file=sys.stderr); sys.exit(1)
    write_wav(a.out, data)
    print("audio ok: %d sample cues in %.1fs -> %s" % (len(cues), a.duration, a.out))


if __name__ == "__main__":
    main()
