// Combat Hit-Feel Tutorial (58.0s) — 12 Atomic Single-Element Steps + Stylized Finisher Opening Hook
// Upgrades in v10:
//   - Opening Hook (0.00-5.20s) directly plays the jaw-dropping Stylized B&W Sumi-e Finisher!
//   - 100% RIGID STRAIGHT 3D Perspective Sword (ZERO artificial bending — pure 3D foreshortening & width scaling!)
//   - HDR Bloom Flash + exponential decay on Step 02 bullet-time callouts (蓄力 / 抽帧 / 定帧)
//   - Strict ONE element per step (no bundled "X与Y"):
//       01 如果拿掉所有效果？ -> 02 动作节奏 -> 03 刀光 -> 04 残影 -> 05 闪白 -> 06 震屏 ->
//       07 粒子 -> 08 受击后退 -> 09 打击音效 -> 10 镜头演出 -> 11 暴击效果 -> 12 风格化定格
//   - HP Bar is ALWAYS permanently visible from Step 01 onwards; Step 11 暴击效果 plays ONE crisp CRIT strike!

// ============================================================================
// 1. DETERMINISTIC PRNG & EASING UTILITIES
// ============================================================================
function makeRng(seed) {
  let st = seed >>> 0;
  return function () {
    st = (st + 0x6D2B79F5) >>> 0;
    let r = Math.imul(st ^ (st >>> 15), 1 | st);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth01(x) {
  const v = x < 0 ? 0 : x > 1 ? 1 : x;
  return v * v * (3 - 2 * v);
}

function smoother01(x) {
  const v = x < 0 ? 0 : x > 1 ? 1 : x;
  return v * v * v * (v * (v * 6 - 15) + 10);
}

function easeOutCubic(x) {
  const v = x < 0 ? 0 : x > 1 ? 1 : x;
  return 1 - Math.pow(1 - v, 3);
}

function easeInPower(x, p) {
  const v = x < 0 ? 0 : x > 1 ? 1 : x;
  return Math.pow(v, p);
}

function lerpNum(a, b, k) {
  return a + (b - a) * k;
}

// ============================================================================
// 2. 12-STEP ATOMIC FEATURE MATRIX & RIGID 3D SWORD KINEMATICS
// ============================================================================
const COIL_START = 0.16;
const SMEAR_START = 0.68;
const HIT_TIME = 0.75;
const HITSTOP_END = 0.95;
const CYCLE_DUR = 2.05;

const STAGE_ORDER = {
  s1_raw: 1,
  s2_motion: 2,
  s3_slash: 3,
  s4_afterimg: 4,
  s5_sfx: 5,
  s6_flash: 6,
  s7_shake: 7,
  s8_particles: 8,
  s9_knockback: 9,
  s10_cam: 10,
  s11_crit: 11,
  finisher: 12
};

function getModeFlags(mode) {
  const lv = STAGE_ORDER[mode] || 1;
  return {
    lv,
    coil:       lv >= 2,
    smear:      lv >= 3,
    afterimg:   lv >= 4,
    sfxMeter:   lv === 5,
    hitFlash:   lv >= 6,
    hitStop:    lv >= 6,
    microShake: lv >= 7,
    particles:  lv >= 8,
    postReact:  lv >= 9,
    camCine:    lv >= 10,
    camShake:   lv >= 10,
    critJuice:  lv >= 11,
    finisher:   lv >= 12
  };
}

function evaluatePixelPose(u, mode) {
  const f = getModeFlags(mode);

  const p = {
    hipX: 0,
    hipY: -39,
    torsoTilt: 0.10,
    torsoTwist: 0.0,
    headTilt: 0.05,
    handX: 16,
    handY: -11,
    swordYaw: 0.35,
    swordPitch: -0.45,
    frontFootX: 16,
    backFootX: -16,
    inHitStop: false,
    inImpactFrame: false,
    hitElapsed: -1,
    slashIntensity: 0,
    smearSpan: 0,
    chargeGlow: 0
  };

  // --- STEP 01: RAW (Stiff flat linear chop, zero anticipation) ---
  if (!f.coil) {
    p.hipX = 2;
    p.hipY = -41;
    p.torsoTilt = 0.02;
    p.torsoTwist = 0.0;
    p.frontFootX = 13;
    p.backFootX = -13;
    if (u >= 0.16 && u < 0.36) {
      const k = (u - 0.16) / 0.20;
      p.handX = lerpNum(16, 11, k);
      p.handY = lerpNum(-11, -24, k);
      p.swordYaw = lerpNum(0.35, 0.25, k);
      p.swordPitch = lerpNum(-0.45, -1.22, k);
    } else if (u >= 0.36 && u < HIT_TIME) {
      const k = (u - 0.36) / (HIT_TIME - 0.36);
      p.handX = lerpNum(11, 22, k);
      p.handY = lerpNum(-24, -8, k);
      p.swordYaw = lerpNum(0.25, 0.35, k);
      p.swordPitch = lerpNum(-1.22, 0.12, k);
    } else if (u >= HIT_TIME && u < 1.15) {
      p.handX = 22; p.handY = -8;
      p.swordYaw = 0.35; p.swordPitch = 0.12;
      p.hitElapsed = u - HIT_TIME;
    } else if (u >= 1.15 && u < 1.75) {
      const k = (u - 1.15) / 0.60;
      p.handX = lerpNum(22, 16, k);
      p.handY = lerpNum(-8, -11, k);
      p.swordYaw = 0.35;
      p.swordPitch = lerpNum(0.12, -0.45, k);
      p.hitElapsed = u - HIT_TIME;
    } else if (u >= 1.75) {
      p.hitElapsed = u - HIT_TIME;
    }
    return p;
  }

  // --- ANIME POWER MODES (Step 02+) ---
  // 1) Ready Stance (0.00 - 0.16)
  if (u < COIL_START) {
    const br = Math.sin(u * 6.0) * 0.7;
    p.hipY = -39 + br;
    p.handY = -11 + br * 0.35;
    return p;
  }

  // 2) Deep Grounded Coil & 3D Back-Shoulder Twist (0.16 - 0.68)
  // Sword coils back away from camera (-Z depth -> natural 3D foreshortening!)
  if (u < SMEAR_START) {
    const k = easeOutCubic(Math.min(1, (u - COIL_START) / 0.36));
    const holdT = Math.max(0, u - 0.52);
    const vib = holdT > 0 ? Math.sin(holdT * 96) * (f.finisher ? 1.2 : 0.85) : 0;

    p.hipX = lerpNum(0, -5, k);
    p.hipY = lerpNum(-39, -33, k) + vib * 0.45;
    p.torsoTilt = lerpNum(0.10, -0.10, k);
    p.torsoTwist = lerpNum(0.0, -0.82, k);
    p.headTilt = lerpNum(0.05, 0.14, k);
    p.handX = lerpNum(16, -5, k) + vib * 0.7;
    p.handY = lerpNum(-11, -33, k) + vib * 0.5;
    p.swordYaw = lerpNum(0.35, -1.15, k);
    p.swordPitch = lerpNum(-0.45, -1.02, k);
    p.frontFootX = lerpNum(16, 24, k);
    p.backFootX = lerpNum(-16, -28, k);
    p.chargeGlow = holdT > 0 ? Math.min(1, holdT / 0.14) : 0;
    return p;
  }

  // 3) LIGHTNING 2-FRAME 3D RIGID-BODY CLEAVE (0.68 - 0.75)
  // Frame 1 sweeps WIDE toward the camera (yaw=-0.65 -> blade tip looms into +Z foreground with pure 3D perspective!)
  // Frame 2 drives straight across the target (yaw=+0.38, pitch=+0.15)
  if (u < HIT_TIME) {
    const rawK = (u - SMEAR_START) / (HIT_TIME - SMEAR_START);
    const stepK = rawK < 0.48 ? 0.48 : 1.0;

    p.hipX = lerpNum(-5, 22, stepK);
    p.hipY = lerpNum(-33, -32, stepK);
    p.torsoTilt = lerpNum(-0.10, 0.44, stepK);
    p.torsoTwist = lerpNum(-0.82, 0.72, stepK);
    p.headTilt = lerpNum(0.14, -0.10, stepK);
    p.handX = lerpNum(-5, 26, stepK);
    p.handY = rawK < 0.48 ? -20 : -11;
    p.swordYaw = rawK < 0.48 ? -0.58 : 0.38;
    p.swordPitch = rawK < 0.48 ? -0.18 : 0.15;
    p.frontFootX = lerpNum(24, 36, stepK);
    p.backFootX = lerpNum(-28, -24, stepK);
    p.slashIntensity = 1.0;
    p.smearSpan = rawK < 0.48 ? 1.55 : 2.25;
    return p;
  }

  // 4) 6-FRAME HIT-STOP FREEZE (0.75 - 0.95 — ONLY when hitStop enabled!)
  if (f.hitStop && u < HITSTOP_END) {
    const dt = u - HIT_TIME;
    const jit = Math.sin(dt * 320) * (f.finisher ? 0.6 : 1.25);
    p.hipX = 22 + jit * 0.35;
    p.hipY = -32 + Math.abs(jit) * 0.25;
    p.torsoTilt = 0.44;
    p.torsoTwist = 0.72;
    p.headTilt = -0.10;
    p.handX = 26 + jit * 0.8;
    p.handY = -11 - jit * 0.4;
    p.swordYaw = 0.38 + jit * 0.012;
    p.swordPitch = 0.15 + jit * 0.010;
    p.frontFootX = 36;
    p.backFootX = -24;
    p.inHitStop = true;
    p.inImpactFrame = dt < 0.068;
    p.hitElapsed = dt;
    p.slashIntensity = 1.0;
    p.smearSpan = 2.05;
    return p;
  }

  // 5) Explosive Low Follow-Through Cleave (blade finishes straight & unclipped)
  const ftStart = f.hitStop ? HITSTOP_END : HIT_TIME;
  const ftEnd = ftStart + 0.52;
  if (u < ftEnd) {
    const dt = u - ftStart;
    const k = easeOutCubic(dt / (ftEnd - ftStart));
    p.hipX = lerpNum(22, 26, k);
    p.hipY = lerpNum(-32, -31, k);
    p.torsoTilt = lerpNum(0.44, 0.50, k);
    p.torsoTwist = lerpNum(0.72, 0.92, k);
    p.headTilt = lerpNum(-0.10, 0.02, k);
    p.handX = lerpNum(26, 20, k);
    p.handY = lerpNum(-11, 5, k);
    p.swordYaw = lerpNum(0.38, 0.82, k);
    p.swordPitch = lerpNum(0.15, 0.78, k);
    p.frontFootX = 36;
    p.backFootX = -24;
    p.hitElapsed = u - HIT_TIME;
    p.slashIntensity = Math.max(0, 1 - dt * 6.5);
    p.smearSpan = 1.55 * Math.max(0, 1 - dt * 5.2);
    return p;
  }

  // 6) Brisk Weight Recovery
  const rk = smoother01(Math.min(1, (u - ftEnd) / 0.55));
  p.hipX = lerpNum(26, 4, rk);
  p.hipY = lerpNum(-31, -39, rk);
  p.torsoTilt = lerpNum(0.50, 0.10, rk);
  p.torsoTwist = lerpNum(0.92, 0.0, rk);
  p.headTilt = lerpNum(0.02, 0.05, rk);
  p.handX = lerpNum(20, 16, rk);
  p.handY = lerpNum(5, -11, rk);
  p.swordYaw = lerpNum(0.82, 0.35, rk);
  p.swordPitch = lerpNum(0.78, -0.45, rk);
  p.frontFootX = lerpNum(36, 16, rk);
  p.backFootX = lerpNum(-24, -16, rk);
  p.hitElapsed = u - HIT_TIME;
  return p;
}

// ============================================================================
// 2B. DETERMINISTIC 2D VERLET CLOTH-PHYSICS SCARF SIMULATOR
// ============================================================================
function simulateVerletScarf(uTarget, mode, ox, oy) {
  const N = 9;
  const segLen = 4.3;
  const dt = 1 / 60;
  const steps = Math.max(1, Math.min(150, Math.round(uTarget / dt)));

  function neckAt(t) {
    const pp = evaluatePixelPose(t, mode);
    const hx = ox + pp.hipX, hy = oy + pp.hipY;
    const sx = hx + Math.sin(pp.torsoTilt) * 24;
    const sy = hy - Math.cos(pp.torsoTilt) * 24;
    return [sx - 4, sy + 2];
  }

  const p0 = neckAt(0);
  const x = new Float32Array(N), y = new Float32Array(N);
  const px = new Float32Array(N), py = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    x[i] = p0[0] - i * segLen * 0.92;
    y[i] = p0[1] + i * segLen * 0.36;
    px[i] = x[i];
    py[i] = y[i];
  }

  for (let pre = 0; pre < 16; pre++) {
    const tPre = -0.26 + pre * dt;
    for (let i = 1; i < N; i++) {
      const vx = (x[i] - px[i]) * 0.91;
      const vy = (y[i] - py[i]) * 0.91;
      px[i] = x[i]; py[i] = y[i];
      const windX = -38 - Math.sin(tPre * 4.5 + i * 0.55) * 12;
      const windY = 22 + Math.cos(tPre * 5.2 + i * 0.7) * 9;
      x[i] += vx + windX * dt * dt * 14;
      y[i] += vy + windY * dt * dt * 14;
    }
    x[0] = p0[0]; y[0] = p0[1];
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 1; i < N; i++) {
        const dx = x[i] - x[i - 1], dy = y[i] - y[i - 1];
        const d = Math.hypot(dx, dy) || 1e-4;
        const diff = (d - segLen) / d;
        if (i === 1) {
          x[i] -= dx * diff; y[i] -= dy * diff;
        } else {
          x[i - 1] += dx * diff * 0.42; y[i - 1] += dy * diff * 0.42;
          x[i] -= dx * diff * 0.58;     y[i] -= dy * diff * 0.58;
        }
      }
      x[0] = p0[0]; y[0] = p0[1];
    }
  }

  for (let s = 1; s <= steps; s++) {
    const tNow = (s / steps) * uTarget;
    const anchor = neckAt(tNow);
    for (let i = 1; i < N; i++) {
      const drag = 0.915;
      const vx = (x[i] - px[i]) * drag;
      const vy = (y[i] - py[i]) * drag;
      px[i] = x[i]; py[i] = y[i];
      const gust = Math.sin(tNow * 6.8 - i * 0.62) * 14;
      const lift = Math.cos(tNow * 5.4 - i * 0.52) * 11;
      x[i] += vx + (-46 + gust) * dt * dt * 14;
      y[i] += vy + (24 + lift) * dt * dt * 14;
    }
    x[0] = anchor[0]; y[0] = anchor[1];

    for (let iter = 0; iter < 4; iter++) {
      for (let i = 1; i < N; i++) {
        const dx = x[i] - x[i - 1], dy = y[i] - y[i - 1];
        const d = Math.hypot(dx, dy) || 1e-4;
        const diff = (d - segLen) / d;
        if (i === 1) {
          x[i] -= dx * diff; y[i] -= dy * diff;
        } else {
          x[i - 1] += dx * diff * 0.40; y[i - 1] += dy * diff * 0.40;
          x[i] -= dx * diff * 0.60;     y[i] -= dy * diff * 0.60;
        }
      }
      x[0] = anchor[0]; y[0] = anchor[1];
    }
  }

  return { x, y, N };
}

// ============================================================================
// 3. INTEGER PIXEL-ART ENGINE (CRISP SPRITE RASTERIZER + SUMI-E INK FILTER)
// ============================================================================
const PAL = {
  outline:    [10, 12, 22],
  armorDark:  [26, 33, 52],
  armorMid:   [48, 64, 96],
  armorHi:    [92, 120, 166],
  armorSpec:  [168, 204, 242],
  clothDark:  [20, 22, 34],
  clothMid:   [38, 44, 64],
  clothHi:    [64, 76, 106],
  scarfDark:  [124, 20, 28],
  scarfMid:   [198, 36, 46],
  scarfHi:    [248, 96, 82],
  brassDark:  [128, 88, 32],
  brassMid:   [216, 166, 72],
  brassHi:    [254, 236, 158],
  hatDark:    [46, 36, 28],
  hatMid:     [88, 72, 54],
  hatHi:      [138, 116, 86],
  bladeDark:  [98, 118, 146],
  bladeMid:   [180, 202, 230],
  bladeHi:    [242, 250, 255],
  bladeWhite: [255, 255, 255],
  hiltDark:   [24, 20, 18],
  hiltMid:    [52, 42, 36],
  woodDark:   [64, 40, 26],
  woodMid:    [114, 76, 48],
  woodHi:     [158, 112, 74],
  woodCore:   [228, 190, 142],
  ropeDark:   [116, 88, 54],
  ropeMid:    [178, 144, 94],
  ropeHi:     [232, 200, 146],
  ironDark:   [34, 38, 50],
  ironMid:    [70, 78, 96],
  ironHi:     [136, 152, 178],
  stoneDark:  [42, 46, 58],
  stoneMid:   [72, 78, 94],
  stoneHi:    [114, 122, 142],
  emberHot:   [255, 248, 214],
  emberMid:   [255, 142, 34],
  emberDark:  [196, 46, 14]
};

