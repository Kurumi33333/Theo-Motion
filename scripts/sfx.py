#!/usr/bin/env python3
"""Procedural sound-effect library and cue-sheet mixer (no sample files, deterministic).

Usage:
  python scripts/sfx.py mix PROJECT/audio.json --duration 34.83 --out out.wav
  python scripts/sfx.py solo NAME --out out.wav          # audition one effect
  python scripts/sfx.py list

Cue sheet (audio.json):
  {"cues":[{"t":3.1,"sfx":"die_roll","gain":0.8},
           {"t":6.17,"sfx":"typing","dur":0.9,"chars":16,"every":2,"gain":0.5}]}

Two profiles (audio.json "profile", default "ambient"):
  ambient  the quiet bed under the picture: sparse cues, equal loudness, soft and dark.
  impact   a layered hit mix (combat / action): raw library layers whose gains are absolute,
           stacks of layers that count as one accent, no band filter, mastered hot.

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
    "min_gap": 0.8,            # seconds between two non-typing cues
    "max_density": 1 / 1.5,    # non-typing cues per second, averaged over the whole work
    "max_major_per_10s": 4,    # cues with gain >= 0.6 in any 10 s window
    "typing_max_keys_per_s": 10,
    "typing_max_keys": 16,     # keys per typing passage
    "typing_min_gap": 3.0,     # seconds between typing passages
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


# --- DSP helpers ----------------------------------------------------------------------------
def _rng(seed):
    return np.random.default_rng(seed)


def tarr(dur):
    n = max(1, int(dur * SR))
    return np.arange(n) / SR


def expenv(t, tau):
    return np.exp(-t / tau)


def sos_filter(x, kind, freq, order=2):
    nyq = SR / 2
    if kind == "bp":
        lo, hi = max(20, freq[0]), min(nyq * 0.98, freq[1])
        sos = signal.butter(order, [lo / nyq, hi / nyq], btype="band", output="sos")
    else:
        f = min(nyq * 0.98, max(20, freq))
        sos = signal.butter(order, f / nyq, btype=kind, output="sos")
    return signal.sosfilt(sos, x)


def sweep_noise(dur, f0, f1, rng, q=0.55):
    """Noise through a band-pass whose centre moves f0 -> f1 (block-wise, Hann overlap-add)."""
    n = int(dur * SR)
    x = rng.standard_normal(n + 2048)
    out = np.zeros(n + 2048)
    blk, hop = 1024, 512
    win = np.hanning(blk)
    for i in range(0, n, hop):
        u = i / max(1, n)
        fc = f0 * (f1 / f0) ** u
        seg = x[i:i + blk]
        if len(seg) < blk:
            seg = np.pad(seg, (0, blk - len(seg)))
        y = sos_filter(seg, "bp", (fc * (1 - q), fc * (1 + q)), 2)
        out[i:i + blk] += y * win
    return out[:n] / (np.max(np.abs(out)) + 1e-9)


def thud(f0, f1, tau, dur, phase=0.0):
    t = tarr(dur)
    f = f1 + (f0 - f1) * np.exp(-t / (tau * 0.5))
    return np.sin(2 * np.pi * np.cumsum(f) / SR + phase) * expenv(t, tau)


def click(rng, lo, hi, tau, dur=0.05):
    t = tarr(dur)
    return sos_filter(rng.standard_normal(len(t)), "bp", (lo, hi), 2) * expenv(t, tau)


def bell(partials, dur):
    """partials: (freq, gain, tau)."""
    t = tarr(dur)
    y = np.zeros_like(t)
    for f, g, tau in partials:
        y += np.sin(2 * np.pi * f * t) * g * expenv(t, tau)
    return y


def chirp_noise(rng, dur, f0, f1, tau_att=0.01, power=1.6):
    y = sweep_noise(dur, f0, f1, rng, 0.45)
    t = tarr(dur)
    env = np.minimum(1, t / tau_att) * np.exp(-power * t / dur)
    return y * env


def grain(x, rng, amount=0.5, hold=2):
    """Film-like grit: sample-and-hold (lo-fi), 7-bit quantisation and sparse dust ticks."""
    n = len(x)
    if hold > 1:
        y = np.repeat(x[::hold], hold)[:n]
        x = x * (1 - 0.5 * amount) + y * (0.5 * amount)
    levels = 2 ** (8 - 2 * amount)
    x = np.round(x * levels) / levels * amount + x * (1 - amount)
    dust = (rng.random(n) < 0.0009 * (0.4 + amount)) * rng.standard_normal(n) * 0.18
    dust = sos_filter(dust, "hp", 2500, 1)
    return x + dust * np.max(np.abs(x) + 1e-6) * 0.6


def room(x, rng, wet=0.12, tail=0.09):
    n = int(tail * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (n * 0.28))
    ir = sos_filter(ir, "lp", 6500, 1)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    y = np.pad(signal.fftconvolve(x, ir), (0, 1))[: len(x) + n]
    return np.pad(x, (0, n)) * (1 - wet) + y * wet * 1.8


def ssum(*xs):
    n = max(len(x) for x in xs)
    out = np.zeros(n)
    for x in xs:
        out[: len(x)] += x
    return out


def place(buf, x, t, gain=1.0):
    i = int(max(0, t) * SR)
    j = min(len(buf), i + len(x))
    if j > i:
        buf[i:j] += x[: j - i] * gain


def stereo(x, pan=0.0, haas_ms=0.0):
    l = x * math.sqrt((1 - pan) / 2) * 1.2
    r = x * math.sqrt((1 + pan) / 2) * 1.2
    if haas_ms:
        d = int(haas_ms * SR / 1000)
        if pan >= 0:
            l = np.pad(l, (d, 0))[: len(x)]
        else:
            r = np.pad(r, (d, 0))[: len(x)]
    return np.stack([l, r], axis=1)


# --- single sounds (mono, return array) ------------------------------------------------------
def s_key(rng, vel=1.0, heavy=False):
    """Classic typewriter keystroke, warm and mid-range (nothing above ~3.5 kHz):
      0 ms    finger lands on the key        soft low "tup"
      ~10 ms  type bar hits ribbon + platen  wooden "clack" (inharmonic frame modes) + dull platen thump + paper
      ~45 ms  carriage escapement            tiny ratchet tick
      ~95 ms  bar drops back into the basket small "tk"
    heavy=True is the space bar / carriage return: deeper, longer, two-stage."""
    dur = 0.34 if heavy else 0.2
    n = int(dur * SR)
    t = tarr(dur)
    k = rng.uniform(0.9, 1.1)                       # per-key tone variation
    y = np.zeros(n)

    def at(x, ms, g=1.0):
        i = int(ms / 1000 * SR)
        j = min(n, i + len(x))
        if j > i:
            y[i:j] += x[: j - i] * g

    tup = sos_filter(rng.standard_normal(int(0.03 * SR)), "bp", (250, 900), 2) * expenv(tarr(0.03), 0.007)
    at(tup / (np.max(np.abs(tup)) + 1e-9), 0, 0.35)
    ts = 0.012 if not heavy else 0.02
    # type-bar strike
    tb = tarr(0.12)
    body = sos_filter(rng.standard_normal(len(tb)), "bp", (700 * k, 2200 * k), 2) * expenv(tb, 0.007)
    modes = sum(np.sin(2 * np.pi * f * k * tb + rng.uniform(0, 6)) * g * expenv(tb, tau)
                for f, g, tau in ((640, .55, .018), (975, .4, .014), (1400, .3, .010), (2050, .15, .006)))
    thump = np.sin(2 * np.pi * (150 if not heavy else 95) * k * tb * (1 - 0.3 * tb / 0.12)) * expenv(tb, 0.022 if not heavy else 0.04)
    paper = sos_filter(rng.standard_normal(len(tb)), "bp", (200, 800), 1) * expenv(tb, 0.03)
    strike = body * 1.1 + modes * 0.9 + thump * 0.45 + paper * 0.3
    at(strike / (np.max(np.abs(strike)) + 1e-9), ts * 1000, 1.0)
    # escapement ratchet and bar return
    tr = tarr(0.02)
    ratchet = sos_filter(rng.standard_normal(len(tr)), "bp", (900, 2000), 2) * expenv(tr, 0.003)
    at(ratchet / (np.max(np.abs(ratchet)) + 1e-9), 45 + rng.uniform(-4, 4), 0.28)
    ret = sos_filter(rng.standard_normal(len(tr)), "bp", (500, 1500), 2) * expenv(tr, 0.004)
    at(ret / (np.max(np.abs(ret)) + 1e-9), (95 if not heavy else 150) + rng.uniform(-6, 6), 0.34)
    if heavy:                                          # carriage slide
        slide = sweep_noise(0.14, 500, 1300, rng, 0.6)
        at(slide * np.sin(np.pi * np.linspace(0, 1, len(slide))) * 0.3, 170, 1.0)
    y = sos_filter(y, "lp", 3600, 2)                   # keep it warm: no sizzle
    return y * vel * 0.8 / (np.max(np.abs(y)) + 1e-9)


def s_whoosh(rng, dur, f0, f1, level=1.0, gr=0.0, lp=2200):
    """Soft air whoosh: slow attack (no click), dark (low-passed), gentle movement."""
    y = sweep_noise(dur, f0, f1, rng, 0.7)
    t = tarr(dur)
    u = t / dur
    env = np.sin(np.pi * np.clip(u ** 0.9, 0, 1)) ** 2.4
    am = 1 + 0.12 * np.sin(2 * np.pi * rng.uniform(4, 9) * t + rng.uniform(0, 6))
    y = sos_filter(y * env * am, "lp", lp, 2)
    if gr:
        y = grain(y, rng, gr)
    return y * level


def s_spark_zip(rng, level=1.0):
    y = chirp_noise(rng, 0.34, 600, 2400, 0.03, 2.4)
    tone = np.sin(2 * np.pi * np.cumsum(900 * (6 ** (tarr(0.34) / 0.34))) / SR) * expenv(tarr(0.34), 0.07) * 0.14
    return grain(y + tone, rng, 0.5) * level


# --- cue renderers: each returns (stereo array, ) --------------------------------------------
def tock(rng, f=380, tau=0.035, dur=0.22, vel=1.0):
    """Soft felt/wood tap: a short low body with a muffled tick. No ring, no sparkle."""
    t = tarr(dur)
    body = np.sin(2 * np.pi * np.cumsum(f * (1 - 0.25 * np.minimum(1, t / 0.05))) / SR) * expenv(t, tau)
    tick = sos_filter(rng.standard_normal(len(t)), "bp", (350, 1300), 2) * expenv(t, 0.006) * 0.6
    y = body + tick
    return y / (np.max(np.abs(y)) + 1e-9) * vel


def r_intro_swell(rng, cue):
    sw = s_whoosh(rng, 1.4, 160, 1100, 0.8, 0.0, 1300)
    return stereo(room(sw, rng, 0.14), 0.0)


def r_die_roll(rng, cue):
    n = int(1.1 * SR)
    buf = np.zeros(n)
    place(buf, s_whoosh(rng, 0.5, 180, 900, 0.5, 0.0, 1100), 0.0)
    place(buf, ssum(thud(105, 58, 0.08, 0.3) * 0.9, tock(rng, 420, 0.03, 0.2, 0.6)), 0.51)       # first landing
    place(buf, ssum(thud(130, 80, 0.07, 0.25) * 0.8, tock(rng, 520, 0.03, 0.2, 0.7)), 0.75)       # lock
    return stereo(room(buf, rng, 0.13), 0.0, 0.3)


def r_ui_open(rng, cue):
    n = int(0.5 * SR)
    buf = np.zeros(n)
    t = tarr(0.5)
    air = sos_filter(rng.standard_normal(n), "bp", (300, 1400), 2) * np.minimum(1, t / 0.09) * expenv(t, 0.12) * 0.5
    buf += air
    place(buf, tock(rng, 300, 0.04, 0.2, 0.5), 0.0)
    return stereo(room(buf, rng, 0.1), 0.0)


def r_send_zip(rng, cue):
    """Send: a firm key tock (the Enter key) and a short soft breath outwards."""
    n = int(0.8 * SR)
    buf = np.zeros(n)
    place(buf, s_key(rng, 0.9, heavy=True), 0.0)
    place(buf, s_whoosh(rng, 0.4, 200, 1000, 0.45, 0.0, 1100), 0.18)
    return stereo(room(buf, rng, 0.1), 0.05)


def r_arrive_shimmer(rng, cue):
    """Images land: a soft breath and four felt taps, spread unevenly."""
    n = int(1.1 * SR)
    buf = np.zeros(n)
    place(buf, s_whoosh(rng, 0.8, 220, 1000, 0.35, 0.0, 1200), 0.0)
    for d, f in ((0.08, 330), (0.19, 380), (0.33, 350), (0.5, 400)):
        place(buf, tock(rng, f, 0.03, 0.16, rng.uniform(0.3, 0.45)), d)
    return stereo(room(buf, rng, 0.14), 0.0, 0.4)


def r_pick_lock(rng, cue):
    """Winner locks in: a low stamp and a dry wooden tock."""
    n = int(0.8 * SR)
    buf = np.zeros(n)
    place(buf, ssum(thud(90, 46, 0.1, 0.4), tock(rng, 360, 0.04, 0.25, 0.7)), 0.0)
    place(buf, tock(rng, 520, 0.03, 0.2, 0.35), 0.16)
    return stereo(room(buf, rng, 0.15), 0.0)


def r_split_whoosh(rng, cue):
    n = int(1.1 * SR)
    buf = np.zeros(n)
    place(buf, s_whoosh(rng, 0.45, 180, 1100, 0.7, 0.0, 1300), 0.0)
    place(buf, ssum(thud(90, 40, 0.14, 0.45) * 0.9, tock(rng, 300, 0.04, 0.3, 0.5)), 0.38)
    t = tarr(0.5)
    place(buf, sos_filter(rng.standard_normal(len(t)), "bp", (250, 1100), 2) * expenv(t, 0.12) * 0.25, 0.38)  # soft rustle
    return stereo(room(buf, rng, 0.15), 0.0, 0.4)


def r_spark_zip(rng, cue):
    return stereo(room(s_whoosh(rng, 0.45, 260, 1300, 0.55, 0.0, 1400), rng, 0.1), 0.1)


def r_soft_tap(rng, cue):
    return stereo(room(tock(rng, 340, 0.045, 0.3, 0.8), rng, 0.15), 0.0, 0.3)


def r_relight_sweep(rng, cue):
    """Light sweeps the letters: a slow rising breath, no tone."""
    n = int(1.7 * SR)
    buf = np.zeros(n)
    place(buf, s_whoosh(rng, 0.45, 160, 900, 0.5, 0.0, 1000), 0.0)
    place(buf, s_whoosh(rng, 1.0, 220, 1500, 0.5, 0.0, 1600), 0.35)
    return stereo(room(buf, rng, 0.15), 0.0, 0.5)


def r_swell(rng, cue):
    d = 1.7
    t = tarr(d)
    nz = sos_filter(rng.standard_normal(len(t)), "lp", 900, 2) * (np.sin(np.pi * np.clip(t / d, 0, 1) ** 0.75) ** 2)
    sub = np.sin(2 * np.pi * 52 * t) * np.sin(np.pi * t / d) ** 2 * 0.5
    return stereo(room(nz * 0.7 + sub, rng, 0.2), 0.0, 0.5)


def r_scan_tick(rng, cue):
    """Stage tick: a small, dry, low 'tp'."""
    return stereo(room(tock(rng, 520, 0.018, 0.12, 0.7), rng, 0.08), rng.uniform(-0.15, 0.15))


def r_clack(rng, cue):
    n = int(0.6 * SR)
    buf = np.zeros(n)
    place(buf, s_key(rng, 0.9, heavy=True), 0.0)
    return stereo(room(buf, rng, 0.14), 0.0)


_LIB = {"root": None, "cache": {}}
DEFAULT_LIB = Path(__file__).resolve().parents[1] / "assets/sfx"


def load_sample(rel):
    """Decode a file from the user's sound library to 48 kHz stereo float (cached)."""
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
    n = len(y)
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