const BAYER2 = [0, 2, 3, 1];

function createPixelSurface(pw, ph) {
  const cnv = document.createElement('canvas');
  cnv.width = pw; cnv.height = ph;
  const ctx = cnv.getContext('2d');
  const img = ctx.createImageData(pw, ph);
  const data = img.data;

  function clear() { data.fill(0); }

  function setPx(x, y, col, a) {
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= pw || iy < 0 || iy >= ph) return;
    const idx = (iy * pw + ix) * 4;
    const alphaV = a === undefined ? 255 : a;
    if (alphaV >= 255) {
      data[idx] = col[0]; data[idx + 1] = col[1]; data[idx + 2] = col[2]; data[idx + 3] = 255;
    } else if (alphaV > 0) {
      const f = alphaV / 255, inv = 1 - f;
      const oldA = data[idx + 3] / 255;
      if (oldA < 0.01) {
        data[idx] = col[0]; data[idx + 1] = col[1]; data[idx + 2] = col[2]; data[idx + 3] = alphaV;
      } else {
        data[idx] = Math.round(col[0] * f + data[idx] * inv);
        data[idx + 1] = Math.round(col[1] * f + data[idx + 1] * inv);
        data[idx + 2] = Math.round(col[2] * f + data[idx + 2] * inv);
        data[idx + 3] = Math.min(255, Math.round((f + oldA * inv) * 255));
      }
    }
  }

  function capsule(x0, y0, x1, y1, r0, r1, colDark, colMid, colHi) {
    const dx = x1 - x0, dy = y1 - y0;
    const lenSq = dx * dx + dy * dy;
    const maxR = Math.max(r0, r1) + 1;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - maxR));
    const maxX = Math.min(pw - 1, Math.ceil(Math.max(x0, x1) + maxR));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - maxR));
    const maxY = Math.min(ph - 1, Math.ceil(Math.max(y0, y1) + maxR));
    const lx = -0.55, ly = -0.83;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let proj = lenSq > 1e-4 ? ((x - x0) * dx + (y - y0) * dy) / lenSq : 0;
        if (proj < 0) proj = 0; else if (proj > 1) proj = 1;
        const cx = x0 + dx * proj, cy = y0 + dy * proj;
        const r = r0 + (r1 - r0) * proj;
        const vx = x - cx, vy = y - cy;
        if (vx * vx + vy * vy <= r * r) {
          const invR = r > 0.2 ? 1 / r : 1;
          const lit = (vx * lx + vy * ly) * invR;
          const bayer = (BAYER2[((y & 1) << 1) | (x & 1)] - 1.5) * 0.14;
          const v = lit + bayer;
          setPx(x, y, v > 0.25 ? colHi : v < -0.22 ? colDark : colMid, 255);
        }
      }
    }
  }

  function pxPoly(pts, colDark, colMid, colHi) {
    let minX = pw, maxX = 0, minY = ph, maxY = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const px = pts[i][0], py = pts[i][1];
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
      cx += px; cy += py;
    }
    cx /= pts.length; cy /= pts.length;
    const span = Math.max(4, Math.hypot(maxX - minX, maxY - minY) * 0.5);
    const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(ph - 1, Math.ceil(maxY));
    const x0 = Math.max(0, Math.floor(minX)), x1 = Math.min(pw - 1, Math.ceil(maxX));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
          if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-6) + xi)) inside = !inside;
        }
        if (inside) {
          const lit = (-(x - cx) * 0.45 - (y - cy) * 0.85) / span;
          const bayer = (BAYER2[((y & 1) << 1) | (x & 1)] - 1.5) * 0.12;
          const v = lit + bayer;
          setPx(x, y, v > 0.22 ? colHi : v < -0.22 ? colDark : colMid, 255);
        }
      }
    }
  }

  function finishOutline(outlineCol, styleMode) {
    const mask = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) mask[i] = data[i * 4 + 3] > 200 ? 1 : 0;

    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const i = y * pw + x;
        const idx = i * 4;
        if (mask[i] === 0) {
          if (mask[i - 1] || mask[i + 1] || mask[i - pw] || mask[i + pw]) {
            if (styleMode === 'impact' || styleMode === 'invert_bw') {
              data[idx] = 255; data[idx + 1] = 252; data[idx + 2] = 232; data[idx + 3] = 255;
            } else if (styleMode === 'ink_bw') {
              data[idx] = 14; data[idx + 1] = 14; data[idx + 2] = 16; data[idx + 3] = 255;
            } else if (styleMode === 'hitflash') {
              data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255; data[idx + 3] = 255;
            } else {
              data[idx] = outlineCol[0]; data[idx + 1] = outlineCol[1]; data[idx + 2] = outlineCol[2]; data[idx + 3] = 255;
            }
          }
        } else {
          if (styleMode === 'hitflash') {
            data[idx] = 255; data[idx + 1] = 252; data[idx + 2] = 238;
          } else if (styleMode === 'impact') {
            const lum = data[idx] * 0.3 + data[idx + 1] * 0.59 + data[idx + 2] * 0.11;
            if (lum > 142) {
              data[idx] = 255; data[idx + 1] = 250; data[idx + 2] = 224;
            } else {
              data[idx] = 10; data[idx + 1] = 14; data[idx + 2] = 34;
            }
          } else if (styleMode === 'invert_bw') {
            const lum = data[idx] * 0.3 + data[idx + 1] * 0.59 + data[idx + 2] * 0.11;
            if (lum > 120) {
              data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255;
            } else {
              data[idx] = 8; data[idx + 1] = 8; data[idx + 2] = 10;
            }
          } else if (styleMode === 'ink_bw') {
            const lum = data[idx] * 0.3 + data[idx + 1] * 0.59 + data[idx + 2] * 0.11;
            const bayer = (BAYER2[((y & 1) << 1) | (x & 1)] - 1.5) * 22;
            if (lum + bayer > 170) {
              data[idx] = 248; data[idx + 1] = 245; data[idx + 2] = 238;
            } else if (lum + bayer > 125) {
              data[idx] = 48; data[idx + 1] = 48; data[idx + 2] = 52;
            } else {
              data[idx] = 14; data[idx + 1] = 14; data[idx + 2] = 16;
            }
          }
        }
      }
    }
  }

  function flush() { ctx.putImageData(img, 0, 0); }
  return { cnv, clear, setPx, capsule, pxPoly, finishOutline, flush, data, pw, ph };
}

function solve2DIK(ax, ay, bx, by, len1, len2, bendSign) {
  const dx = bx - ax, dy = by - ay;
  const dist = Math.max(Math.abs(len1 - len2) + 0.5, Math.min(len1 + len2 - 0.15, Math.hypot(dx, dy)));
  const baseAng = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)));
  const ang = baseAng + bendSign * Math.acos(cosA);
  return [ax + Math.cos(ang) * len1, ay + Math.sin(ang) * len1];
}

// Pure RIGID-BODY 3D perspective projection (ZERO artificial blade bending!)
function projectSword3D(rHandX, rHandY, yaw, pitch, dist) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const dx3 = Math.sin(yaw) * cp;
  const dy3 = sp;
  const dz3 = Math.cos(yaw) * cp;

  const px3 = dx3 * dist;
  const py3 = dy3 * dist;
  const pz3 = dz3 * dist;

  const F = 112;
  const persp = F / Math.max(42, F - pz3);
  return {
    x: rHandX + px3 * persp,
    y: rHandY + py3 * persp,
    z: pz3,
    persp
  };
}