RENDER = {
    "intro_swell": r_intro_swell, "die_roll": r_die_roll, "ui_open": r_ui_open, "send_zip": r_send_zip,
    "arrive_shimmer": r_arrive_shimmer, "pick_lock": r_pick_lock, "split_whoosh": r_split_whoosh,
    "spark_zip": r_spark_zip, "soft_tap": r_soft_tap, "relight_sweep": r_relight_sweep, "swell": r_swell,
    "scan_tick": r_scan_tick, "clack": r_clack, "sample": r_sample,
}


def render_typing(rng, cue):
    """Typewriter passage: one key per `every` typed characters, human-ish timing and velocity."""
    chars, every, dur = int(cue["chars"]), max(1, int(cue.get("every", 2))), float(cue["dur"])
    keys = max(1, chars // every)
    n = int((dur + 0.3) * SR)
    buf = np.zeros((n, 2))
    for k in range(keys):
        t = (k * every + 0.5) / chars * dur + rng.uniform(-0.022, 0.022) + (0.05 if k and k % 4 == 0 else 0.0)
        vel = (1.0 if k == 0 else rng.uniform(0.55, 0.95))
        x = s_key(rng, vel)
        x = grain(x, rng, 0.25)
        s = stereo(x, rng.uniform(-0.12, 0.12))
        i = int(max(0, t) * SR)
        j = min(n, i + len(s))
        buf[i:j] += s[: j - i]
    return room_stereo(buf, rng)


def room_stereo(buf, rng):
    return np.stack([room(buf[:, 0], rng, 0.1)[: len(buf)], room(buf[:, 1], rng, 0.1)[: len(buf)]], axis=1)


# --- budget validation -----------------------------------------------------------------------
def accents(cues):
    """Group non-typing cues into accents: a cue that starts less than `stack` seconds after the
    previous one is another layer of the same hit; a longer pause opens a new accent."""
    plain = sorted((c for c in cues if c["sfx"] != "typing"), key=lambda c: c["t"])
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
        if c["sfx"] != "typing" and c["sfx"] not in RENDER:
            errs.append("unknown sfx '%s' (known: %s)" % (c["sfx"], ", ".join(sorted(RENDER))))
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
        plain = sorted((c for c in cues if c["sfx"] != "typing"), key=lambda c: c["t"])
        for a, b in zip(plain, plain[1:]):
            if b["t"] - a["t"] < BUDGET["min_gap"]:
                errs.append("cues %s@%.2f and %s@%.2f are %.2fs apart (min %.1fs)" % (a["sfx"], a["t"], b["sfx"], b["t"], b["t"] - a["t"], BUDGET["min_gap"]))
        if duration and len(plain) / duration > BUDGET["max_density"] + 1e-9:
            errs.append("%d non-typing cues in %.1fs exceeds %.2f cues/s" % (len(plain), duration, BUDGET["max_density"]))
        major = [c["t"] for c in plain if c.get("gain", 1) >= 0.6]
        for t0 in major:
            k = sum(1 for t in major if t0 <= t < t0 + 10)
            if k > BUDGET["max_major_per_10s"]:
                errs.append("%d loud cues (gain>=0.6) within 10s of %.2f (max %d)" % (k, t0, BUDGET["max_major_per_10s"]))
                break
    typing = sorted((c for c in cues if c["sfx"] == "typing"), key=lambda c: c["t"])
    for c in typing:
        keys = max(1, int(c["chars"]) // max(1, int(c.get("every", 2))))
        if keys > BUDGET["typing_max_keys"]:
            errs.append("typing@%.2f has %d keys (max %d); raise 'every'" % (c["t"], keys, BUDGET["typing_max_keys"]))
        if keys / float(c["dur"]) > BUDGET["typing_max_keys_per_s"]:
            errs.append("typing@%.2f is %.1f keys/s (max %d)" % (c["t"], keys / float(c["dur"]), BUDGET["typing_max_keys_per_s"]))
    for a, b in zip(typing, typing[1:]):
        if b["t"] - (a["t"] + float(a["dur"])) < BUDGET["typing_min_gap"]:
            errs.append("typing passages @%.2f and @%.2f are too close (min gap %.1fs)" % (a["t"], b["t"], BUDGET["typing_min_gap"]))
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
        rng = _rng(seed * 1000 + idx)
        if profile == "impact" and c["sfx"] == "sample":
            s = layer_slice(c)
        else:
            try:
                s = render_typing(rng, c) if c["sfx"] == "typing" else RENDER[c["sfx"]](rng, c)
            except FileNotFoundError:
                if not c.get("fallback"):
                    raise
                s = RENDER[c["fallback"]](rng, c)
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
    s = sub.add_parser("solo"); s.add_argument("name"); s.add_argument("--out", type=Path, required=True)
    sub.add_parser("list")
    ck = sub.add_parser("check"); ck.add_argument("audio", type=Path); ck.add_argument("--duration", type=float, required=True)
    au = sub.add_parser("audition"); au.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    if a.cmd == "list":
        print("\n".join(sorted(list(RENDER) + ["typing"]))); return
    if a.cmd == "check":
        issues = check_sheet(a.audio, a.duration)
        print(json.dumps({"status": "BLOCK" if issues else "PASS", "issues": issues}, ensure_ascii=False))
        sys.exit(1 if issues else 0)
    if a.cmd == "audition":
        names = sorted(k for k in RENDER if k != "sample") + ["typing"]
        cues = [{"t": 0.5 + i * 2.5, "sfx": n, "dur": 1.0, "chars": 16, "every": 2, "gain": 0.6} for i, n in enumerate(names)]
        write_wav(a.out, mix(cues, 0.5 + len(names) * 2.5 + 1.0))
        for i, n in enumerate(names):
            print("%5.1fs  #%d  %s" % (0.5 + i * 2.5, i + 1, n))
        return
    if a.cmd == "solo":
        cue = {"t": 0.2, "sfx": a.name, "dur": 1.0, "chars": 16, "every": 2}
        write_wav(a.out, mix([cue], 2.2)); print(a.out); return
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
    plain = [c for c in cues if c["sfx"] != "typing"]
    print("audio ok: %d cues + %d typing passages in %.1fs -> %s" % (len(plain), len(cues) - len(plain), a.duration, a.out))


if __name__ == "__main__":
    main()