// ============================================================================
// 4. PIXEL-ART COMBAT STAGE COMPOSITOR
// ============================================================================
const PIXEL_STAGE = (() => {
  const CHAR_W = 320, CHAR_H = 260, CHAR_OX = 128, CHAR_OY = 178;
  let charSurf, slashSurf, postSurf, postTopSurf, postBotSurf, stageCv, stageCtx, inkSheetCv, inkSheetCtx;
  let splinters = [], sparks = [], dustPuffs = [], speedLines = [], inkDrops = [], hpShards = [], pebbles = [], embers = [];
  const grassTufts = [
    { x: -56, h: 11, lean: -1 },
    { x: -34, h: 8,  lean: -1 },
    { x: 46,  h: 10, lean: 1  },
    { x: 114, h: 12, lean: 1  },
    { x: 132, h: 9,  lean: 1  }
  ];
  let ready = false;

  function init() {
    if (ready) return true;
    charSurf = createPixelSurface(CHAR_W, CHAR_H);
    slashSurf = createPixelSurface(CHAR_W, CHAR_H);
    postSurf = createPixelSurface(96, 144);
    postTopSurf = createPixelSurface(96, 144);
    postBotSurf = createPixelSurface(96, 144);
    stageCv = document.createElement('canvas');
    stageCv.width = 960; stageCv.height = 720;
    stageCtx = stageCv.getContext('2d');
    inkSheetCv = document.createElement('canvas');
    inkSheetCv.width = 960; inkSheetCv.height = 720;
    inkSheetCtx = inkSheetCv.getContext('2d');

    const rng = makeRng(2026);
    const splCols = ['rgb(158,112,74)', 'rgb(220,176,124)', 'rgb(114,76,48)', 'rgb(242,212,162)'];
    for (let i = 0; i < 48; i++) {
      const sp = 115 + rng() * 245;
      const ang = -1.35 + rng() * 2.15;
      splinters.push({
        vx: Math.cos(ang) * sp * (rng() > 0.18 ? 1.0 : -0.55),
        vy: Math.sin(ang) * sp - 55,
        w: 3 + (rng() * 6 | 0),
        h: 2 + (rng() * 3 | 0),
        rot0: rng() * 6.28,
        vrot: (rng() - 0.5) * 18,
        col: splCols[i % splCols.length],
        ox: (rng() - 0.5) * 10,
        oy: (rng() - 0.5) * 16
      });
    }
    for (let i = 0; i < 38; i++) {
      const sp = 200 + rng() * 300;
      const ang = -1.7 + rng() * 3.4;
      sparks.push({
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 35,
        len: 4 + (rng() * 8 | 0),
        col: i % 3 === 0 ? 'rgb(255,254,236)' : i % 3 === 1 ? 'rgb(255,196,76)' : 'rgb(255,112,42)'
      });
    }
    for (let i = 0; i < 16; i++) {
      dustPuffs.push({
        isFoot: i < 6,
        vx: (rng() - 0.5) * 60 + (i < 6 ? -26 : 44),
        vy: -16 - rng() * 38,
        r0: 3 + (rng() * 5 | 0)
      });
    }
    for (let i = 0; i < 26; i++) {
      speedLines.push({
        ang: (i / 26) * Math.PI * 2 + (rng() - 0.5) * 0.12,
        r0: 32 + rng() * 32,
        len: 65 + rng() * 110,
        thick: rng() > 0.45 ? 2 : 1
      });
    }
    for (let i = 0; i < 56; i++) {
      const ang = -0.65 + (rng() - 0.5) * 1.4 + (i % 3 === 0 ? Math.PI : 0);
      const dist = 24 + rng() * 290;
      inkDrops.push({
        x: Math.cos(ang) * dist + (rng() - 0.5) * 70,
        y: Math.sin(ang) * dist + (rng() - 0.5) * 60,
        r: 2 + rng() * 11,
        stretch: 1 + rng() * 2.4,
        rot: ang
      });
    }
    for (let i = 0; i < 18; i++) {
      hpShards.push({
        ox: (rng() - 0.5) * 48,
        oy: (rng() - 0.5) * 6,
        vx: (rng() - 0.5) * 110,
        vy: -40 - rng() * 90,
        sz: 2 + (rng() * 3 | 0)
      });
    }
    for (let i = 0; i < 18; i++) {
      pebbles.push({
        ox: (rng() - 0.5) * 26,
        vx: (rng() - 0.25) * 130 + 24,
        vy: -65 - rng() * 110,
        sz: 2 + (rng() * 3 | 0),
        col: i % 3 === 0 ? 'rgb(168,176,192)' : i % 3 === 1 ? 'rgb(112,120,140)' : 'rgb(76,82,102)'
      });
    }
    for (let i = 0; i < 24; i++) {
      embers.push({
        ox: (rng() - 0.5) * 32,
        oy: (rng() - 0.5) * 42,
        vx: 16 + rng() * 68,
        vy: -22 - rng() * 48,
        phase: rng() * 6.28,
        sz: i % 3 === 0 ? 2 : 1,
        col: i % 2 === 0 ? 'rgb(255,212,96)' : 'rgb(255,116,52)'
      });
    }
    ready = true;
    return true;
  }

  function renderSamuraiSprite(u, mode, styleOverride) {
    const surf = charSurf;
    surf.clear();
    const p = evaluatePixelPose(u, mode);
    const f = getModeFlags(mode);
    const ox = CHAR_OX, oy = CHAR_OY;

    const hipX = ox + p.hipX, hipY = oy + p.hipY;
    const shX = hipX + Math.sin(p.torsoTilt) * 24;
    const shY = hipY - Math.cos(p.torsoTilt) * 24;
    const headX = shX + Math.sin(p.torsoTilt * 0.65 + p.headTilt) * 8;
    const headY = shY - Math.cos(p.torsoTilt * 0.65 + p.headTilt) * 8;

    const fFootX = ox + p.frontFootX, fFootY = oy - 2;
    const bFootX = ox + p.backFootX, bFootY = oy - 2;
    const fKnee = solve2DIK(hipX + 3, hipY + 2, fFootX, fFootY, 21, 21, -1);
    const bKnee = solve2DIK(hipX - 4, hipY + 2, bFootX, bFootY, 21, 21, -1);

    // Rigid 3D Sword Axis projected from grip
    const rHandX = hipX + p.handX, rHandY = hipY + p.handY;
    const swordYawEff = p.swordYaw + 1.15;
    const pomPt = projectSword3D(rHandX, rHandY, swordYawEff, p.swordPitch, -13);
    const lHandPt = projectSword3D(rHandX, rHandY, swordYawEff, p.swordPitch, -7.2);
    const guardPt = projectSword3D(rHandX, rHandY, swordYawEff, p.swordPitch, 4.0);

    // 3D Shoulder Twist & Continuous Anatomical 2-Bone Arm IK
    const tw = p.torsoTwist;
    const lShX = shX - 4.5 * Math.cos(tw) + tw * 2.0, lShY = shY + 2.5;
    const rShX = shX + 4.5 * Math.cos(tw) - tw * 1.5, rShY = shY + 2.0;

    const armLift = p.handY < -26 ? -1 : 1;
    const lElb = solve2DIK(lShX, lShY, lHandPt.x, lHandPt.y, 15.5, 14.5, armLift);
    const rElb = solve2DIK(rShX, rShY, rHandX, rHandY, 15.5, 14.5, armLift);

    // --- 1) VERLET CLOTH-PHYSICS SCARF ---
    const scarf = simulateVerletScarf(u, mode, ox, oy);
    for (let i = 0; i < scarf.N - 3; i++) {
      const r0 = 2.1 - i * 0.24, r1 = 1.8 - i * 0.24;
      surf.capsule(scarf.x[i], scarf.y[i] + 2.2, scarf.x[i + 1] + 1.2, scarf.y[i + 1] + 3.0, Math.max(0.8, r0), Math.max(0.7, r1), PAL.scarfDark, PAL.scarfDark, PAL.scarfMid);
    }
    for (let i = 0; i < scarf.N - 1; i++) {
      const r0 = 3.0 - i * 0.26, r1 = 2.7 - i * 0.26;
      surf.capsule(scarf.x[i], scarf.y[i], scarf.x[i + 1], scarf.y[i + 1], Math.max(0.9, r0), Math.max(0.8, r1), PAL.scarfDark, PAL.scarfMid, PAL.scarfHi);
    }

    // --- 2) BACK LEG ---
    surf.capsule(hipX - 4, hipY + 1, bKnee[0], bKnee[1], 6.2, 4.9, PAL.clothDark, PAL.clothMid, PAL.clothHi);
    surf.capsule(bKnee[0], bKnee[1], bFootX, bFootY, 3.8, 2.9, PAL.armorDark, PAL.armorMid, PAL.armorHi);
    surf.pxPoly([[bFootX - 3, bFootY - 2], [bFootX + 8, bFootY - 1], [bFootX + 8, bFootY + 2], [bFootX - 4, bFootY + 2]], PAL.armorDark, PAL.armorMid, PAL.armorHi);

    // --- 3) BACK ARM & BACK HAND (under hilt) ---
    surf.capsule(lShX, lShY, lElb[0], lElb[1], 3.7, 3.0, PAL.clothDark, PAL.clothMid, PAL.clothHi);
    surf.capsule(lElb[0], lElb[1], lHandPt.x, lHandPt.y, 3.0, 2.4, PAL.armorDark, PAL.armorMid, PAL.armorHi);
    surf.capsule(lHandPt.x, lHandPt.y, lHandPt.x, lHandPt.y, 2.5, 2.5, PAL.armorDark, PAL.armorMid, PAL.armorSpec);

    // --- 4) FRONT LEG ---
    surf.capsule(hipX + 3, hipY + 1, fKnee[0], fKnee[1], 6.6, 5.2, PAL.clothDark, PAL.clothMid, PAL.clothHi);
    surf.capsule(fKnee[0], fKnee[1], fFootX, fFootY, 4.0, 3.0, PAL.armorDark, PAL.armorMid, PAL.armorHi);
    surf.pxPoly([[fFootX - 3, fFootY - 2], [fFootX + 9, fFootY - 1], [fFootX + 9, fFootY + 2], [fFootX - 4, fFootY + 2]], PAL.armorDark, PAL.armorMid, PAL.armorHi);

    // --- 5) TORSO CUIRASS & OBI ---
    const tNx = Math.cos(p.torsoTilt), tNy = Math.sin(p.torsoTilt);
    surf.pxPoly([
      [hipX - 8 * tNx, hipY - 8 * tNy], [hipX + 8 * tNx, hipY + 8 * tNy],
      [shX + 9.2 * tNx, shY + 9.2 * tNy], [shX - 8.2 * tNx, shY - 8.2 * tNy]
    ], PAL.armorDark, PAL.armorMid, PAL.armorHi);
    surf.capsule(hipX - 8 * tNx, hipY - 2, hipX + 8 * tNx, hipY - 1, 3.0, 3.0, PAL.scarfDark, PAL.scarfMid, PAL.scarfHi);
    surf.capsule(hipX + 5 * tNx, hipY - 1, hipX + 7 * tNx, hipY - 1, 2.1, 2.1, PAL.brassDark, PAL.brassMid, PAL.brassHi);
    surf.pxPoly([[hipX - 9, hipY + 1], [hipX + 9, hipY + 1], [hipX + 12, hipY + 12], [hipX - 11, hipY + 11]], PAL.armorDark, PAL.armorMid, PAL.armorHi);

    // --- 6) 100% RIGID STRAIGHT 3D PERSPECTIVE GREATSWORD (NO BENDING!) ---
    function drawSword3D() {
      const bLen = 74;
      const midPt = projectSword3D(rHandX, rHandY, swordYawEff, p.swordPitch, 4.0 + bLen * 0.84);
      const tipPt = projectSword3D(rHandX, rHandY, swordYawEff, p.swordPitch, 4.0 + bLen);

      const dxB = tipPt.x - guardPt.x, dyB = tipPt.y - guardPt.y;
      const bDist2D = Math.hypot(dxB, dyB) || 1;
      const perpX = -dyB / bDist2D, perpY = dxB / bDist2D;

      // Hilt & Brass Pommel + Tsuba
      surf.capsule(pomPt.x, pomPt.y, guardPt.x, guardPt.y, 1.9 * pomPt.persp, 2.1 * guardPt.persp, PAL.hiltDark, PAL.hiltMid, PAL.brassMid);
      surf.capsule(pomPt.x, pomPt.y, pomPt.x, pomPt.y, 2.3 * pomPt.persp, 2.3 * pomPt.persp, PAL.brassDark, PAL.brassMid, PAL.brassHi);
      const tsubaW = 5.0 * guardPt.persp;
      surf.capsule(guardPt.x - perpX * tsubaW, guardPt.y - perpY * tsubaW, guardPt.x + perpX * tsubaW, guardPt.y + perpY * tsubaW, 1.7 * guardPt.persp, 1.7 * guardPt.persp, PAL.brassDark, PAL.brassMid, PAL.brassHi);

      // Straight rigid blade with authentic 3D perspective width scaling (gPersp -> mPersp)
      const gTop = 2.0 * guardPt.persp, gBot = 2.6 * guardPt.persp;
      const mTop = 1.6 * midPt.persp,   mBot = 2.3 * midPt.persp;
      const bladePts = [
        [guardPt.x - perpX * gTop, guardPt.y - perpY * gTop],
        [midPt.x   - perpX * mTop, midPt.y   - perpY * mTop],
        [tipPt.x, tipPt.y],
        [midPt.x   + perpX * mBot, midPt.y   + perpY * mBot],
        [guardPt.x + perpX * gBot, guardPt.y + perpY * gBot]
      ];
      surf.pxPoly(bladePts, PAL.bladeDark, PAL.bladeMid, PAL.bladeWhite);
    }

    const swordBehindHead = p.handY < -24 && p.swordYaw < -0.3;
    if (swordBehindHead) drawSword3D();

    // --- 7) HEAD & CONICAL KASA HAT ---
    surf.capsule(headX, headY - 2, headX, headY + 3, 4.9, 4.5, PAL.clothDark, PAL.clothMid, PAL.clothHi);
    const hT = p.torsoTilt * 0.35 + p.headTilt + 0.10;
    const hCos = Math.cos(hT), hSin = Math.sin(hT);
    surf.pxPoly([
      [headX - hCos * 21 - hSin, headY - hSin * 21 + hCos],
      [headX + hSin * 11, headY - hCos * 11],
      [headX + hCos * 22 - hSin, headY + hSin * 22 + hCos],
      [headX + hCos * 15, headY + hSin * 15 + 2],
      [headX - hCos * 15, headY - hSin * 15 + 2]
    ], PAL.hatDark, PAL.hatMid, PAL.hatHi);

    if (!swordBehindHead) drawSword3D();

    // --- 8) LEAD RIGHT ARM, PAULDRON & GAUNTLET WRAPPED OVER HILT ---
    surf.capsule(rShX, rShY, rElb[0], rElb[1], 4.1, 3.2, PAL.clothDark, PAL.clothMid, PAL.clothHi);
    surf.pxPoly([[rShX - 5.2, rShY - 3.8], [rShX + 6.0, rShY - 2.8], [rShX + 5.2, rShY + 5.6], [rShX - 5.2, rShY + 4.8]], PAL.armorDark, PAL.armorMid, PAL.armorSpec);
    surf.capsule(rElb[0], rElb[1], rHandX, rHandY, 3.3, 2.6, PAL.armorDark, PAL.armorMid, PAL.armorHi);
    surf.capsule(rHandX - 0.8, rHandY - 0.5, rHandX + 1.0, rHandY + 0.5, 2.5, 2.5, PAL.armorDark, PAL.armorMid, PAL.armorSpec);

    const styleMode = styleOverride || (p.inImpactFrame ? 'impact' : 'normal');
    surf.finishOutline(PAL.outline, styleMode);

    // --- 9) 3D PERSPECTIVE CRESCENT SLASH ARC (Step 03+ 刀光!) ---
    if (f.smear && p.slashIntensity > 0.05 && p.smearSpan > 0.1 && styleMode !== 'ink_bw') {
      const smearA = Math.min(1, p.slashIntensity);
      const yawEnd = swordYawEff;
      const yawStart = yawEnd - p.smearSpan * 0.92;
      const pitchEnd = p.swordPitch;
      const pitchStart = p.swordPitch - p.smearSpan * 0.52;
      const steps = 62;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const yy = lerpNum(yawStart, yawEnd, frac);
        const pp = lerpNum(pitchStart, pitchEnd, frac);
        const rInner = lerpNum(68, 30, frac);
        const rOuter = 90;
        for (let rr = rInner; rr <= rOuter; rr += 1.2) {
          const pt = projectSword3D(rHandX, rHandY, yy, pp, rr);
          const edgeFrac = (rr - rInner) / Math.max(1, rOuter - rInner);
          if (edgeFrac > 0.75 && frac > 0.34) {
            surf.setPx(pt.x, pt.y, [255, 252, 236], Math.round(255 * smearA));
          } else if (edgeFrac > 0.44 && frac > 0.14) {
            const col = f.finisher ? [255, 210, 110] : [126, 232, 255];
            surf.setPx(pt.x, pt.y, col, Math.round(235 * frac * smearA));
          } else if (((Math.round(pt.x) + Math.round(pt.y)) & 1) === 0) {
            surf.setPx(pt.x, pt.y, [56, 152, 255], Math.round(175 * frac * smearA));
          }
        }
      }
    }

    surf.flush();
    return p;
  }

  // Render ONLY the exact 3D crescent slash arc onto slashSurf so it can be plucked right off the sword!
  function renderSlashOnly(u, mode) {
    slashSurf.clear();
    const p = evaluatePixelPose(u, mode);
    const f = getModeFlags(mode);
    const rHandX = CHAR_OX + p.hipX + p.handX;
    const rHandY = CHAR_OY + p.hipY + p.handY;
    const swordYawEff = p.swordYaw + p.torsoTwist * 0.45;
    if (f.smear && p.slashIntensity > 0.05 && p.smearSpan > 0.1) {
      const smearA = Math.min(1, p.slashIntensity);
      const yawEnd = swordYawEff;
      const yawStart = yawEnd - p.smearSpan * 0.92;
      const pitchEnd = p.swordPitch;
      const pitchStart = p.swordPitch - p.smearSpan * 0.52;
      const steps = 62;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const yy = lerpNum(yawStart, yawEnd, frac);
        const pp = lerpNum(pitchStart, pitchEnd, frac);
        const rInner = lerpNum(68, 30, frac);
        const rOuter = 90;
        for (let rr = rInner; rr <= rOuter; rr += 1.2) {
          const pt = projectSword3D(rHandX, rHandY, yy, pp, rr);
          const edgeFrac = (rr - rInner) / Math.max(1, rOuter - rInner);
          if (edgeFrac > 0.75 && frac > 0.34) {
            slashSurf.setPx(pt.x, pt.y, [255, 252, 236], Math.round(255 * smearA));
          } else if (edgeFrac > 0.44 && frac > 0.14) {
            const col = f.finisher ? [255, 210, 110] : [126, 232, 255];
            slashSurf.setPx(pt.x, pt.y, col, Math.round(235 * frac * smearA));
          } else if (((Math.round(pt.x) + Math.round(pt.y)) & 1) === 0) {
            slashSurf.setPx(pt.x, pt.y, [56, 152, 255], Math.round(175 * frac * smearA));
          }
        }
      }
    }
    slashSurf.flush();
  }

  function renderPostHalf(surf, u, mode, styleOverride, halfMode) {
    surf.clear();
    const f = getModeFlags(mode);
    const hasFlash = f.hitFlash && u >= HIT_TIME;
    const hitDt = hasFlash ? (u - HIT_TIME) : 0;
    const isHitFlash = hasFlash && hitDt < 0.115 && !styleOverride;
    const ox = 48, oy = 136;

    function allowY(x, y) {
      if (halfMode === 'all') return true;
      const yCut = (oy - 58) + (x - ox) * 0.36;
      return halfMode === 'top' ? (y < yCut) : (y >= yCut);
    }

    const postX0 = ox - 14, postX1 = ox + 14;
    if (halfMode !== 'top') {
      for (let y = oy - 11; y <= oy; y++) {
        const hw = 18 + Math.floor((y - (oy - 11)) * 0.5);
        for (let x = ox - hw; x <= ox + hw; x++) {
          const lit = -(x - ox) / hw * 0.55 - (y - (oy - 5)) / 12 * 0.4;
          const b = (BAYER2[((y & 1) << 1) | (x & 1)] - 1.5) * 0.16;
          surf.setPx(x, y, lit + b > 0.2 ? PAL.stoneHi : lit + b < -0.2 ? PAL.stoneDark : PAL.stoneMid, 255);
        }
      }
    }

    for (let y = oy - 114; y <= oy - 10; y++) {
      const topRound = y < oy - 110 ? (oy - 110 - y) : 0;
      const x0 = postX0 + topRound, x1 = postX1 - topRound;
      for (let x = x0; x <= x1; x++) {
        if (!allowY(x, y)) continue;
        const nx = (x - ox) / 14;
        const grain = Math.sin(x * 1.15 + Math.sin(y * 0.12) * 1.8) * 0.16;
        const lit = -nx * 0.65 + (y < oy - 108 ? 0.45 : 0) + grain;
        const b = (BAYER2[((y & 1) << 1) | (x & 1)] - 1.5) * 0.14;
        surf.setPx(x, y, lit + b > 0.28 ? PAL.woodHi : lit + b < -0.24 ? PAL.woodDark : PAL.woodMid, 255);
      }
    }

    const bands = [oy - 96, oy - 28];
    for (let bi = 0; bi < bands.length; bi++) {
      const by0 = bands[bi];
      for (let y = by0; y < by0 + 10; y++) {
        for (let x = postX0 - 1; x <= postX1 + 1; x++) {
          if (!allowY(x, y)) continue;
          const lit = -(x - ox) / 15 * 0.6 + (y === by0 + 1 ? 0.35 : 0);
          surf.setPx(x, y, lit > 0.22 ? PAL.ironHi : lit < -0.22 ? PAL.ironDark : PAL.ironMid, 255);
        }
      }
      for (let rx = -9; rx <= 9; rx += 9) {
        if (allowY(ox + rx, by0 + 5)) {
          surf.setPx(ox + rx, by0 + 5, PAL.bladeWhite, 255);
          surf.setPx(ox + rx + 1, by0 + 5, PAL.ironDark, 255);
        }
      }
    }

    // Strictly cumulative damage stage carried forward across Steps 01 -> 12!
    const dmgStage = (f.lv === 12) ? 11 : (u >= HIT_TIME ? f.lv : Math.max(0, f.lv - 1));

    for (let y = oy - 78; y <= oy - 40; y++) {
      const strand = Math.floor((y - (oy - 78)) / 4);
      const localY = (y - (oy - 78)) % 4;
      for (let x = postX0 - 2; x <= postX1 + 2; x++) {
        if (!allowY(x, y)) continue;
        const cutY = (oy - 58) + (x - ox) * 0.36;
        // Progressive rope severing as cumulative slashes pile up
        const ropeCutW = dmgStage >= 9 ? 4.4 : dmgStage >= 5 ? 3.2 : dmgStage >= 3 ? 2.1 : dmgStage >= 1 ? 1.0 : 0;
        const cutReachX = postX0 + Math.min(29, 5 + dmgStage * 2.5);
        if (ropeCutW > 0 && x <= cutReachX && Math.abs(y - cutY) < ropeCutW) continue;
        const twist = Math.sin((x + strand * 2.5) * 0.65) * 0.22;
        const lit = -(x - ox) / 16 * 0.55 + (localY === 0 ? 0.35 : localY === 3 ? -0.45 : 0) + twist;
        surf.setPx(x, y, lit > 0.22 ? PAL.ropeHi : lit < -0.24 ? PAL.ropeDark : PAL.ropeMid, 255);
      }
    }

    // Cumulative physical carving, wood chipping, stress cracks & ember fissures
    if (dmgStage >= 1 && halfMode === 'all') {
      const freshGlow = (u >= HIT_TIME) ? Math.max(0, 1 - hitDt / 1.1) : 0;
      const persistEmber = dmgStage >= 11 ? 0.85 : dmgStage >= 10 ? 0.45 : 0;
      const glow = Math.max(freshGlow * (dmgStage >= 5 ? 0.9 : 0.3), persistEmber);
      const cutEnd = Math.min(postX1 + 1, Math.round(postX0 + 3 + dmgStage * 2.45));

      // Carve diagonal gash deeper each stage
      for (let x = postX0 - 2; x <= cutEnd; x++) {
        const wy = Math.round((oy - 58) + (x - ox) * 0.36);
        // Chip out left-edge V-notch once dmgStage >= 3
        if (dmgStage >= 3 && x <= postX0 + Math.min(8, dmgStage - 1)) {
          surf.setPx(x, wy - 1, [0, 0, 0], 0);
          surf.setPx(x, wy, [0, 0, 0], 0);
          if (dmgStage >= 7) surf.setPx(x, wy + 1, [0, 0, 0], 0);
        } else {
          surf.setPx(x, wy - 2, PAL.woodCore, 255);
          surf.setPx(x, wy - 1, glow > 0.22 ? PAL.emberHot : PAL.outline, 255);
          surf.setPx(x, wy, glow > 0.14 ? PAL.emberMid : PAL.outline, 255);
          if (dmgStage >= 5) surf.setPx(x, wy + 1, glow > 0.28 ? PAL.emberDark : PAL.woodDark, 255);
          if (dmgStage >= 8) surf.setPx(x, wy + 2, PAL.woodCore, 255);
        }
      }

      // Secondary upper diagonal scar from Step 04+
      if (dmgStage >= 4) {
        const s2End = Math.min(postX0 + 16, postX0 + 4 + dmgStage);
        for (let x = postX0 - 1; x <= s2End; x++) {
          const sy = Math.round((oy - 82) + (x - ox) * 0.28);
          surf.setPx(x, sy, PAL.outline, 255);
          surf.setPx(x, sy + 1, PAL.woodCore, 255);
        }
      }

      // Vertical stress cracks radiating from the gash (Step 06+)
      if (dmgStage >= 6) {
        const crackLen = Math.min(28, (dmgStage - 4) * 4);
        for (let dy = 3; dy <= crackLen; dy++) {
          const zig = (dy % 4 < 2) ? 0 : 1;
          surf.setPx(ox - 5 + zig, oy - 58 - dy, PAL.outline, 255);
          surf.setPx(ox + 3 - zig, oy - 56 + dy, PAL.outline, 255);
          if (dmgStage >= 10 && dy < 14) {
            surf.setPx(ox - 4 + zig, oy - 58 - dy, PAL.emberMid, 255);
          }
        }
      }

      // Chipped-out right bark chunk (Step 07+) & cracked stone base (Step 06+)
      if (dmgStage >= 7) {
        for (let dy = -3; dy <= 2; dy++) {
          for (let dx = 0; dx < (dmgStage >= 10 ? 4 : 2); dx++) {
            surf.setPx(postX1 - dx, oy - 48 + dy, [0, 0, 0], 0);
          }
        }
      }
      if (dmgStage >= 6) {
        for (let i = 0; i < 8; i++) {
          surf.setPx(ox - 6 + i, oy - 9 + (i >> 1), PAL.outline, 255);
          if (dmgStage >= 9) surf.setPx(ox + 9 - i, oy - 8 + (i >> 1), PAL.outline, 255);
        }
      }

      // Frayed loose rope threads hanging off the cut (Step 04+)
      if (dmgStage >= 4) {
        const frayLen = Math.min(9, 2 + dmgStage);
        for (let i = 0; i < frayLen; i++) {
          surf.setPx(postX0 - 3 - (i >> 1), oy - 62 + i, PAL.ropeHi, 255);
          if (dmgStage >= 8) surf.setPx(postX1 + 2 + (i >> 2), oy - 52 + i, PAL.ropeDark, 255);
        }
      }
    }

    if (halfMode !== 'all') {
      for (let x = postX0; x <= postX1; x++) {
        const wy = Math.round((oy - 58) + (x - ox) * 0.36);
        const yy = halfMode === 'top' ? wy - 1 : wy;
        surf.setPx(x, yy, styleOverride === 'ink_bw' ? [255, 255, 255] : PAL.woodCore, 255);
      }
    }

    const styleMode = styleOverride || (isHitFlash ? 'hitflash' : 'normal');
    surf.finishOutline(PAL.outline, styleMode);
    surf.flush();
  }

  // HP BAR IS PERMANENTLY PRESENT FROM STEP 01 ONWARDS!
  // Steps 01-10: clean plain red bar ticking down (shows hit landed even in Step 01!)
  // Step 11 CRIT HIT: huge chunk drop + white delayed trail + violent shake + flash!
  function drawPostHPBar(ctx, postWorldX, postTopY, u, mode, isInkBW, isShattered, shatterDt) {
    const f = getModeFlags(mode);
    const bw = 54, bh = 7;
    const hit = u >= HIT_TIME;
    const hitDt = hit ? (u - HIT_TIME) : 0;

    let endHP = 1.0, trailHP = 1.0, shakeX = 0, shakeY = 0, flash = false;
    if (mode === 'finisher') {
      endHP = hit ? 0.0 : 0.36;
      trailHP = hit ? lerpNum(0.36, 0.0, easeOutCubic(Math.min(1, hitDt / 0.30))) : 0.36;
      flash = hit && hitDt < 0.12;
    } else if (f.critJuice) {
      endHP = hit ? 0.14 : 0.85;
      trailHP = hit ? lerpNum(0.85, 0.14, easeOutCubic(Math.min(1, Math.max(0, hitDt - 0.26) / 0.58))) : 0.85;
      if (hit && hitDt < 0.36) {
        const d = Math.exp(-7.0 * hitDt);
        shakeX = Math.sin(hitDt * 260) * 4.6 * d;
        shakeY = Math.cos(hitDt * 300) * 2.8 * d;
      }
      flash = hit && hitDt < 0.12;
    } else {
      // Plain permanent HP bar (Step 01..10): flat tick down, no fancy crit trail
      endHP = hit ? 0.72 : 1.0;
      trailHP = endHP;
    }

    const bx = Math.round(postWorldX - bw / 2 + shakeX);
    const by = Math.round(postTopY - 11 + shakeY);

    if (isShattered) {
      const dt = Math.max(0.02, shatterDt);
      for (let i = 0; i < hpShards.length; i++) {
        const sh = hpShards[i];
        const sx = Math.round(postWorldX + sh.ox + sh.vx * dt);
        const sy = Math.round(by + 3 + sh.oy + sh.vy * dt + 220 * dt * dt);
        ctx.fillStyle = isInkBW ? 'rgb(16,16,18)' : (i % 3 === 0 ? 'rgb(255,96,96)' : 'rgb(240,244,255)');
        ctx.fillRect(sx, sy, sh.sz, sh.sz);
      }
      return;
    }

    ctx.fillStyle = isInkBW ? 'rgb(14,14,16)' : (flash ? 'rgb(255,255,255)' : 'rgb(12,14,26)');
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = isInkBW ? 'rgb(245,242,235)' : 'rgb(34,24,42)';
    ctx.fillRect(bx, by, bw, bh);

    const trailW = Math.round(bw * trailHP);
    if (trailW > 0) {
      ctx.fillStyle = isInkBW ? 'rgb(140,140,145)' : 'rgb(255,244,200)';
      ctx.fillRect(bx, by, trailW, bh);
    }

    const fillW = Math.round(bw * endHP);
    if (fillW > 0) {
      ctx.fillStyle = isInkBW ? 'rgb(18,18,22)' : (flash ? 'rgb(255,255,255)' : 'rgb(236,44,62)');
      ctx.fillRect(bx, by, fillW, bh);
      ctx.fillStyle = isInkBW ? 'rgb(90,90,96)' : 'rgb(255,126,122)';
      ctx.fillRect(bx, by, fillW, 2);
    }

    ctx.fillStyle = isInkBW ? 'rgb(244,240,232)' : 'rgba(12,14,26,0.55)';
    for (let q = 1; q <= 3; q++) {
      ctx.fillRect(bx + Math.round(bw * q * 0.25), by, 1, bh);
    }
  }

  function evaluate2DCamera(u, mode, camPreset) {
    let camX = 16, camY = -44, zoom = 1.04, shakeX = 0, shakeY = 0, roll = 0;
    const f = getModeFlags(mode);
    const hasHit = u >= HIT_TIME;
    const hitDt = hasHit ? (u - HIT_TIME) : 0;

    if (camPreset === 'wide_flat') {
      // Step 01: Distant flat clinical framing — makes raw attack feel extra weak
      camX = 28; camY = -46; zoom = 0.78;
    } else if (camPreset === 'samurai_mcu') {
      // Step 02: Medium Close-Up focused tightly on samurai coil, torso twist & 3D straight sword
      const k = smooth01(Math.min(1, u / 1.15));
      camX = lerpNum(2, 20, k); camY = -46; zoom = 1.24;
    } else if (camPreset === 'arc_mid') {
      // Step 03 & 04: Wide-mid with dynamic horizontal follow pan for slash arc & afterimages
      const pan = u < SMEAR_START ? 0 : smooth01(Math.min(1, (u - SMEAR_START) / 0.25));
      camX = lerpNum(14, 34, pan); camY = -45; zoom = 0.98;
    } else if (camPreset === 'contact_cu') {
      // Step 05 & 06: Tight Impact Contact Close-Up right on sword-meets-post!
      camX = 44; camY = -50; zoom = 1.34;
    } else if (camPreset === 'low_wide') {
      // Step 07: Low-angle mid-wide framing to showcase full spark & debris trajectory
      camX = 36; camY = -54; zoom = 1.04;
    } else if (camPreset === 'target_cu') {
      // Step 08: Wooden Post Target Close-Up — highlights squash, tilt, knockback & HP drop
      camX = 64; camY = -52; zoom = 1.32;
    } else if (camPreset === 'power_center') {
      // Step 09: Balanced center power shot + punchy bass bounce on impact
      camX = 30; camY = -46;
      const bounce = (hasHit && hitDt < 0.24) ? Math.exp(-10 * hitDt) * 0.14 : 0;
      zoom = 1.10 + bounce;
    } else if (camPreset === 'cinematic') {
      // Step 10: Full Cinematic Camera — whip-pan + push-in zoom + Dutch tilt + slow-mo pull-out
      if (u < COIL_START) {
        camX = 14; camY = -46; zoom = 0.96; roll = 0;
      } else if (u < SMEAR_START) {
        const k = smooth01((u - COIL_START) / (SMEAR_START - COIL_START));
        camX = lerpNum(14, -8, k); camY = lerpNum(-46, -40, k); zoom = lerpNum(0.96, 1.30, k);
        roll = lerpNum(0, -0.042, k);
      } else if (u < HIT_TIME) {
        const k = (u - SMEAR_START) / (HIT_TIME - SMEAR_START);
        camX = lerpNum(-8, 46, k); camY = lerpNum(-40, -48, k); zoom = lerpNum(1.30, 1.54, k);
        roll = lerpNum(-0.042, 0.048, k);
      } else if (u < 1.35) {
        const dt = u - HIT_TIME;
        camX = 48; camY = -48;
        zoom = 1.58 - easeOutCubic(Math.min(1, dt / 0.48)) * 0.20;
        roll = 0.048 * Math.exp(-4.5 * dt);
      } else {
        const k = smoother01(Math.min(1, (u - 1.35) / 0.55));
        camX = lerpNum(48, 20, k); camY = -45; zoom = lerpNum(1.38, 1.02, k); roll = 0;
      }
    } else if (camPreset === 'crit_ecu') {
      // Step 11: Extreme CRIT Snap-Zoom right into the CRIT! -999 burst
      if (u < SMEAR_START) {
        const k = smooth01(u / SMEAR_START);
        camX = lerpNum(18, -4, k); camY = -44; zoom = lerpNum(1.04, 1.28, k); roll = -0.025 * k;
      } else if (u < HIT_TIME) {
        const k = (u - SMEAR_START) / (HIT_TIME - SMEAR_START);
        camX = lerpNum(-4, 52, k); camY = -52; zoom = lerpNum(1.28, 1.62, k); roll = lerpNum(-0.025, 0.055, k);
      } else {
        const dt = u - HIT_TIME;
        camX = 52; camY = -52;
        zoom = 1.64 - easeOutCubic(Math.min(1, dt / 0.55)) * 0.28;
        roll = 0.055 * Math.exp(-5.0 * dt);
      }
    } else if (camPreset === 'finisher') {
      if (u < SMEAR_START) {
        const k = smooth01(u / SMEAR_START);
        camX = lerpNum(16, -10, k); camY = lerpNum(-46, -40, k); zoom = lerpNum(1.06, 1.44, k);
      } else if (u < HIT_TIME) {
        const k = (u - SMEAR_START) / (HIT_TIME - SMEAR_START);
        camX = lerpNum(-10, 44, k); camY = -42; zoom = lerpNum(1.44, 1.56, k);
      } else {
        const dt = u - HIT_TIME;
        camX = 46; camY = -42;
        zoom = 1.58 + Math.min(0.08, dt * 0.04);
      }
    }

    // Apply microShake (Step 06+) or full camShake (Step 10+)
    if (hasHit && hitDt < 0.30) {
      if (f.camShake || camPreset === 'finisher') {
        const sh = 12.5 * Math.exp(-7.2 * hitDt);
        shakeX = Math.sin(hitDt * 180) * sh + Math.cos(hitDt * 255) * sh * 0.45;
        shakeY = Math.cos(hitDt * 205) * sh * 0.72;
      } else if (f.microShake) {
        const sh = 8.4 * Math.exp(-8.2 * hitDt);
        shakeX = Math.sin(hitDt * 190) * sh;
        shakeY = Math.cos(hitDt * 215) * sh * 0.72;
      }
    }

    return { camX: camX + shakeX, camY: camY + shakeY, zoom, roll };
  }

  function drawSceneInto(ctx, u, mode, camPreset, screenCx, screenCy, baseScale, bloomBeat) {
    const f = getModeFlags(mode);
    const p = renderSamuraiSprite(u, mode, null);
    renderPostHalf(postSurf, u, mode, null, 'all');
    const cam = evaluate2DCamera(u, mode, camPreset);

    const hasFlash = f.hitFlash && u >= HIT_TIME;
    const hasStop = f.hitStop && u >= HIT_TIME;
    const hitDt = u >= HIT_TIME ? (u - HIT_TIME) : 0;
    const releaseDt = hasStop ? Math.max(0, u - HITSTOP_END) : 0;
    const postWorldX = 82;
    const impactX = postWorldX - 6;
    const impactY = -58;

    ctx.save();

    // --- STEP 05+: HIT-FLASH & RADIAL CONTRAST VIGNETTE ---
    if (hasFlash && hitDt < 0.30) {
      const vg = Math.max(0, 1 - hitDt / 0.30);
      if (p.inImpactFrame || (mode === 's5_flash' && hitDt < 0.08)) {
        ctx.fillStyle = 'rgba(255, 250, 232, ' + (0.28 * vg).toFixed(2) + ')';
        ctx.fillRect(0, 0, 960, 720);
      } else {
        const gr = ctx.createRadialGradient(screenCx + 80, screenCy - 30, 80, screenCx + 80, screenCy - 30, 560);
        gr.addColorStop(0, 'rgba(255, 236, 170, ' + (0.18 * vg).toFixed(2) + ')');
        gr.addColorStop(0.55, 'rgba(10, 12, 36, 0)');
        gr.addColorStop(1, 'rgba(4, 6, 22, ' + (0.34 * vg).toFixed(2) + ')');
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, 960, 720);
      }
    }

    ctx.imageSmoothingEnabled = false;
    const sc = baseScale * cam.zoom;
    ctx.translate(Math.round(screenCx), Math.round(screenCy));
    if (cam.roll) ctx.rotate(cam.roll);
    ctx.scale(sc, sc);
    ctx.translate(-cam.camX, -cam.camY);

    // --- ENVIRONMENT ALWAYS PRESENT FROM STEP 01 ---
    ctx.fillStyle = 'rgba(6, 10, 32, 0.44)';
    ctx.fillRect(Math.round(p.hipX - 28), -2, 68, 4);
    ctx.fillRect(postWorldX - 24, -2, 48, 4);

    const gust = (f.postReact && u >= HIT_TIME) ? Math.exp(-3.4 * hitDt) * Math.sin(hitDt * 22 + 0.6) : 0;
    for (let g = 0; g < grassTufts.length; g++) {
      const gt = grassTufts[g];
      const bend = gt.lean * (f.postReact && u >= HIT_TIME ? (10 * Math.exp(-3.0 * hitDt) + gust * 4) : Math.sin(u * 2.8 + g) * 1.2);
      for (let b = -1; b <= 1; b++) {
        const bx = gt.x + b * 3;
        const bh = gt.h - Math.abs(b) * 2;
        for (let y = 0; y < bh; y++) {
          const frac = y / bh;
          const px = Math.round(bx + bend * frac * frac);
          const py = -y - 1;
          ctx.fillStyle = y > bh * 0.55 ? 'rgb(94, 212, 162)' : 'rgb(42, 134, 118)';
          ctx.fillRect(px, py, 2, 2);
        }
      }
    }

    // Strictly cumulative ground cracks & fallen wood-chip debris across Steps 01 -> 12!
    const sceneDmg = (f.lv === 12) ? 11 : (u >= HIT_TIME ? f.lv : Math.max(0, f.lv - 1));
    if (sceneDmg >= 6) {
      const baseCk = Math.min(1, (sceneDmg - 5) / 5.0);
      const freshCk = (f.postReact && u >= HIT_TIME) ? easeOutCubic(Math.min(1, hitDt / 0.14)) : 0;
      const ck = Math.max(baseCk, freshCk);
      ctx.fillStyle = 'rgb(12, 16, 40)';
      const crackRays = [
        [-1, 0, 44], [1, 0, 50], [-0.85, 0.22, 36], [0.85, 0.24, 40], [-0.45, -0.18, 26], [0.55, -0.16, 28]
      ];
      for (let r = 0; r < crackRays.length; r++) {
        const ray = crackRays[r];
        const len = ray[2] * ck;
        for (let d = 4; d < len; d += 3) {
          const zig = ((d * 3 + r) % 2 === 0 ? 1 : -1) * (d > 14 ? 1 : 0);
          ctx.fillRect(Math.round(postWorldX + ray[0] * d), Math.round(ray[1] * d + zig) - 1, 3, 2);
        }
      }
    }
    if (sceneDmg >= 3) {
      // Persistent fallen wood chips & scorched splinters piling up around the post base
      const chipCount = Math.min(20, (sceneDmg - 2) * 2 + 2);
      for (let ci = 0; ci < chipCount; ci++) {
        const seed = (ci * 37 + 13) % 97;
        const cx = postWorldX - 28 + (seed % 64);
        const cy = -2 + ((ci * 17) % 5);
        const cw = 2 + (ci % 3);
        const ch = 1 + (ci % 2);
        ctx.fillStyle = (sceneDmg >= 10 && ci % 5 === 0) ? 'rgb(255, 148, 52)' : (ci % 2 === 0 ? 'rgb(168, 114, 72)' : 'rgb(88, 54, 34)');
        ctx.fillRect(Math.round(cx), Math.round(cy), cw, ch);
      }
    }

    if (f.coil && p.chargeGlow > 0.05 && u < SMEAR_START) {
      const cg = p.chargeGlow;
      ctx.fillStyle = 'rgba(126, 232, 255, ' + (0.50 * cg).toFixed(2) + ')';
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + u * 5.0;
        const rr = 34 * (1 - ((u * 4.2 + i * 0.17) % 1));
        ctx.fillRect(Math.round(p.hipX - 4 + Math.cos(ang) * rr), Math.round(p.hipY - 12 + Math.sin(ang) * rr), 2, 2);
      }
    }

    // --- STEP 08+: TARGET HIT REACTION (Knockback) ---
    let postRot = 0, postJitX = 0, postKnockX = 0, postScaleX = 1.0, postScaleY = 1.0;
    if (f.postReact && u >= HIT_TIME) {
      if (u < HITSTOP_END) {
        postJitX = Math.sin(hitDt * 340) * 3.2;
        postRot = 0.06;
        postScaleX = 0.86; postScaleY = 1.09;
      } else {
        postKnockX = 14.0 * easeOutCubic(Math.min(1, releaseDt / 0.16)) * (1 - 0.55 * smoother01(Math.min(1, Math.max(0, releaseDt - 0.35) / 0.65)));
        postRot = 0.34 * Math.exp(-3.4 * releaseDt) * Math.cos(releaseDt * 18.0);
        const sq = Math.exp(-7.8 * releaseDt) * Math.sin(releaseDt * 24.0);
        postScaleX = 1 + sq * 0.12;
        postScaleY = 1 - sq * 0.09;
      }
    } else if (hasFlash && hitDt < 0.14) {
      postJitX = Math.sin(hitDt * 240) * 1.4 * (1 - hitDt / 0.14);
    }

    ctx.save();
    ctx.translate(postWorldX + postJitX + postKnockX, 0);
    ctx.rotate(postRot);
    ctx.scale(postScaleX, postScaleY);
    ctx.drawImage(postSurf.cnv, -48, -136);
    ctx.restore();

    // --- PERMANENT HP BAR (ALWAYS VISIBLE FROM STEP 01!) ---
    drawPostHPBar(ctx, postWorldX + postJitX + postKnockX, -118, u, mode, false, false, 0);

    // --- STEP 04+: CYAN PIXEL AFTERIMAGES & SPEED STREAKS ---
    if (f.afterimg && u >= SMEAR_START && u < HIT_TIME + 0.34) {
      const ghostOffsets = [
        { dx: -26, dy: -2, a: 0.20 },
        { dx: -16, dy: -1, a: 0.34 },
        { dx: -8,  dy: 0,  a: 0.50 }
      ];
      const fadeG = u < HIT_TIME ? 1.0 : Math.max(0, 1 - (u - HIT_TIME) / 0.34);
      for (let g = 0; g < ghostOffsets.length; g++) {
        const gh = ghostOffsets[g];
        ctx.save();
        ctx.globalAlpha = gh.a * fadeG;
        ctx.filter = 'hue-rotate(155deg) brightness(1.65)';
        ctx.drawImage(charSurf.cnv, -CHAR_OX + gh.dx, -CHAR_OY + gh.dy);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(130, 236, 255, ' + (0.68 * fadeG).toFixed(2) + ')';
      for (let s = 0; s < 7; s++) {
        const sy = -14 - s * 10;
        const sw = 18 + (s % 3) * 14;
        ctx.fillRect(Math.round(p.hipX - 44 - (s % 2) * 12), sy, sw, 2);
      }
    }

    // Samurai Sprite (UNCLIPPED 320x260)
    ctx.drawImage(charSurf.cnv, -CHAR_OX, -CHAR_OY);

    // --- STEP 07+: DEDICATED PARTICLES & SPARKS ---
    if (f.particles && u >= HIT_TIME) {
      if (hitDt < 0.22) {
        const fl = 1 - hitDt / 0.22;
        const outerR = 26 + fl * 52;
        const diagR = 16 + fl * 32;
        const innerR = 4 + fl * 6;
        const bloom = ctx.createRadialGradient(impactX, impactY, 2, impactX, impactY, outerR * 0.9);
        bloom.addColorStop(0, 'rgba(255, 254, 240, ' + (0.85 * fl).toFixed(2) + ')');
        bloom.addColorStop(0.35, 'rgba(255, 196, 76, ' + (0.45 * fl).toFixed(2) + ')');
        bloom.addColorStop(1, 'rgba(255, 140, 32, 0)');
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(impactX, impactY, outerR * 0.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 254, 240, ' + (0.98 * fl).toFixed(2) + ')';
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + 0.18;
          const r = (i % 2 === 1) ? innerR : (i % 4 === 0 ? outerR : diagR);
          const sx = impactX + Math.cos(ang) * r;
          const sy = impactY + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      }

      if (hitDt < 0.38) {
        for (let ring = 0; ring < 2; ring++) {
          const rDt = hitDt - ring * 0.045;
          if (rDt <= 0 || rDt > 0.32) continue;
          const rk = easeOutCubic(rDt / 0.32);
          const rr = 8 + rk * (ring === 0 ? 58 : 42);
          const ra = Math.max(0, 1 - rk);
          ctx.fillStyle = ring === 0
            ? ('rgba(255, 252, 232, ' + (ra * 0.94).toFixed(2) + ')')
            : ('rgba(120, 230, 255, ' + (ra * 0.85).toFixed(2) + ')');
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * Math.PI * 2;
            ctx.fillRect(Math.round(impactX + Math.cos(a) * rr * 0.72) - 1, Math.round(impactY + Math.sin(a) * rr) - 1, 2, 2);
          }
        }
      }

      if (hitDt < 0.48) {
        const al = Math.max(0, 1 - hitDt / 0.48);
        ctx.globalAlpha = al;
        for (let i = 0; i < sparks.length; i++) {
          const sk = sparks[i];
          const sx = impactX + sk.vx * hitDt;
          const sy = Math.min(-2, impactY + sk.vy * hitDt + 195 * hitDt * hitDt);
          ctx.fillStyle = sk.col;
          ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
          ctx.fillRect(Math.round(sx - sk.vx * 0.014), Math.round(sy - sk.vy * 0.014), 2, 2);
        }
        ctx.globalAlpha = 1.0;
      }

      if (releaseDt > 0 && releaseDt < 1.35) {
        const al = Math.max(0, 1 - Math.max(0, releaseDt - 0.85) / 0.50);
        ctx.globalAlpha = al;
        for (let i = 0; i < splinters.length; i++) {
          const sp = splinters[i];
          const sx = impactX + sp.ox + sp.vx * releaseDt;
          const sy = Math.min(-2, impactY + sp.oy + sp.vy * releaseDt + 320 * releaseDt * releaseDt);
          ctx.save();
          ctx.translate(Math.round(sx), Math.round(sy));
          ctx.rotate(sp.rot0 + sp.vrot * releaseDt);
          ctx.fillStyle = 'rgb(12,14,26)';
          ctx.fillRect(-sp.w * 0.5 - 1, -sp.h * 0.5 - 1, sp.w + 2, sp.h + 2);
          ctx.fillStyle = sp.col;
          ctx.fillRect(-sp.w * 0.5, -sp.h * 0.5, sp.w, sp.h);
          ctx.restore();
        }
        ctx.globalAlpha = 1.0;
      }

      for (let i = 0; i < dustPuffs.length; i++) {
        const dp = dustPuffs[i];
        const dt = dp.isFoot ? (u - SMEAR_START) : hitDt;
        if (dt > 0 && dt < 0.78) {
          const k = dt / 0.78;
          const bx = dp.isFoot ? -12 : (postWorldX - 6);
          const by = -4;
          const sz = Math.round((dp.r0 + 2) * (1 + k * 2.4));
          ctx.fillStyle = 'rgba(232, 226, 212, ' + ((1 - k) * (1 - k) * 0.62).toFixed(2) + ')';
          ctx.fillRect(Math.round(bx + dp.vx * dt) - (sz >> 1), Math.round(by + dp.vy * dt * 0.65) - (sz >> 1), sz, sz);
        }
      }
      if (hitDt > 0 && hitDt < 1.15) {
        const pa = Math.max(0, 1 - Math.max(0, hitDt - 0.70) / 0.45);
        ctx.globalAlpha = pa;
        for (let i = 0; i < pebbles.length; i++) {
          const pb = pebbles[i];
          const px = postWorldX + pb.ox + pb.vx * hitDt;
          let py = pb.vy * hitDt + 280 * hitDt * hitDt;
          if (py > -2) py = -2 - Math.abs(py + 2) * 0.28;
          ctx.fillStyle = 'rgb(12,14,26)';
          ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, pb.sz + 2, pb.sz + 2);
          ctx.fillStyle = pb.col;
          ctx.fillRect(Math.round(px), Math.round(py), pb.sz, pb.sz);
        }
        ctx.globalAlpha = 1.0;
      }
    }

    // --- STEP 09: SOUND IMPACT WAVEFORM BAR ---
    if (f.sfxMeter) {
      const bars = 24;
      const energy = u < SMEAR_START ? 0.08
        : u < HIT_TIME ? 0.42
        : Math.max(0.08, Math.exp(-3.2 * hitDt));
      for (let b = 0; b < bars; b++) {
        const distC = Math.abs(b - (bars - 1) * 0.5) / (bars * 0.5);
        const wave = 0.55 + 0.45 * Math.sin(u * 48 + b * 1.15);
        const bh = Math.max(2, Math.round((1 - distC * 0.55) * 16 * energy * wave));
        const bx = -44 + b * 8;
        ctx.fillStyle = energy > 0.55 ? 'rgb(255, 220, 102)' : 'rgb(112, 234, 255)';
        ctx.fillRect(bx, 6, 5, bh);
      }
    }

    // --- STEP 10+: RADIAL ANIME SPEEDLINES ---
    if (f.camShake && hasStop && hitDt < 0.24) {
      const slA = Math.max(0, 1 - hitDt / 0.24);
      ctx.fillStyle = p.inImpactFrame ? 'rgba(255,254,236,0.95)' : ('rgba(176,240,255,' + (slA * 0.78).toFixed(2) + ')');
      for (let i = 0; i < speedLines.length; i++) {
        const sl = speedLines[i];
        const rStart = sl.r0 + hitDt * 150;
        const rEnd = rStart + sl.len * slA;
        for (let d = rStart; d < rEnd; d += 5) {
          ctx.fillRect(Math.round(impactX + Math.cos(sl.ang) * d), Math.round(impactY + Math.sin(sl.ang) * d), sl.thick, sl.thick);
        }
      }
    }

    // --- STEP 11+: CRIT EFFECT (Floating Embers & Pixel CRIT! -999) ---
    if (f.critJuice && hitDt > 0) {
      if (hitDt < 1.30) {
        const ea = Math.max(0, 1 - hitDt / 1.30);
        ctx.globalAlpha = ea;
        for (let i = 0; i < embers.length; i++) {
          const em = embers[i];
          const ex = impactX + em.ox + em.vx * hitDt + Math.sin(hitDt * 7 + em.phase) * 6;
          const ey = impactY + em.oy + em.vy * hitDt;
          ctx.fillStyle = em.col;
          ctx.fillRect(Math.round(ex), Math.round(ey), em.sz, em.sz);
        }
        ctx.globalAlpha = 1.0;
      }
      if (hitDt < 0.92) {
        const na = Math.max(0, 1 - Math.max(0, hitDt - 0.52) / 0.40);
        const bounce = easeOutCubic(Math.min(1, hitDt / 0.14));
        const popY = impactY - 18 - bounce * 14 + hitDt * 6;
        const popX = impactX + 34 + bounce * 8;
        const GLYPHS = {
          'C': ['0111','1000','1000','1000','0111'],
          'R': ['1110','1001','1110','1010','1001'],
          'I': ['111','010','010','010','111'],
          'T': ['111','010','010','010','010'],
          '!': ['1','1','1','0','1'],
          '-': ['000','000','111','000','000'],
          '9': ['1111','1001','1111','0001','1111']
        };
        function drawPxWord(word, cx, cy, pxSz, col) {
          let totalW = 0;
          for (let i = 0; i < word.length; i++) totalW += (GLYPHS[word[i]][0].length + 1) * pxSz;
          let curX = Math.round(cx - (totalW - pxSz) * 0.5);
          for (let i = 0; i < word.length; i++) {
            const g = GLYPHS[word[i]];
            for (let r = 0; r < g.length; r++) {
              for (let colI = 0; colI < g[r].length; colI++) {
                if (g[r][colI] === '1') {
                  ctx.fillStyle = 'rgb(12, 14, 26)';
                  ctx.fillRect(curX + colI * pxSz - 1, Math.round(cy) + r * pxSz - 1, pxSz + 2, pxSz + 2);
                }
              }
            }
            for (let r = 0; r < g.length; r++) {
              for (let colI = 0; colI < g[r].length; colI++) {
                if (g[r][colI] === '1') {
                  ctx.fillStyle = col;
                  ctx.fillRect(curX + colI * pxSz, Math.round(cy) + r * pxSz, pxSz, pxSz);
                }
              }
            }
            curX += (g[0].length + 1) * pxSz;
          }
        }
        ctx.save();
        ctx.globalAlpha = na;
        drawPxWord('CRIT!', popX, popY - 12, 2, 'rgb(255, 224, 92)');
        drawPxWord('-999', popX, popY + 1, 2, hitDt < 0.12 ? 'rgb(255, 255, 255)' : 'rgb(255, 92, 74)');
        ctx.restore();
      }
    }

    ctx.restore();

    // --- SCREEN-SPACE HDR BLOOM FLASH FOR STEP 02 BULLET-TIME CALLOUTS ---
    if (bloomBeat && bloomBeat.power > 0.01) {
      const bp = bloomBeat.power;
      const bx = bloomBeat.x, by = bloomBeat.y;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Wide radial HDR bloom halo
      const rad = 110 + (1 - bp) * 90;
      const gr = ctx.createRadialGradient(bx, by, 4, bx, by, rad);
      gr.addColorStop(0, 'rgba(255, 255, 255, ' + (0.95 * bp).toFixed(3) + ')');
      gr.addColorStop(0.28, 'rgba(140, 240, 255, ' + (0.68 * bp).toFixed(3) + ')');
      gr.addColorStop(0.65, 'rgba(64, 175, 255, ' + (0.26 * bp).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(30, 100, 255, 0)');
      ctx.fillStyle = gr;
      ctx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);

      // Anamorphic horizontal HDR light streak that flares and dissipates
      const streakW = 190 * (0.55 + 0.75 * bp);
      const streakH = Math.max(2, 14 * bp);
      const sg = ctx.createLinearGradient(bx - streakW, by, bx + streakW, by);
      sg.addColorStop(0, 'rgba(110, 230, 255, 0)');
      sg.addColorStop(0.35, 'rgba(170, 245, 255, ' + (0.55 * bp).toFixed(3) + ')');
      sg.addColorStop(0.5, 'rgba(255, 255, 255, ' + (0.92 * bp).toFixed(3) + ')');
      sg.addColorStop(0.65, 'rgba(170, 245, 255, ' + (0.55 * bp).toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(110, 230, 255, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(bx - streakW, by - streakH * 0.5, streakW * 2, streakH);
      ctx.restore();
    }
  }

  // ==========================================================================
  // 4B. FULL-SCREEN B&W SUMI-E INK-WASH FINISHER ENGINE (00 Hook & Step 12!)
  // ==========================================================================
  function renderFinisher(finT, holdFreeze) {
    init();
    const ctx = stageCtx;
    ctx.clearRect(0, 0, 960, 720);

    if (finT < 0.78) {
      const u = finT < 0.71
        ? COIL_START + (finT / 0.71) * (SMEAR_START - COIL_START)
        : SMEAR_START + ((finT - 0.71) / 0.07) * (HIT_TIME - SMEAR_START);
      drawSceneInto(ctx, u, 'finisher', 'finisher', 480, 420, 2.75, null);
      return stageCv;
    }

    if (finT < 0.84) {
      ctx.fillStyle = 'rgb(6, 7, 12)';
      ctx.fillRect(0, 0, 960, 720);
      renderSamuraiSprite(HIT_TIME + 0.01, 'finisher', 'invert_bw');
      renderPostHalf(postTopSurf, HIT_TIME + 0.01, 'finisher', 'invert_bw', 'top');
      renderPostHalf(postBotSurf, HIT_TIME + 0.01, 'finisher', 'invert_bw', 'bot');

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const sc = 2.75 * 1.58;
      ctx.translate(480, 420);
      ctx.scale(sc, sc);
      ctx.translate(-46, 42);
      ctx.drawImage(postBotSurf.cnv, 82 - 48, -136);
      ctx.drawImage(postTopSurf.cnv, 82 - 48 + 4, -136 - 3);
      ctx.drawImage(charSurf.cnv, -CHAR_OX, -CHAR_OY);

      ctx.strokeStyle = 'rgb(255, 255, 255)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-140, -132);
      ctx.lineTo(240, 4);
      ctx.stroke();
      ctx.restore();
      return stageCv;
    }

    if (holdFreeze || finT < 2.15) {
      const fDt = Math.min(1.31, Math.max(0, finT - 0.84));
      const breathZoom = 1.56 + fDt * 0.032;
      const microShakeX = fDt < 0.22 ? Math.sin(fDt * 210) * 5.0 * (1 - fDt / 0.22) : 0;
      const microShakeY = fDt < 0.22 ? Math.cos(fDt * 240) * 3.2 * (1 - fDt / 0.22) : 0;

      ctx.fillStyle = 'rgb(244, 240, 232)';
      ctx.fillRect(0, 0, 960, 720);

      const vig = ctx.createRadialGradient(540, 360, 220, 540, 360, 620);
      vig.addColorStop(0, 'rgba(244, 240, 232, 0)');
      vig.addColorStop(0.72, 'rgba(20, 20, 24, 0.08)');
      vig.addColorStop(1, 'rgba(12, 12, 16, 0.42)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, 960, 720);

      ctx.save();
      const icx = 586 + microShakeX * 2, icy = 342 + microShakeY * 2;
      ctx.fillStyle = 'rgb(16, 16, 20)';
      for (let i = 0; i < speedLines.length; i++) {
        const sl = speedLines[i];
        const r0 = 155 + (sl.r0 * 1.9);
        const r1 = 680;
        ctx.beginPath();
        const a0 = sl.ang - 0.008 * sl.thick;
        const a1 = sl.ang + 0.008 * sl.thick;
        ctx.moveTo(icx + Math.cos(sl.ang) * r0, icy + Math.sin(sl.ang) * r0);
        ctx.lineTo(icx + Math.cos(a0) * r1, icy + Math.sin(a0) * r1);
        ctx.lineTo(icx + Math.cos(a1) * r1, icy + Math.sin(a1) * r1);
        ctx.closePath();
        ctx.fill();
      }

      ctx.save();
      ctx.translate(icx + 42, icy + 18);
      ctx.rotate(0.35);
      ctx.fillStyle = 'rgb(14, 14, 18)';
      ctx.beginPath();
      ctx.moveTo(-480, -14);
      ctx.quadraticCurveTo(0, -34, 460, -3);
      ctx.lineTo(460, 10);
      ctx.quadraticCurveTo(0, 26, -480, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgb(244, 240, 232)';
      ctx.fillRect(-460, -7, 680, 4);
      ctx.fillRect(-320, 4, 590, 3);
      ctx.fillRect(-180, -14, 420, 2);
      ctx.restore();

      ctx.fillStyle = 'rgb(16, 16, 20)';
      for (let i = 0; i < inkDrops.length; i++) {
        const idp = inkDrops[i];
        ctx.save();
        ctx.translate(icx + idp.x, icy + idp.y);
        ctx.rotate(idp.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, idp.r * idp.stretch, idp.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      renderSamuraiSprite(HIT_TIME + 0.02, 'finisher', 'ink_bw');
      renderPostHalf(postTopSurf, HIT_TIME + 0.02, 'finisher', 'ink_bw', 'top');
      renderPostHalf(postBotSurf, HIT_TIME + 0.02, 'finisher', 'ink_bw', 'bot');

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const sc = 2.75 * breathZoom;
      ctx.translate(Math.round(480 + microShakeX), Math.round(420 + microShakeY));
      ctx.scale(sc, sc);
      ctx.translate(-46, 42);

      ctx.fillStyle = 'rgb(20, 20, 24)';
      ctx.fillRect(-58, -2, 180, 3);

      const sep = 4.5 + fDt * 2.2;
      ctx.drawImage(postBotSurf.cnv, 82 - 48, -136);
      ctx.save();
      ctx.translate(82 + sep * 1.15, -sep * 0.45);
      ctx.rotate(0.06 + fDt * 0.02);
      ctx.drawImage(postTopSurf.cnv, -48, -136);
      ctx.restore();

      drawPostHPBar(ctx, 82, -118, HIT_TIME + 0.1, 'finisher', true, true, 0.14 + fDt * 0.06);
      ctx.drawImage(charSurf.cnv, -CHAR_OX, -CHAR_OY);

      ctx.fillStyle = 'rgb(255, 255, 255)';
      for (let i = -38; i <= 42; i++) {
        ctx.fillRect(Math.round(82 + i), Math.round(-58 + i * 0.36) - 1, 2, 2);
      }
      ctx.restore();
      return stageCv;
    }

    const aftDt = finT - 2.15;
    const uAfter = HITSTOP_END + Math.min(CYCLE_DUR - HITSTOP_END, aftDt * 0.85);
    renderSamuraiSprite(uAfter, 'finisher', null);
    renderPostHalf(postTopSurf, uAfter, 'finisher', null, 'top');
    renderPostHalf(postBotSurf, uAfter, 'finisher', null, 'bot');

    const pullK = smoother01(Math.min(1, aftDt / 1.15));
    const camX = lerpNum(46, 20, pullK);
    const camY = lerpNum(-42, -44, pullK);
    const zoom = lerpNum(1.56, 1.04, pullK);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const sc = 2.75 * zoom;
    ctx.translate(480, 415);
    ctx.scale(sc, sc);
    ctx.translate(-camX, -camY);

    ctx.fillStyle = 'rgba(6, 10, 32, 0.44)';
    ctx.fillRect(-20, -2, 68, 4);
    ctx.fillRect(82 - 24, -2, 48, 4);
    ctx.drawImage(postBotSurf.cnv, 82 - 48, -136);

    const slideT = Math.min(1.0, aftDt / 1.15);
    const slipK = easeInPower(slideT, 1.85);
    const topX = 82 + 8 + easeOutCubic(slideT) * 34;
    const topY = -68 - 4 + slipK * 52;
    const topRot = 0.08 + slipK * 1.18;
    ctx.save();
    ctx.translate(topX, topY);
    ctx.rotate(topRot);
    ctx.drawImage(postTopSurf.cnv, -48, -68);
    ctx.restore();

    ctx.drawImage(charSurf.cnv, -CHAR_OX, -CHAR_OY);

    if (aftDt < 1.15) {
      const al = Math.max(0, 1 - aftDt / 1.15);
      ctx.globalAlpha = al;
      for (let i = 0; i < splinters.length; i++) {
        const sp = splinters[i];
        const sx = 82 + sp.ox + sp.vx * aftDt * 0.9;
        const sy = Math.min(-2, -58 + sp.oy + sp.vy * aftDt * 0.9 + 300 * aftDt * aftDt);
        ctx.fillStyle = sp.col;
        ctx.fillRect(Math.round(sx), Math.round(sy), sp.w, sp.h);
      }
      ctx.globalAlpha = 1.0;
    }

    ctx.restore();
    return stageCv;
  }

  function renderFull(u, mode, camPreset, bloomBeat) {
    init();
    stageCtx.clearRect(0, 0, 960, 720);
    drawSceneInto(stageCtx, u, mode, camPreset, 480, 412, 2.72, bloomBeat || null);
    return stageCv;
  }


  // ==========================================================================
  // 4B2. MOUSE STRIP-AWAY FX INSPECTOR (3.20s - 6.40s, st in [0, 3.20])
  // A crisp cursor clicks off all active FX toggles while the live stage strips down!
  // ==========================================================================
  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawSwitchPill(ctx, x, y, label, onFrac, activeGlow, alphaVal) {
    if (alphaVal <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alphaVal;
    const w = 152, h = 44, r = 22;
    ctx.fillStyle = 'rgba(10, 15, 28, 0.86)';
    drawRoundedRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = onFrac > 0.5 ? activeGlow : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Label drawn via Theo-Motion text() in caption element

    const tw = 48, th = 26, tx = x + w - tw - 12, ty = y + (h - th) * 0.5;
    ctx.fillStyle = onFrac > 0.5 ? activeGlow : 'rgba(71, 85, 105, 0.72)';
    drawRoundedRect(ctx, tx, ty, tw, th, th * 0.5);
    ctx.fill();

    const knobR = 10;
    const kx = lerpNum(tx + knobR + 3, tx + tw - knobR - 3, onFrac);
    const ky = ty + th * 0.5;
    ctx.fillStyle = 'rgb(255, 255, 255)';
    ctx.beginPath();
    ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderMouseStripAway(st) {
    init();
    const ctx = stageCtx;
    ctx.clearRect(0, 0, 960, 720);

    // TIMELINE (st in [0.00, 4.05] -> global t in [2.15, 6.20]):
    // 1) 0.00 - 0.92: Directly peel full-screen B&W Sumi-e freeze layer off to the right (ZERO jump from 2.15s!)
    // 2) 0.92 - 2.00: Minimal Switch Toggles for [镜头] (click @ 1.24s -> zoom out!) & [震屏] (click @ 1.60s -> shake off!)
    // 3) 2.00 - 2.86: Directly grab REAL sparks + white starburst off the wooden post (ZERO border/lasso!)
    // 4) 2.86 - 3.74: Directly grab REAL cyan pixel slash arc off the samurai's sword (ZERO box/border!)
    // 5) 3.74 - 4.05: Clean bare s1_raw stage settles -> seamless into Step 01!

    const PEEL_GRAB = 0.20, PEEL_END = 0.88;
    const SW_IN = 0.92, CAM_CLICK = 1.24, SHAKE_CLICK = 1.60, SW_OUT = 1.98;
    const SPARK_GRAB = 2.14, SPARK_DROP = 2.78;
    const SLASH_GRAB = 2.98, SLASH_DROP = 3.68;

    const uFrozen = HIT_TIME + 0.025;
    const baseCx = 480, baseCy = 412, baseSc = 2.72;

    const camOffK = st < CAM_CLICK ? 0 : easeOutCubic(Math.min(1, (st - CAM_CLICK) / 0.34));
    const camZoom = lerpNum(1.44, 1.00, camOffK);
    const camX = lerpNum(46, 38, camOffK);
    const camY = lerpNum(-42, -52, camOffK);

    const shakeOn = (st >= PEEL_GRAB && st < SHAKE_CLICK);
    const shX = shakeOn ? Math.sin(st * 95) * 4.2 : 0;
    const shY = shakeOn ? Math.cos(st * 115) * 2.8 : 0;

    let stageMode = 's10_cam';
    if (st >= SLASH_GRAB) stageMode = 's1_raw';
    else if (st >= SPARK_GRAB) stageMode = 's4_afterimg';

    const effSc = baseSc * camZoom;
    const w2sX = (wx) => baseCx + shX + (wx - camX) * effSc;
    const w2sY = (wy) => baseCy + shY + (wy - camY) * effSc;

    const postImpactSX = w2sX(82);
    const postImpactSY = w2sY(-58);
    const slashSX = w2sX(52);
    const slashSY = w2sY(-74);

    // 1. RENDER UNDERLYING LIVE COLOR STAGE
    if (st >= PEEL_GRAB) {
      ctx.save();
      ctx.translate(baseCx + shX, baseCy + shY);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-baseCx, -baseCy);
      drawSceneInto(ctx, uFrozen, stageMode, 'wide_flat', baseCx, baseCy, baseSc, null);
      ctx.restore();
    }

    // 2. ACTION 1: PEEL THE EXACT FULL-SCREEN B&W SUMI-E FREEZE LAYER OFF!
    if (st < PEEL_END + 0.04) {
      renderFinisher(2.15, true);
      inkSheetCtx.clearRect(0, 0, 960, 720);
      inkSheetCtx.drawImage(stageCv, 0, 0);

      ctx.clearRect(0, 0, 960, 720);
      if (st >= PEEL_GRAB) {
        ctx.save();
        ctx.translate(baseCx + shX, baseCy + shY);
        ctx.scale(camZoom, camZoom);
        ctx.translate(-baseCx, -baseCy);
        drawSceneInto(ctx, uFrozen, 's10_cam', 'wide_flat', baseCx, baseCy, baseSc, null);
        ctx.restore();
      }

      const pk = st < PEEL_GRAB ? 0 : easeInPower(Math.min(1, (st - PEEL_GRAB) / (PEEL_END - PEEL_GRAB)), 1.45);
      const shiftX = pk * 1020;
      const shiftY = -pk * 45;
      const tilt = pk * 0.08;

      ctx.save();
      ctx.translate(shiftX, shiftY);
      ctx.rotate(tilt);
      if (pk > 0.01) {
        const shGrad = ctx.createLinearGradient(-44, 0, 0, 0);
        shGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        shGrad.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
        ctx.fillStyle = shGrad;
        ctx.fillRect(-44, -80, 44, 900);
      }
      ctx.drawImage(inkSheetCv, 0, 0);
      ctx.restore();
    }

    // 3. ACTION 2: MINIMAL SWITCH TOGGLES FOR [镜头] & [震屏]
    const camSwX = 760, camSwY = 128;
    const shkSwX = 760, shkSwY = 186;
    if (st >= SW_IN && st <= SW_OUT) {
      const swAlpha = ep(st, SW_IN, SW_IN + 0.14) * (1 - S(st, SW_OUT - 0.14, SW_OUT));
      const camOnFrac = st < CAM_CLICK ? 1 : Math.max(0, 1 - easeOutCubic((st - CAM_CLICK) / 0.16));
      const shkOnFrac = st < SHAKE_CLICK ? 1 : Math.max(0, 1 - easeOutCubic((st - SHAKE_CLICK) / 0.16));
      drawSwitchPill(ctx, camSwX, camSwY, '镜头', camOnFrac, 'rgb(56, 189, 248)', swAlpha);
      drawSwitchPill(ctx, shkSwX, shkSwY, '震屏', shkOnFrac, 'rgb(249, 115, 22)', swAlpha);
    }

    // 4. ACTION 3: REAL NAKED SPARKS + WHITE STARBURST PULLED OFF WOODEN POST!
    if (st >= SPARK_GRAB && st <= SPARK_DROP + 0.08) {
      const k = Math.min(1, Math.max(0, (st - SPARK_GRAB) / (SPARK_DROP - SPARK_GRAB)));
      const ek = easeInPower(k, 1.35);
      const tx = 1040, ty = 190;
      const dx = lerpNum(0, tx - postImpactSX, ek);
      const dy = lerpNum(0, ty - postImpactSY, ek);
      const fade = k > 0.78 ? Math.max(0, 1 - (k - 0.78) / 0.22) : 1.0;

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(postImpactSX + dx, postImpactSY + dy);
      ctx.rotate(ek * 0.25);
      ctx.scale(effSc, effSc);
      const fl = 0.88;
      const outerR = 26 + fl * 46, diagR = 16 + fl * 28, innerR = 4 + fl * 5;
      const bloom = ctx.createRadialGradient(0, 0, 2, 0, 0, outerR * 0.9);
      bloom.addColorStop(0, 'rgba(255, 254, 240, 0.82)');
      bloom.addColorStop(0.38, 'rgba(255, 196, 76, 0.42)');
      bloom.addColorStop(1, 'rgba(255, 140, 32, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(0, 0, outerR * 0.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 254, 240, 0.96)';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + 0.18;
        const r = (i % 2 === 1) ? innerR : (i % 4 === 0 ? outerR : diagR);
        const sx = Math.cos(ang) * r, sy = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < sparks.length; i++) {
        const sk = sparks[i];
        const sx = sk.vx * 0.045;
        const sy = sk.vy * 0.045;
        ctx.fillStyle = sk.col;
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
        ctx.fillRect(Math.round(sx - sk.vx * 0.012), Math.round(sy - sk.vy * 0.012), 2, 2);
      }
      ctx.restore();
    }

    // 5. ACTION 4: REAL PIXEL SLASH ARC PLUCKED DIRECTLY OFF THE SWORD BLADE!
    if (st >= SLASH_GRAB && st <= SLASH_DROP + 0.08) {
      renderSlashOnly(uFrozen, 's4_afterimg');
      const k = Math.min(1, Math.max(0, (st - SLASH_GRAB) / (SLASH_DROP - SLASH_GRAB)));
      const ek = easeInPower(k, 1.35);
      const tx = -180, ty = 150;
      const dx = lerpNum(0, tx - slashSX, ek);
      const dy = lerpNum(0, ty - slashSY, ek);
      const fade = k > 0.78 ? Math.max(0, 1 - (k - 0.78) / 0.22) : 1.0;

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.imageSmoothingEnabled = false;
      ctx.translate(slashSX + dx, slashSY + dy);
      ctx.rotate(-ek * 0.22);
      ctx.translate(-slashSX, -slashSY);
      ctx.translate(baseCx, baseCy);
      ctx.scale(effSc, effSc);
      ctx.translate(-camX, -camY);
      ctx.drawImage(slashSurf.cnv, -CHAR_OX, -CHAR_OY);
      ctx.restore();
    }

    // 6. CRISP VECTOR HAND CURSOR (Open Hand / Grabbing Fist / Clicking Finger)
    let mx = 920, my = 160, cursorState = 'open';
    const camBtnX = camSwX + 118, camBtnY = camSwY + 22;
    const shkBtnX = shkSwX + 118, shkBtnY = shkSwY + 22;

    if (st < PEEL_GRAB) {
      const k = easeOutCubic(st / PEEL_GRAB);
      mx = lerpNum(910, 620, k);
      my = lerpNum(140, 290, k);
      cursorState = 'open';
    } else if (st <= PEEL_END) {
      const ek = easeInPower((st - PEEL_GRAB) / (PEEL_END - PEEL_GRAB), 1.45);
      mx = lerpNum(620, 1020, ek);
      my = lerpNum(290, 245, ek);
      cursorState = 'grab';
    } else if (st < CAM_CLICK) {
      const k = easeOutCubic((st - PEEL_END) / (CAM_CLICK - PEEL_END));
      mx = lerpNum(960, camBtnX, k);
      my = lerpNum(220, camBtnY, k);
      cursorState = (st > CAM_CLICK - 0.06) ? 'click' : 'open';
    } else if (st < SHAKE_CLICK) {
      const k = easeOutCubic(Math.min(1, (st - CAM_CLICK) / (SHAKE_CLICK - CAM_CLICK)));
      mx = lerpNum(camBtnX, shkBtnX, k);
      my = lerpNum(camBtnY, shkBtnY, k);
      cursorState = (st < CAM_CLICK + 0.08 || st > SHAKE_CLICK - 0.06) ? 'click' : 'open';
    } else if (st < SPARK_GRAB) {
      const k = easeOutCubic(Math.min(1, (st - SHAKE_CLICK) / (SPARK_GRAB - SHAKE_CLICK)));
      mx = lerpNum(shkBtnX, postImpactSX, k);
      my = lerpNum(shkBtnY, postImpactSY, k);
      cursorState = (st < SHAKE_CLICK + 0.08) ? 'click' : 'open';
    } else if (st <= SPARK_DROP) {
      const ek = easeInPower((st - SPARK_GRAB) / (SPARK_DROP - SPARK_GRAB), 1.35);
      mx = lerpNum(postImpactSX, 1040, ek);
      my = lerpNum(postImpactSY, 190, ek);
      cursorState = 'grab';
    } else if (st < SLASH_GRAB) {
      const k = easeOutCubic((st - SPARK_DROP) / (SLASH_GRAB - SPARK_DROP));
      mx = lerpNum(920, slashSX, k);
      my = lerpNum(200, slashSY, k);
      cursorState = 'open';
    } else if (st <= SLASH_DROP) {
      const ek = easeInPower((st - SLASH_GRAB) / (SLASH_DROP - SLASH_GRAB), 1.35);
      mx = lerpNum(slashSX, -180, ek);
      my = lerpNum(slashSY, 150, ek);
      cursorState = 'grab';
    } else {
      mx = -200; my = 150;
    }

    if (mx > -90 && mx < 1050 && my > -90 && my < 810) {
      ctx.save();
      ctx.translate(mx, my);
      const hSc = cursorState === 'grab' ? 1.28 : (cursorState === 'click' ? 1.22 : 1.40);
      ctx.scale(hSc, hSc);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.arc(2, 4, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgb(255, 255, 255)';
      ctx.strokeStyle = 'rgb(15, 23, 42)';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (cursorState === 'grab') {
        drawRoundedRect(ctx, -11, -9, 22, 20, 7);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-5, -9); ctx.lineTo(-5, 0);
        ctx.moveTo(1, -9);  ctx.lineTo(1, 0);
        ctx.moveTo(6, -9);  ctx.lineTo(6, 0);
        ctx.stroke();
      } else if (cursorState === 'click') {
        drawRoundedRect(ctx, -7, -1, 16, 13, 5);
        ctx.fill(); ctx.stroke();
        drawRoundedRect(ctx, -4, -15, 5.5, 16, 2.8);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(114, 216, 255, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-1, -13, 10, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        drawRoundedRect(ctx, -10, -2, 20, 15, 6);
        ctx.fill(); ctx.stroke();
        const fx = [-8, -3, 2, 7], fh = [11, 14, 13, 10];
        for (let f = 0; f < 4; f++) {
          drawRoundedRect(ctx, fx[f] - 2.3, -2 - fh[f], 4.6, fh[f] + 3, 2.3);
          ctx.fill(); ctx.stroke();
        }
        ctx.save();
        ctx.translate(-10, 4);
        ctx.rotate(-0.55);
        drawRoundedRect(ctx, -3, -8, 5, 10, 2.5);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    return stageCv;
  }

  // ==========================================================================
  // 4C. SEMANTIC HERO TITLE CARD VFX LAYER (960x720 4:3, Zero Raw Hex!)
  // ==========================================================================
  function renderHeroCardFx(cardIdx, lt, dur) {
    init();
    const ctx = stageCtx;
    ctx.clearRect(0, 0, 960, 720);
    const cx = 604, cy = (cardIdx === 0) ? 350 : 366;
    const exitP = S(lt, dur - 0.15, dur - 0.01);

    // 03 刀光: Diagonal white-cyan sword slash arc across the title!
    if (cardIdx === 2 && lt >= 0.20 && lt < 0.58) {
      const sk = (lt - 0.20) / 0.38;
      const sa = Math.sin(sk * Math.PI);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(76, 240, 255, ' + (0.85 * sa).toFixed(2) + ')';
      ctx.lineWidth = 20 * sa;
      ctx.beginPath();
      ctx.moveTo(cx - 230 + sk * 45, cy + 78);
      ctx.quadraticCurveTo(cx, cy - 22, cx + 235, cy - 64);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.96 * sa).toFixed(2) + ')';
      ctx.lineWidth = 6 * sa;
      ctx.stroke();
      ctx.restore();
    }

    // 05 闪白: Full-frame white hit-flash + radial bloom behind typography!
    else if (cardIdx === 5 && lt >= 0.25) {
      const fd = Math.exp(-8.5 * (lt - 0.25));
      if (fd > 0.03) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.36 * fd).toFixed(2) + ')';
        ctx.fillRect(0, 0, 960, 720);
        ctx.globalCompositeOperation = 'lighter';
        const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 280);
        rg.addColorStop(0, 'rgba(255, 255, 255, ' + (0.96 * fd).toFixed(2) + ')');
        rg.addColorStop(0.5, 'rgba(186, 230, 253, ' + (0.48 * fd).toFixed(2) + ')');
        rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - 280, cy - 280, 560, 560);
        ctx.restore();
      }
    }

    // 07 粒子: 38 glowing pixel sparks & embers erupting from the title!
    else if (cardIdx === 7 && lt >= 0.16) {
      const dt = lt - 0.16;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 38; k++) {
        const ang = (k / 38) * Math.PI * 2 + ((k * 17) % 11) * 0.08;
        const spd = 145 + ((k * 53) % 215);
        const px = cx + Math.cos(ang) * spd * dt;
        const py = cy + Math.sin(ang) * spd * dt * 0.72 + 245 * dt * dt;
        const pa = Math.max(0, 1 - dt / 0.85);
        const sz = (k % 3 === 0 ? 8 : 5) * pa;
        if (pa > 0.02) {
          ctx.fillStyle = k % 3 === 0 ? 'rgba(255, 255, 224, ' + pa.toFixed(2) + ')'
                        : k % 2 === 0 ? 'rgba(255, 183, 3, ' + pa.toFixed(2) + ')'
                        : 'rgba(255, 94, 36, ' + pa.toFixed(2) + ')';
          ctx.fillRect(Math.round(px - sz * 0.5), Math.round(py - sz * 0.5), Math.max(2, sz), Math.max(2, sz));
        }
      }
      ctx.restore();
    }

    // 09 打击音效: Expanding soundwave rings + symmetric equalizer bars!
    else if (cardIdx === 4) {
      const dt = Math.max(0, lt - 0.18);
      const pulse = lt >= 0.18 ? Math.exp(-5.0 * dt) : 0.25;
      ctx.save();
      for (let r = 0; r < 2; r++) {
        const rdt = dt - r * 0.09;
        if (rdt > 0 && rdt < 0.75) {
          const ra = Math.max(0, 1 - rdt / 0.75);
          ctx.strokeStyle = 'rgba(52, 211, 153, ' + (0.68 * ra).toFixed(2) + ')';
          ctx.lineWidth = 4.5 * ra;
          ctx.beginPath();
          ctx.arc(cx, cy, 48 + rdt * 320, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      for (let b = -7; b <= 7; b++) {
        const dist = Math.abs(b);
        const h = (18 + 66 * pulse * Math.max(0.22, 1 - dist / 8)) * (0.65 + 0.35 * Math.sin(lt * 26 + b * 1.3));
        ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.fillRect(Math.round(cx + b * 24 - 6), Math.round(cy - h * 0.5), 12, Math.round(h));
      }
      ctx.restore();
    }

    // 10 镜头演出: Cinema letterbox bars closing in + radial anime speedlines!
    else if (cardIdx === 9) {
      const barH = Math.round(58 * easeOutCubic(Math.min(1, lt / 0.25)) * (1 - exitP));
      ctx.save();
      ctx.fillStyle = 'rgba(4, 8, 18, 0.92)';
      ctx.fillRect(0, 0, 960, barH);
      ctx.fillRect(0, 720 - barH, 960, barH);
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.26)';
      ctx.lineWidth = 2.5;
      for (let s = 0; s < 16; s++) {
        const ang = (s / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 195, cy + Math.sin(ang) * 125);
        ctx.lineTo(cx + Math.cos(ang) * 460, cy + Math.sin(ang) * 320);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11 暴击效果: Dual expanding crimson-gold CRIT shockwave rings + floating sparks!
    else if (cardIdx === 10 && lt >= 0.16) {
      const dt = lt - 0.16;
      const ra = Math.max(0, 1 - dt / 0.62);
      if (ra > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255, 77, 79, ' + (0.85 * ra).toFixed(2) + ')';
        ctx.lineWidth = 8 * ra;
        ctx.beginPath(); ctx.arc(cx, cy, 40 + dt * 360, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 225, 77, ' + (0.92 * ra).toFixed(2) + ')';
        ctx.lineWidth = 4.5 * ra;
        ctx.beginPath(); ctx.arc(cx, cy, 24 + dt * 265, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    // 12 风格化定格: 60ms inverted black impact frame -> frozen Sumi-e rice paper + ink brush streak!
    else if (cardIdx === 11) {
      if (lt >= 0.16 && lt < 0.22) {
        ctx.fillStyle = 'rgb(8, 9, 13)';
        ctx.fillRect(0, 0, 960, 720);
      } else if (lt >= 0.22) {
        ctx.save();
        ctx.fillStyle = 'rgba(244, 240, 232, 0.94)';
        ctx.fillRect(0, 0, 960, 720);
        ctx.fillStyle = 'rgba(18, 18, 22, 0.14)';
        ctx.beginPath();
        ctx.moveTo(0, 440); ctx.lineTo(960, 260); ctx.lineTo(960, 314); ctx.lineTo(0, 494);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    return stageCv;
  }

  return { init, renderFull, renderFinisher, renderMouseStripAway, renderHeroCardFx };
})();

async function initContent() {
  if (typeof PIXEL_STAGE !== 'undefined') PIXEL_STAGE.init();
}

// ============================================================================
// 5. CONTINUOUS LAYER-STACK CARDS (45.8s: Hook + Layer Peel + Direct Step 01 + 11 Layer Snaps!)
// ============================================================================
// NOTE: No redundant "如果拿掉所有效果？" card — 00B peels all layers off and flows DIRECTLY into Step 01!
const HERO_CARDS = [
  { start: 8.20 , end: 9.25 , icon: 'arrow',    word: '动作节奏',   word2: null, enSub: '+ LAYER 02 · MOTION',      prevMode: 's1_raw',       key: 'motion'   },
  { start: 12.90, end: 13.70, icon: 'crystal',  word: '刀光',       word2: null, enSub: '+ LAYER 03 · SLASH ARC',   prevMode: 's2_motion',    key: 'slash'    },
  { start: 15.30, end: 16.10, icon: 'cube',     word: '残影',       word2: null, enSub: '+ LAYER 04 · GHOST',      prevMode: 's3_slash',     key: 'afterimg' },
  { start: 17.70, end: 18.90, icon: 'die',      word: '打击音效',   word2: null, enSub: '+ LAYER 05 · SOUND',       prevMode: 's4_afterimg',  key: 'sound'    },
  { start: 21.50, end: 22.40, icon: 'core',     word: '闪白',       word2: null, enSub: '+ LAYER 06 · HIT FLASH',   prevMode: 's5_sfx',       key: 'flash'    },
  { start: 24.20, end: 25.10, icon: 'sphere',   word: '震屏',       word2: null, enSub: '+ LAYER 07 · CAM SHAKE',   prevMode: 's6_flash',     key: 'shake'    },
  { start: 27.00, end: 27.90, icon: 'crystal',  word: '粒子',       word2: null, enSub: '+ LAYER 08 · PARTICLES',   prevMode: 's7_shake',     key: 'particle' },
  { start: 29.70, end: 30.70, icon: 'stack',    word: '受击后退',   word2: null, enSub: '+ LAYER 09 · KNOCKBACK',   prevMode: 's8_particles', key: 'knock'    },
  { start: 33.00, end: 34.10, icon: 'cylinder', word: '镜头演出',   word2: null, enSub: '+ LAYER 10 · CAMERA',      prevMode: 's9_knockback', key: 'camera'   },
  { start: 36.60, end: 37.70, icon: 'core',     word: '暴击效果',   word2: null, enSub: '+ LAYER 11 · CRIT HIT',    prevMode: 's10_cam',      key: 'crit'     },
  { start: 40.20, end: 41.35, icon: 'pyramid',  word: '风格化定格', word2: null, enSub: '+ LAYER 12 · INK FREEZE',  prevMode: 's11_crit',     key: 'ink'      }
];

// Step 02 Bullet-Time runs 9.25 -> 12.90 (3.65s total)
const S2_BEATS = [
  { s: 0.45, e: 1.25, zh: '蓄力', enTxt: 'ANTICIPATION', x: 255, y: 214 },
  { s: 1.40, e: 2.20, zh: '抽帧', enTxt: 'FRAME SKIP',   x: 500, y: 192 },
  { s: 2.40, e: 3.30, zh: '定帧', enTxt: 'FOLLOW HOLD',  x: 472, y: 214 }
];

// LOCKED BASE CAMERA (`wide_flat`) for Steps 01 & 03-09 so it feels like true layer-stacking, NOT re-rendering!
// Camera unlocks ONLY at Step 10 (`镜头演出`) and Step 11 (`暴击效果`)!
const DEMOS = [
  { s: 6.20 , e: 8.20 , hit: 7.00 , mode: 's1_raw',       cam: 'wide_flat' },
  { s: 13.70, e: 15.30, hit: 14.35, mode: 's3_slash',     cam: 'wide_flat' },
  { s: 16.10, e: 17.70, hit: 16.75, mode: 's4_afterimg',  cam: 'wide_flat' },
  { s: 18.90, e: 21.50, hit: 19.75, mode: 's5_sfx',       cam: 'wide_flat' },
  { s: 22.40, e: 24.20, hit: 23.10, mode: 's6_flash',     cam: 'wide_flat' },
  { s: 25.10, e: 27.00, hit: 25.80, mode: 's7_shake',     cam: 'wide_flat' },
  { s: 27.90, e: 29.70, hit: 28.60, mode: 's8_particles', cam: 'wide_flat' },
  { s: 30.70, e: 33.00, hit: 31.50, mode: 's9_knockback', cam: 'wide_flat' },
  { s: 34.10, e: 36.60, hit: 34.95, mode: 's10_cam',      cam: 'cinematic' },
  { s: 37.70, e: 40.20, hit: 38.55, mode: 's11_crit',     cam: 'crit_ecu'  }
];

function fastU(t, hitAt) {
  return Math.max(0.08, t - (hitAt - HIT_TIME));
}

function mapStage2BulletTime(lt) {
  if (lt < 0.45) return 0.16 + (lt / 0.45) * 0.34;
  if (lt < 1.30) return 0.50 + ((lt - 0.45) / 0.85) * 0.12;
  if (lt < 1.40) return 0.62 + ((lt - 1.30) / 0.10) * 0.08;
  if (lt < 2.22) return 0.70 + ((lt - 1.40) / 0.82) * 0.048;
  if (lt < 2.40) return 0.748 + ((lt - 2.22) / 0.18) * 0.402;
  if (lt < 3.25) return 1.15 + ((lt - 2.40) / 0.85) * 0.09;
  return 1.24 + ((lt - 3.25) / 0.40) * 0.66;
}

function getActiveS2Bloom(lt) {
  for (let i = 0; i < S2_BEATS.length; i++) {
    const b = S2_BEATS[i];
    if (lt >= b.s && lt < b.e) {
      const dt = lt - b.s;
      const power = Math.exp(-6.5 * dt);
      return { x: b.x, y: b.y - 6, power };
    }
  }
  return null;
}

// ============================================================================
// 6. MAIN THEO-MOTION RENDERER (45.8s: Continuous Live Stage + True Layer Peel!)
// ============================================================================
function drawContent(t) {
  element('combat_stage', () => {
    // 00 Opening Hook (0.00 - 2.15): Explosive B&W Sumi-e Finisher — holds on freeze frame!
    if (t < 2.15) {
      const a = ep(t, 0.01, 0.10);
      if (a > 0.005) {
        const frameCv = PIXEL_STAGE.renderFinisher(t, true);
        alpha(a, () => image(frameCv, 0, 0, 960, 720, false));
      }
      return;
    }

    // 00B Direct Real-Asset Peel + Camera/Shake Switches (2.15 - 6.20) -> seamless into Step 01!
    if (t >= 2.15 && t < 6.20) {
      const st = t - 2.15;
      const frameCv = PIXEL_STAGE.renderMouseStripAway(st);
      image(frameCv, 0, 0, 960, 720, false);
      return;
    }

    // LIVE GHOSTED STAGE UNDERNEATH EVERY LAYER CARD (Continuous stage, zero cut-to-black re-render feel!)
    for (let i = 0; i < HERO_CARDS.length; i++) {
      const hc = HERO_CARDS[i];
      if (t >= hc.start && t < hc.end) {
        if (hc.key === 'ink' && (t - hc.start) >= 0.16) return; // Ink card goes full B&W rice paper
        const frameCv = PIXEL_STAGE.renderFull(0.10, hc.prevMode, 'wide_flat', null);
        alpha(0.28, () => image(frameCv, 0, 0, 960, 720, false));
        return;
      }
    }

    // Step 02 (9.25 - 12.90): Samurai MCU Bullet-Time with HDR Bloom Flash!
    if (t >= 9.25 && t < 12.90) {
      const lt = t - 9.25;
      const a = ep(lt, 0.02, 0.08) * (1 - S(t, 12.78, 12.89));
      if (a > 0.005) {
        const u = mapStage2BulletTime(lt);
        const bloomBeat = getActiveS2Bloom(lt);
        const frameCv = PIXEL_STAGE.renderFull(u, 's2_motion', 'samurai_mcu', bloomBeat);
        alpha(a, () => image(frameCv, 0, 0, 960, 720, false));
      }
      return;
    }

    for (let i = 0; i < DEMOS.length; i++) {
      const dm = DEMOS[i];
      if (t >= dm.s && t < dm.e) {
        // Step 01 enters at full 1.0 opacity directly from the peeled-off stage!
        const a = (i === 0) ? 1.0 : (ep(t, dm.s + 0.01, dm.s + 0.07) * (1 - S(t, dm.e - 0.10, dm.e - 0.01)));
        if (a > 0.005) {
          let u = fastU(t, dm.hit);
          if ((dm.cam === 'cinematic' || dm.cam === 'crit_ecu') && u > HITSTOP_END && u < HITSTOP_END + 0.34) {
            u = HITSTOP_END + (u - HITSTOP_END) * 0.56;
          } else if ((dm.cam === 'cinematic' || dm.cam === 'crit_ecu') && u >= HITSTOP_END + 0.34) {
            u = HITSTOP_END + 0.34 * 0.56 + (u - (HITSTOP_END + 0.34));
          }
          const frameCv = PIXEL_STAGE.renderFull(u, dm.mode, dm.cam, null);
          alpha(a, () => image(frameCv, 0, 0, 960, 720, false));
        }
        return;
      }
    }

    // Step 12 (41.35 - 45.80): FINAL STYLIZED B&W SUMI-E FREEZE!
    if (t >= 41.35) {
      const finT = t - 41.35;
      const a = ep(finT, 0.02, 0.08);
      if (a > 0.005) {
        const frameCv = PIXEL_STAGE.renderFinisher(finT);
        alpha(a, () => image(frameCv, 0, 0, 960, 720, false));
      }
      return;
    }
  });

  // --------------------------------------------------------------------------
  // ELEMENT 2 & 3: LAYER-SNAP HERO CARDS (Steps 02-12, snapped over live stage!)
  // --------------------------------------------------------------------------
  const CARD_THEMES = {
    motion:   { col: 'rgb(255, 209, 102)', sub: 'rgb(147, 197, 253)', fxIdx: -1 },
    slash:    { col: 'rgb(76, 240, 255)',  sub: 'rgb(224, 250, 255)', fxIdx: 2  },
    afterimg: { col: 'rgb(103, 232, 249)', sub: 'rgb(192, 132, 252)', fxIdx: -1 },
    sound:    { col: 'rgb(52, 211, 153)',  sub: 'rgb(125, 211, 252)', fxIdx: 4  },
    flash:    { col: 'rgb(226, 241, 255)', sub: 'rgb(255, 255, 255)', fxIdx: 5  },
    shake:    { col: 'rgb(255, 122, 51)',  sub: 'rgb(255, 210, 179)', fxIdx: -1 },
    particle: { col: 'rgb(255, 183, 3)',   sub: 'rgb(253, 230, 138)', fxIdx: 7  },
    knock:    { col: 'rgb(255, 84, 112)',  sub: 'rgb(254, 205, 211)', fxIdx: -1 },
    camera:   { col: 'rgb(96, 165, 250)',  sub: 'rgb(250, 204, 21)',  fxIdx: 9  },
    crit:     { col: 'rgb(255, 225, 77)',  sub: 'rgb(255, 77, 79)',   fxIdx: 10 },
    ink:      { col: 'rgb(17, 19, 24)',    sub: 'rgb(51, 65, 85)',    fxIdx: 11 }
  };

  element('hero_solid', () => {
    for (let i = 0; i < HERO_CARDS.length; i++) {
      const hc = HERO_CARDS[i];
      if (t >= hc.start && t < hc.end) {
        const lt = t - hc.start;
        const dur = hc.end - hc.start;
        const exitP = S(lt, dur - 0.14, dur - 0.01);
        const a = ep(lt, 0.02, 0.09) * (1 - exitP);
        const th = CARD_THEMES[hc.key];

        if (a > 0.005 && th.fxIdx >= 0 && hc.key !== 'slash') {
          const fxCv = PIXEL_STAGE.renderHeroCardFx(th.fxIdx, lt, dur);
          alpha(a, () => image(fxCv, 0, 0, 960, 720, false));
        }

        const lit = S(lt, 0.04, 0.28);
        let ix = 238, iy = 368, isz = 56;
        if (hc.key === 'shake' && lt >= 0.22) {
          const dt = lt - 0.22;
          const sh = 16 * Math.exp(-7.5 * dt);
          ix += Math.sin(dt * 195) * sh;
          iy += Math.cos(dt * 230) * sh * 0.7;
        } else if (hc.key === 'knock' && lt >= 0.24) {
          const dt = lt - 0.24;
          ix += 26 * Math.exp(-5.0 * dt) * Math.sin(Math.min(1, dt / 0.08) * Math.PI * 0.5);
        } else if (hc.key === 'camera') {
          isz = 56 * (0.78 + 0.32 * easeOutCubic(Math.min(1, lt / 0.36)));
        } else if (hc.key === 'ink' && lt >= 0.22) {
          solid3d(hc.icon, ix, iy, isz, 32, 4, 8, 1.0, {
            t: hc.start + 0.22, start: hc.start + 0.01, end: hc.end - 0.02, from: [-54, 0]
          });
          return;
        }
        solid3d(hc.icon, ix, iy, isz, 18 + lt * 64, -28 + lt * 140, 8, lit, {
          t, start: hc.start + 0.01, end: hc.end - 0.02, from: [-54, 0]
        });
        return;
      }
    }
  });

  element('caption', () => {
    // 00B (2.15 - 6.20): ZERO floating drag annotations! Only minimal labels inside the [镜头]/[震屏] switches.
    if (t >= 2.15 && t < 6.20) {
      const st = t - 2.15;
      const SW_IN = 0.92, CAM_CLICK = 1.24, SHAKE_CLICK = 1.60, SW_OUT = 1.98;
      if (st >= SW_IN && st <= SW_OUT) {
        const swAlpha = ep(st, SW_IN, SW_IN + 0.14) * (1 - S(st, SW_OUT - 0.14, SW_OUT));
        if (swAlpha > 0.01) {
          alpha(swAlpha, () => {
            text('镜头', 782, 157, 20, st < CAM_CLICK ? 'rgb(241, 245, 249)' : 'rgb(148, 163, 184)', 700, 'left');
            text('震屏', 782, 215, 20, st < SHAKE_CLICK ? 'rgb(241, 245, 249)' : 'rgb(148, 163, 184)', 700, 'left');
          });
        }
      }
      return;
    }

    for (let i = 0; i < HERO_CARDS.length; i++) {
      const hc = HERO_CARDS[i];
      if (t >= hc.start && t < hc.end) {
        const lt = t - hc.start;
        const dur = hc.end - hc.start;
        const exitP = S(lt, dur - 0.14, dur - 0.01);
        const a = ep(lt, 0.02, 0.09) * (1 - exitP);
        if (a <= 0.005) return;

        const theme = CARD_THEMES[hc.key];
        const cx = 604, cy = 366;

        const drawWord = (color, dx, dy, sc, rot) => {
          withPose({ x: cx + (dx || 0), y: cy + (dy || 0), scale: sc || 1, rot: rot || 0 }, () => {
            text(hc.word, 0, 38, 108, color, 700, 'center');
          });
        };

        alpha(a, () => {
          if (hc.key === 'motion') {
            let dx = 0, sc = 1, col = 'rgb(114, 216, 255)';
            if (lt < 0.28) {
              const k = lt / 0.28; dx = -36 * k; sc = 1 - 0.12 * k;
            } else if (lt < 0.36) {
              const k = (lt - 0.28) / 0.08; dx = mix(-36, 28, k); sc = 1.18; col = 'rgb(255, 255, 255)';
            } else if (lt < 0.62) {
              dx = 18; sc = 1.06; col = 'rgb(255, 209, 102)';
            } else {
              const k = easeOutCubic(Math.min(1, (lt - 0.62) / 0.25));
              dx = mix(18, 0, k); sc = mix(1.06, 1.0, k); col = 'rgb(255, 209, 102)';
            }
            drawWord(col, dx + mix(0, -20, exitP), 0, sc, 0);
            en(hc.enSub, cx, 456, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'slash') {
            const sp = clamp(limitedSpring(lt * 1.6), 0, 1.05);
            const cutDt = Math.max(0, lt - 0.24);
            const split = cutDt > 0 ? 10 * Math.exp(-6.0 * cutDt) : 0;
            if (split > 0.5) drawWord('rgba(255, 255, 255, 0.55)', split, -split * 0.4, mix(0.88, 1, sp), 0);
            drawWord(theme.col, mix(24, 0, sp) - split * 0.4, split * 0.2, mix(0.88, 1, sp), 0);
            en(hc.enSub, cx, 456, 22, theme.sub, 700, 'center');
            const fxCv = PIXEL_STAGE.renderHeroCardFx(2, lt, dur);
            image(fxCv, 0, 0, 960, 720, false);
          } else if (hc.key === 'afterimg') {
            const p = easeOutCubic(Math.min(1, lt / 0.42));
            const ghosts = [
              { lag: 0.22, col: 'rgba(168, 85, 247, 0.22)' },
              { lag: 0.15, col: 'rgba(139, 92, 246, 0.34)' },
              { lag: 0.08, col: 'rgba(56, 189, 248, 0.48)' }
            ];
            for (let g = 0; g < ghosts.length; g++) {
              const gp = easeOutCubic(Math.max(0, Math.min(1, (lt - ghosts[g].lag) / 0.42)));
              drawWord(ghosts[g].col, mix(-148, 0, gp), 0, mix(0.92, 1, gp), 0);
            }
            drawWord(theme.col, mix(-148, 0, p) + mix(0, -24, exitP), 0, 1, 0);
            en(hc.enSub, cx, 456, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'sound') {
            const dt = Math.max(0, lt - 0.18);
            const pulse = lt >= 0.18 ? Math.exp(-5.2 * dt) : 0;
            drawWord(theme.col, 0, 0, 1.0 + 0.14 * pulse, 0);
            en(hc.enSub, cx, 456, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'flash') {
            const sp = clamp(limitedSpring(lt * 1.6), 0, 1.05);
            const inFlash = (lt >= 0.25 && lt < 0.39);
            drawWord(inFlash ? 'rgb(255, 255, 255)' : theme.col, 0, 0, inFlash ? 1.13 : mix(0.88, 1.0, sp), 0);
            en(hc.enSub, cx, 456, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'shake') {
            const sp = clamp(limitedSpring(lt * 1.6), 0, 1.05);
            let sx = 0, sy = 0, rgb = 0;
            if (lt >= 0.22) {
              const dt = lt - 0.22;
              const amp = 22 * Math.exp(-6.8 * dt);
              sx = Math.sin(dt * 195) * amp;
              sy = Math.cos(dt * 240) * amp * 0.65;
              rgb = 11 * Math.exp(-7.2 * dt);
            }
            if (rgb > 0.8) {
              drawWord('rgba(255, 45, 85, 0.58)', sx - rgb, sy, 1, 0);
              drawWord('rgba(56, 224, 255, 0.58)', sx + rgb, sy, 1, 0);
            }
            drawWord(theme.col, sx, sy, mix(0.88, 1, sp), 0);
            en(hc.enSub, cx + sx * 0.5, 456 + sy * 0.5, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'particle') {
            const sp = clamp(limitedSpring(lt * 1.6), 0, 1.06);
            drawWord(theme.col, 0, 0, mix(0.86, 1.0, sp), 0);
            en(hc.enSub, cx, 456, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'knock') {
            let dx = 0, sc = 1, rot = 0, col = theme.col;
            if (lt >= 0.24) {
              const dt = lt - 0.24;
              const hit = Math.exp(-5.0 * dt);
              const kick = Math.sin(Math.min(1, dt / 0.08) * Math.PI * 0.5);
              dx = 76 * kick * hit; rot = 0.16 * kick * hit;
              if (dt < 0.08) { sc = 0.90; col = 'rgb(255, 255, 255)'; }
              else { sc = 1.0 + 0.06 * hit; }
            }
            drawWord(col, dx, 0, sc, rot);
            en(hc.enSub, cx + dx * 0.4, 456, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'camera') {
            const z = mix(0.64, 1.12, easeOutCubic(Math.min(1, lt / 0.34)));
            drawWord(theme.col, 0, 0, z, 0);
            en(hc.enSub, cx, 462, 22, theme.sub, 700, 'center');
          } else if (hc.key === 'crit') {
            const dt = Math.max(0, lt - 0.16);
            const slam = lt < 0.16 ? mix(1.55, 1.0, lt / 0.16) : (1.0 + 0.18 * Math.exp(-9 * dt));
            const sh = lt >= 0.16 ? 12 * Math.exp(-9 * dt) : 0;
            const sx = Math.sin(dt * 210) * sh, sy = Math.cos(dt * 250) * sh * 0.6;
            drawWord('rgb(255, 59, 48)', sx + 4, sy + 4, slam, -0.02);
            drawWord(theme.col, sx, sy, slam, -0.02);
            en('CRIT! -999', cx, 460, 22, 'rgb(255, 225, 77)', 700, 'center');
          } else if (hc.key === 'ink') {
            if (lt >= 0.16 && lt < 0.22) {
              drawWord('rgb(255, 255, 255)', 0, 0, 1.12, 0);
              en(hc.enSub, cx, 456, 22, 'rgb(255, 255, 255)', 700, 'center');
            } else if (lt >= 0.22) {
              drawWord('rgb(17, 19, 24)', 0, 0, 1.04, 0);
              en(hc.enSub, cx, 456, 22, 'rgb(51, 65, 85)', 700, 'center');
            } else {
              drawWord('rgb(226, 232, 240)', mix(20, 0, lt / 0.16), 0, 1, 0);
              en(hc.enSub, cx, 456, 22, 'rgb(203, 213, 225)', 700, 'center');
            }
          }
        });
        return;
      }
    }

    // Step 02 Bullet-Time Callouts with HDR White-Flash -> Aqua Decay! (9.25 - 12.90)
    if (t >= 9.25 && t < 12.90) {
      const lt = t - 9.25;
      for (let i = 0; i < S2_BEATS.length; i++) {
        const b = S2_BEATS[i];
        if (lt >= b.s && lt < b.e) {
          const dt = lt - b.s;
          const a = ep(lt, b.s, b.s + 0.06) * (1 - S(lt, b.e - 0.12, b.e));
          const flash = Math.exp(-8.0 * dt);
          const sc = 1.0 + flash * 0.20;
          if (a > 0.005) {
            alpha(a, () => {
              withPose({ x: b.x, y: b.y, scale: sc }, () => {
                text(b.zh, 0, 0, 46, aqua, 700, 'center');
                if (flash > 0.04) {
                  alpha(flash, () => text(b.zh, 0, 0, 46, paper, 700, 'center'));
                }
              });
              en(b.enTxt, b.x, b.y + 34, 20, paper, 700, 'center');
            });
          }
          return;
        }
      }
    }
  });
}
