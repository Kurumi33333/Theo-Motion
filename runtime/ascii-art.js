// ============================================================================
// ASCII 3D — the single ASCII background preset: shared 3D-ASCII engine + SCENE DECK.
//
// One background per work: this field never draws the ocean and never switches
// background states. 192 x 104 glyph cells, 12-second seamless loop, 10 phases,
// 5 floating tarot cards (crisp rectangle, inner frame, corner pips, bright
// diamond emblem on the face; hollow diamond ring + core on the back).
// Three verbs — gather / scatter, dolly near / far, fan close / open — and every
// transform (card pose, group slide, group roll ~95 deg, group zoom, camera)
// is a sum of underdamped spring step responses (zero launch velocity, ~9.5%
// reverse wind-up, overshoot and ring-down, staggered per card).
//
// ENGINE sections: motion curves · projection/rasterizer · glyph selection · run draw.
// SCENE sections : deck geometry · resting poses · timeline · choreography.
// Contract, design rules and gate thresholds: docs/ascii-art.md.
// ============================================================================
const ASCII3D = (() => {
  // local aliases: hot raster loops call these millions of times per session
  const { abs, sqrt, floor, min, max, sin, cos, PI } = Math;
  const COLS = 192, ROWS = 104, N = COLS * ROWS;
  // solid-body ramp: every glyph is dense enough to read as a filled face
  const RAMP = "_-=+*ox%#";
  // 4x4 ordered dither: flat faces read as textured solid surfaces
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const GLYPHS = "_-=+*ox%#@";
  const GIDX = {};
  for (let i = 0; i < GLYPHS.length; i++) GIDX[GLYPHS[i]] = i;
  const clamp = (v, a = 0, b = 1) => max(a, min(b, v));

  // ---------- motion curves ----------
  // Every transform is a sum of underdamped spring step responses:
  //   - starts from rest and lands at zero velocity (no kicks, no stop-go)
  //   - settles through a damped overshoot (weight, follow-through, Disney ease)
  //   - closed form, deterministic for any t (scrubbing is exact)
  function springStep(u, w, z) {
    if (u <= 0) return 0;
    const wd = w * sqrt(1 - z * z);
    const e = Math.exp(-z * w * u);
    return 1 - e * (cos(wd * u) + (z * w / wd) * sin(wd * u));
  }
  function springSeq(t, steps, w, z) {
    let s = 0;
    for (let i = 0; i < steps.length; i++) {
      const dt = t - steps[i][0];
      if (dt > 0) s += steps[i][1] * (dt >= 6 ? 1 : springStep(dt, w, z));
    }
    return s;
  }
  function springVec(t, steps, w, z, out) {
    out[0] = 0; out[1] = 0; out[2] = 0;
    for (let i = 0; i < steps.length; i++) {
      const dt = t - steps[i][0];
      if (dt <= 0) continue;
      const k = dt >= 6 ? 1 : springStep(dt, w, z), d = steps[i];
      out[0] += d[1] * k; out[1] += d[2] * k; out[2] += d[3] * k;
    }
    return out;
  }

  // keyframe list → spring steps. Each move carries a small reverse wind-up
  // (anticipation) before the main step, so every beat arrives through a
  // spring instead of a hard kick. Targets must close back on the rest value.
  const WIND = 0.095, WIND_T = 0.16;
  function seqScalar(v0, keys) {
    const steps = []; let prev = v0;
    for (let i = 0; i < keys.length; i++) {
      const t = keys[i][0], v = keys[i][1], d = v - prev;
      if (abs(d) > 1e-9) steps.push([t - WIND_T, -WIND * d], [t, (1 + WIND) * d]);
      prev = v;
    }
    if (abs(prev - v0) > 1e-9) throw new Error("seqScalar not closed: " + (prev - v0));
    return steps;
  }
  function seqVec(v0, keys) {
    const steps = []; let px = v0[0], py = v0[1], pz = v0[2];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const dx = k[1] - px, dy = k[2] - py, dz = k[3] - pz;
      if (abs(dx) + abs(dy) + abs(dz) > 1e-9) {
        steps.push([k[0] - WIND_T, -WIND * dx, -WIND * dy, -WIND * dz]);
        steps.push([k[0], (1 + WIND) * dx, (1 + WIND) * dy, (1 + WIND) * dz]);
      }
      px = k[1]; py = k[2]; pz = k[3];
    }
    if (abs(px - v0[0]) + abs(py - v0[1]) + abs(pz - v0[2]) > 1e-9) throw new Error("seqVec not closed");
    return steps;
  }

  const LOOP = 12; // seamless loop length in seconds

  // ---------- deck geometry ----------
  // 5 cards, each a thin slab: crisp rectangle, paper-thin edge.
  // front face (id 0) carries frame + emblem; back face (id 1) a lattice.
  const NC = 5, MID = 2;
  const CW = 0.92, CH = 1.38, CT = 0.016;
  const HL = CW * 0.5, HH = CH * 0.5, HT = CT * 0.5;
  // 8 corners: 0..3 front (+z), 4..7 back (-z)
  const CORN = [
    [-HL, -HH, HT], [HL, -HH, HT], [HL, HH, HT], [-HL, HH, HT],
    [-HL, -HH, -HT], [HL, -HH, -HT], [HL, HH, -HT], [-HL, HH, -HT]
  ];
  // faces as corner loops: 0 front · 1 back · 2 bottom · 3 right · 4 top · 5 left
  const CARD_F = [
    [0, 1, 2, 3], [5, 4, 7, 6], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]
  ];
  // face uv per corner (u: left→right, v: bottom→top)
  const UVF = [[0, 0], [1, 0], [1, 1], [0, 1]];

  // ---------- three resting poses ----------
  // A fan   : an upright hand of cards radiating from a pivot below the frame
  // B stack : gathered into one deck, each card nicked sideways/forward
  // C scatter: dealt into a staggered floating cloud, odd cards flipped
  // Every pose keeps each card in its own depth lane (z step > card thickness),
  // so cards that overlap on screen never share a plane and never clip.
  const PIV_Y = -1.72;
  const FAN_R = 1.84, FAN_A = 0.40;
  const Z_LANE = 0.040;               // fan & stack share one depth-lane step
  const ZIP_ORDER = [2, 1, 1, 0, 0];  // center anchors first on gather; reverse on regather
  const SPLIT_POSE = [
    { x: -0.28, y: -0.08, z: -0.08, roll: -0.16, yaw: 0, pitch: 0 },
    { x: -0.14, y: -0.04, z: -0.04, roll: -0.08, yaw: 0, pitch: 0 },
    { x: 0.00, y: 0.00, z: 0.00, roll: 0.00, yaw: 0, pitch: 0 },
    { x: 0.18, y: 0.05, z: 0.04, roll: 0.10, yaw: 0, pitch: 0 },
    { x: 0.36, y: 0.10, z: 0.08, roll: 0.20, yaw: 0, pitch: 0 }
  ];
  const SCAT_POSE = [
    { x: -1.36, y: -0.78, z: -0.62, roll: -0.42, yaw: 0.36, pitch: 0.10 },
    { x: -0.72, y: 0.96, z: 0.48, roll: -0.20, yaw: 0.22, pitch: PI },
    { x: 0.04, y: -0.72, z: 0.70, roll: 0.16, yaw: -0.18, pitch: -0.12 },
    { x: 0.66, y: 0.98, z: -0.44, roll: 0.24, yaw: -0.26, pitch: PI },
    { x: 1.34, y: -0.86, z: -0.26, roll: 0.40, yaw: -0.38, pitch: 0.12 }
  ];
  const FAN = [], STACK = [], SCAT = [];
  for (let i = 0; i < NC; i++) {
    const fi = i - MID;
    // A · fan: cards radiate from a pivot below the frame, flat in their lanes
    const a = fi * FAN_A;
    FAN.push({
      x: FAN_R * sin(a), y: PIV_Y + FAN_R * cos(a), z: fi * Z_LANE,
      roll: -a, yaw: 0, pitch: 0
    });
    // B · stack: squared up into one deck, each card nicked sideways and
    // lifted into its own z lane (same lane step as the fan, so cards never
    // change depth order while they slide)
    STACK.push({
      x: fi * 0.10, y: fi * 0.036, z: fi * Z_LANE,
      roll: fi * 0.062, yaw: 0, pitch: 0
    });
    // C · scatter
    SCAT.push(SCAT_POSE[i]);
  }

  // two lights: a key from upper-left-front and a soft fill from the right
  const LIGHT = (() => { const x = -0.50, y = 0.78, z = 0.55, l = sqrt(x * x + y * y + z * z); return [x / l, y / l, z / l]; })();
  const FILL = (() => { const x = 0.80, y = 0.18, z = 0.50, l = sqrt(x * x + y * y + z * z); return [x / l, y / l, z / l]; })();

  // ---------- timeline of the 12s loop (shared with the demo UI) ----------
  const T_ANT = 0.66, T_G = 1.08, T_SP = 2.68, T_G2 = 3.46, T_S = 4.10, T_H = 7.05, T_O = 8.20;
  const T_R = T_H + 0.50; // regather body: waits for the slide-in so the camera never pushes onto a still-spread cloud
  const PHASES = [
    { a: 0.00, b: T_ANT, id: "hold", name: "静置" },
    { a: T_ANT, b: T_G, id: "antic", name: "蓄力" },
    { a: T_G, b: T_SP, id: "gather", name: "拉链收叠" },
    { a: T_SP, b: T_G2, id: "split", name: "切牌绽开" },
    { a: T_G2, b: T_S, id: "regrip", name: "甩回齐叠" },
    { a: T_S, b: 5.60, id: "scatter", name: "纵深飞散" },
    { a: 5.60, b: T_H, id: "hold2", name: "环绕视差" },
    { a: T_H, b: T_O, id: "regather", name: "反向咬合" },
    { a: T_O, b: 10.00, id: "fan", name: "滚转甩扇" },
    { a: 10.00, b: LOOP, id: "settle", name: "落定" }
  ];

  // spring constants: zeta sets the overshoot, omega sets the weight/pace
  const POSE_W = 8.8, POSE_Z = 0.47;    // per-card slide / roll
  const FLIP_W = 12.6, FLIP_Z = 0.54;   // face flip + depth-lane change (quick, tight)
  const BODY_W = 5.6, BODY_Z = 0.60;    // deck yaw / pitch / slide
  const ROLL_W = 6.2, ROLL_Z = 0.55;    // deck roll (upright ↔ vertical fan)
  const ZOOM_W = 8.2, ZOOM_Z = 0.49;    // group zoom (stack up ↔ scatter down)
  const CAM_W = 5.4, CAM_Z = 0.62;      // camera dolly / truck / crane

  // ---------- group choreography (all spring sequences) ----------
  // The deck lives in the left half of the frame. When it opens into the
  // vertical fan the whole group sits left and rolls ~95°, so the fan runs top
  // to bottom; when it gathers, the stack slides toward centre-left and zooms
  // up to hero size while the camera pushes in and orbits across the split cut.
  const GX0 = -1.02, GY0 = 0.06, ZOOM0 = 1.00, ROLL0 = -1.66, YAW0 = -0.28, PITCH0 = 0.14;
  const GX_STEPS = seqScalar(GX0, [
    [T_ANT, -1.18],            // wind-up: drift a touch further left
    [T_G, -0.24],              // gather: slide toward centre-left
    [T_SP + 0.04, -0.52],      // split cut: drift left under the orbit
    [T_G2 + 0.02, -0.28],      // snap back into the stack
    [T_S, -0.58],              // scatter: settle back into the left half
    [T_R, -0.24],              // regather: back to the stack spot
    [T_O, GX0]                 // fan opens: slide left
  ]);
  const GY_STEPS = seqScalar(GY0, [
    [T_ANT, -0.02],
    [T_G, 0.14],               // stack lifts a little
    [T_SP + 0.04, 0.22],
    [T_G2 + 0.02, 0.12],
    [T_S, 0.06],
    [T_R, 0.14],
    [T_O, GY0]
  ]);
  const ZOOM_STEPS = seqScalar(ZOOM0, [
    [T_ANT, 0.90],             // anticipation: whole deck compresses
    [T_G, 1.56],               // stack: hero size
    [T_SP + 0.04, 1.68],       // split cut: push closer
    [T_G2 + 0.02, 1.48],       // snap back tight
    [T_S, 1.18],               // scatter: cards shrink as they spread
    [T_R, 1.56],               // regather: grow back into the stack
    [T_O, ZOOM0]               // fan: back to base size
  ]);
  const GROLL_STEPS = seqScalar(ROLL0, [
    [T_ANT, -1.78],            // wind-up: lean further into the turn
    [T_G, -0.04],              // stack stands upright
    [T_SP + 0.04, 0.10],       // split cut counter-roll
    [T_G2 + 0.02, -0.02],
    [T_S, -0.22],              // scatter tilts dynamically
    [T_R, 0.00],
    [T_O, ROLL0]               // fan opens: roll back ~95°
  ]);
  const YAW_STEPS = seqScalar(YAW0, [
    [T_ANT, -0.10],
    [T_G, -0.26],
    [T_SP + 0.04, 1.08],       // split cut: dramatic swing showing card depth
    [T_G2 + 0.02, -0.32],
    [T_S, 0.20],
    [T_R, -0.14],
    [T_O, YAW0]
  ]);
  const PITCH_STEPS = seqScalar(PITCH0, [
    [T_ANT, 0.04],
    [T_G, 0.18],
    [T_SP + 0.04, -0.28],
    [T_G2 + 0.02, 0.14],
    [T_S, 0.20],
    [T_R, 0.10],
    [T_O, PITCH0]
  ]);

  // camera: target stays at the origin; the camera itself trucks / cranes /
  // dollies so the deck gets parallax and a real near-far change.
  const CAM0 = [0.00, 0.24, 6.00];
  const CAM_STEPS = seqVec(CAM0, [
    [T_ANT, 0.08, 0.22, 5.68],          // wind-up: ease in
    [T_G, 0.48, 0.38, 4.76],            // gather: push in, rise a touch
    [T_SP + 0.04, -0.82, 0.28, 4.26],   // split cut: swing left and close
    [T_G2 + 0.02, 0.36, 0.26, 4.82],    // snap back right
    [T_S, 0.62, 0.20, 6.38],            // scatter: pull back wide
    [6.25, -0.34, 0.32, 5.48],          // hold: parallax orbit across cloud
    [T_R, 0.24, 0.28, 4.80],            // regather: push in on the stack
    [T_O, CAM0[0], CAM0[1], CAM0[2]]    // fan opens: pull back to rest
  ]);

  // per-card pose steps: FAN → STACK → SPLIT → STACK → SCAT → STACK → FAN
  const KEYS = ["x", "y", "z", "roll", "yaw", "pitch"];
  const SCAT_OUT = 0.46;    // scatter: slide-out lead before depth / yaw / flip
  const UNFLIP_LEAD = 0.50; // regather: unflip starts this long before T_H
  const SLIDE_LEAD = 0.50;  // regather: slide-in starts this long after T_H
  const STEPS = [];
  for (let i = 0; i < NC; i++) {
    const zOrd = ZIP_ORDER[i];
    const rzOrd = 2 - ZIP_ORDER[i];
    const tG = T_G + zOrd * 0.055;
    const tSP = T_SP + abs(i - MID) * 0.042;
    const tG2 = T_G2 + zOrd * 0.040;
    const tS = T_S + i * 0.055;
    const tS2 = tS + SCAT_OUT;
    const tU = T_H - UNFLIP_LEAD + i * 0.028;
    const tH = T_H + SLIDE_LEAD + rzOrd * 0.050;
    const tO = T_O + i * 0.050;
    const st = {};
    for (const k of KEYS) {
      const A = FAN[i][k], B = STACK[i][k], SP = SPLIT_POSE[i][k], C = SCAT[i][k];
      const flipKey = k === "yaw" || k === "pitch";
      const depthKey = k === "z";
      const seq = [
        [tG, B],
        [tSP, SP],
        [tG2, B],
        flipKey || depthKey ? [tS2, C] : [tS, C],
        flipKey || depthKey ? [tU, B] : [tH, B],
        [tO, A]
      ];
      const steps = []; let prev = A;
      // face flips and depth changes carry no reverse wind-up: a pre-tilt or
      // pre-lift would push the card into its neighbour's lane before it has
      // cleared the deck
      const wind = flipKey || depthKey ? 0 : WIND;
      for (let s = 0; s < seq.length; s++) {
        const d = seq[s][1] - prev;
        if (abs(d) > 1e-9) {
          if (wind) steps.push([seq[s][0] - WIND_T, -wind * d]);
          steps.push([seq[s][0], (1 + wind) * d]);
        }
        prev = seq[s][1];
      }
      const quick = flipKey || depthKey;
      st[k] = { list: steps, w: quick ? FLIP_W : POSE_W, damp: quick ? FLIP_Z : POSE_Z };
    }
    STEPS.push(st);
  }

  // ---------- buffers ----------
  const zb = new Float32Array(N);
  const pwx = new Float32Array(N), pwy = new Float32Array(N), pwz = new Float32Array(N);
  const pnx = new Float32Array(N), pny = new Float32Array(N), pnz = new Float32Array(N);
  const ptx = new Float32Array(N), pty = new Float32Array(N), ptz = new Float32Array(N);
  const pu = new Float32Array(N), pv = new Float32Array(N);
  const ptb = new Int8Array(N), pfb = new Int8Array(N);
  const gidx = new Uint8Array(N), gtone = new Uint8Array(N);

  let stats = { coverage: 0, glyphs: 0, tris: 0 };
  let triCount = 0;
  // last evaluated scene state, readable through probe(t) for the self-check gate
  const probePose = [];
  const last = { cam: [0, 0, 0], gx: 0, gy: 0, zoom: 1, roll: 0, yaw: 0, pitch: 0 };

  // ---------- camera ----------
  const cam = { px: 0, py: 0, pz: 0, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1, f: 1 };
  function setCam(pos, target, fovDeg) {
    let fx = target[0] - pos[0], fy = target[1] - pos[1], fz = target[2] - pos[2];
    const fl = sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    let rx = -fz, ry = 0, rz = fx;
    const rl = sqrt(rx * rx + ry * ry + rz * rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    cam.px = pos[0]; cam.py = pos[1]; cam.pz = pos[2];
    cam.fx = fx; cam.fy = fy; cam.fz = fz;
    cam.rx = rx; cam.ry = ry; cam.rz = rz;
    cam.ux = ux; cam.uy = uy; cam.uz = uz;
    cam.f = (H / 2) / Math.tan(fovDeg * PI / 360);
  }

  // ---------- 3D math ----------
  function rotEuler(x, y, z, yaw, pitch, roll) {
    let c = cos(yaw), s = sin(yaw);
    const x1 = x * c + z * s, z1 = -x * s + z * c, y1 = y;
    c = cos(pitch); s = sin(pitch);
    const y2 = y1 * c - z1 * s, z2 = y1 * s + z1 * c, x2 = x1;
    c = cos(roll); s = sin(roll);
    return [x2 * c - y2 * s, x2 * s + y2 * c, z2];
  }

  // ---------- projection & rasterization ----------
  const V0 = new Array(14).fill(0), V1 = new Array(14).fill(0), V2 = new Array(14).fill(0);
  function projVert(x, y, z, nx_, ny_, nz_, tx_, ty_, tz_, out, u, v) {
    const vx = x - cam.px, vy = y - cam.py, vz = z - cam.pz;
    const zv = vx * cam.fx + vy * cam.fy + vz * cam.fz;
    if (zv < 0.06) { out[2] = -1; return; }
    const xv = vx * cam.rx + vy * cam.ry + vz * cam.rz;
    const yv = vx * cam.ux + vy * cam.uy + vz * cam.uz;
    out[0] = W / 2 + xv * cam.f / zv;
    out[1] = H / 2 - yv * cam.f / zv;
    out[2] = zv;
    out[3] = x; out[4] = y; out[5] = z;
    out[6] = nx_; out[7] = ny_; out[8] = nz_;
    out[9] = tx_; out[10] = ty_; out[11] = tz_;
    out[12] = u || 0; out[13] = v || 0;
  }
  function rasterTri(a, b, c3, tag, face) {
    if (a[2] < 0 || b[2] < 0 || c3[2] < 0) return;
    triCount++;
    const cw = W / COLS, ch = H / ROWS;
    const ax = a[0], ay = a[1], bx = b[0], by = b[1], cx = c3[0], cy = c3[1];
    const q0 = max(0, floor(min(ax, bx, cx) / cw));
    const q1 = min(COLS - 1, floor(max(ax, bx, cx) / cw));
    const r0 = max(0, floor(min(ay, by, cy) / ch));
    const r1 = min(ROWS - 1, floor(max(ay, by, cy) / ch));
    if (q0 > q1 || r0 > r1) return;
    const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (abs(d) < 1e-6) return;
    const inv = 1 / d;
    for (let r = r0; r <= r1; r++) {
      const py = (r + 0.5) * ch;
      for (let q = q0; q <= q1; q++) {
        const px = (q + 0.5) * cw;
        const w0 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) * inv;
        const w1 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
        const depth = a[2] * w0 + b[2] * w1 + c3[2] * w2;
        const idx = r * COLS + q;
        if (depth >= zb[idx]) continue;
        zb[idx] = depth;
        pwx[idx] = a[3] * w0 + b[3] * w1 + c3[3] * w2;
        pwy[idx] = a[4] * w0 + b[4] * w1 + c3[4] * w2;
        pwz[idx] = a[5] * w0 + b[5] * w1 + c3[5] * w2;
        pnx[idx] = a[6] * w0 + b[6] * w1 + c3[6] * w2;
        pny[idx] = a[7] * w0 + b[7] * w1 + c3[7] * w2;
        pnz[idx] = a[8] * w0 + b[8] * w1 + c3[8] * w2;
        ptx[idx] = a[9] * w0 + b[9] * w1 + c3[9] * w2;
        pty[idx] = a[10] * w0 + b[10] * w1 + c3[10] * w2;
        ptz[idx] = a[11] * w0 + b[11] * w1 + c3[11] * w2;
        pu[idx] = a[12] * w0 + b[12] * w1 + c3[12] * w2;
        pv[idx] = a[13] * w0 + b[13] * w1 + c3[13] * w2;
        ptb[idx] = tag; pfb[idx] = face;
      }
    }
  }
  function addQuad(p0, p1, p2, p3, n, t, tag, face, uv) {
    const h = !!uv;
    projVert(p0[0], p0[1], p0[2], n[0], n[1], n[2], t[0], t[1], t[2], V0, h ? uv[0][0] : 0, h ? uv[0][1] : 0);
    projVert(p1[0], p1[1], p1[2], n[0], n[1], n[2], t[0], t[1], t[2], V1, h ? uv[1][0] : 0, h ? uv[1][1] : 0);
    projVert(p2[0], p2[1], p2[2], n[0], n[1], n[2], t[0], t[1], t[2], V2, h ? uv[2][0] : 0, h ? uv[2][1] : 0);
    rasterTri(V0, V1, V2, tag, face);
    projVert(p3[0], p3[1], p3[2], n[0], n[1], n[2], t[0], t[1], t[2], V1, h ? uv[3][0] : 0, h ? uv[3][1] : 0);
    rasterTri(V0, V2, V1, tag, face);
  }

  // ---------- deck assembly ----------
  const LC = Array.from({ length: 8 }, () => [0, 0, 0]); // card-local, self-rotated
  const WC = Array.from({ length: 8 }, () => [0, 0, 0]); // world, after group move
  const Q4 = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

  // Card pose in the deck's local frame (before the rigid group move): the
  // single evaluator behind addDeck, probe and the self-check gate.
  function poseOf(t, i, stepsArr = STEPS) {
    const S = stepsArr[i];
    return [
      (S.x.base ?? FAN[i].x) + springSeq(t, S.x.list, S.x.w, S.x.damp),
      (S.y.base ?? FAN[i].y) + springSeq(t, S.y.list, S.y.w, S.y.damp),
      (S.z.base ?? FAN[i].z) + springSeq(t, S.z.list, S.z.w, S.z.damp),
      (S.roll.base ?? FAN[i].roll) + springSeq(t, S.roll.list, S.roll.w, S.roll.damp),
      (S.yaw.base ?? FAN[i].yaw) + springSeq(t, S.yaw.list, S.yaw.w, S.yaw.damp),
      (S.pitch.base ?? FAN[i].pitch) + springSeq(t, S.pitch.list, S.pitch.w, S.pitch.damp)
    ];
  }
  // Local-frame OBB corners of every card at t. The group move is a rigid
  // rotation plus a uniform positive scale, which preserves intersection, so
  // the clipping gate can check these boxes directly.
  function boxesAt(t) {
    const lt = ((t % LOOP) + LOOP) % LOOP;
    const boxes = [];
    for (let i = 0; i < NC; i++) {
      const p = poseOf(lt, i);
      boxes.push(CORN.map(c => {
        const r = rotEuler(c[0], c[1], c[2], p[4], p[5], p[3]);
        return [p[0] + r[0], p[1] + r[1], p[2] + r[2]];
      }));
    }
    return boxes;
  }

  function addDeck(t, sc, yaw, pitch, roll, gx, gy, stepsArr = STEPS, breatheT = -1) {
    probePose.length = 0;
    for (let i = 0; i < NC; i++) {
      let [px, py, pz, cr, cy, cp] = poseOf(t, i, stepsArr);
      if (breatheT >= 0) {
        py += 0.012 * sin(breatheT * 0.85 + i * 0.7);
        cr += 0.008 * sin(breatheT * 0.68 + i * 0.9);
      }
      probePose.push([px, py, pz, cr, cy, cp]);

      for (let k = 0; k < 8; k++) {
        const c = CORN[k];
        const r = rotEuler(c[0], c[1], c[2], cy, cp, cr);
        LC[k][0] = r[0]; LC[k][1] = r[1]; LC[k][2] = r[2];
        const w = rotEuler((px + r[0]) * sc, (py + r[1]) * sc, (pz + r[2]) * sc, yaw, pitch, roll);
        WC[k][0] = w[0] + gx; WC[k][1] = w[1] + gy; WC[k][2] = w[2];
      }
      const base = i * 8;
      for (let f = 0; f < 6; f++) {
        const q = CARD_F[f];
        for (let k = 0; k < 4; k++) {
          const c = WC[q[k]];
          Q4[k][0] = c[0]; Q4[k][1] = c[1]; Q4[k][2] = c[2];
        }
        // face normal & tangent from the self-rotated local corners, then group-rotated
        const a = LC[q[0]], b = LC[q[1]], d = LC[q[3]];
        const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
        const e2x = d[0] - a[0], e2y = d[1] - a[1], e2z = d[2] - a[2];
        const nW = rotEuler(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x, yaw, pitch, roll);
        const tW = rotEuler(e1x, e1y, e1z, yaw, pitch, roll);
        addQuad(Q4[0], Q4[1], Q4[2], Q4[3], nW, tW, 1, base + f, f < 2 ? UVF : null);
      }
    }
  }

  // ---------- glyph selection (3D buffers → chars / tones) ----------
  function buildGrid() {
    let occupied = 0;
    const glyphSet = new Set();
    const L = LIGHT;
    for (let r = 0; r < ROWS; r++) {
      for (let q = 0; q < COLS; q++) {
        const idx = r * COLS + q;
        gidx[idx] = 0;
        if (!ptb[idx]) continue;
        const depth = zb[idx];
        let nX = pnx[idx], nY = pny[idx], nZ = pnz[idx];
        const nl = sqrt(nX * nX + nY * nY + nZ * nZ) || 1; nX /= nl; nY /= nl; nZ /= nl;
        let toX = cam.px - pwx[idx], toY = cam.py - pwy[idx], toZ = cam.pz - pwz[idx];
        const tl = sqrt(toX * toX + toY * toY + toZ * toZ) || 1; toX /= tl; toY /= tl; toZ /= tl;
        if (nX * toX + nY * toY + nZ * toZ < 0) { nX = -nX; nY = -nY; nZ = -nZ; }
        const facing = clamp(nX * toX + nY * toY + nZ * toZ);
        const diff = max(0, nX * L[0] + nY * L[1] + nZ * L[2]);
        const fill = max(0, nX * FILL[0] + nY * FILL[1] + nZ * FILL[2]);
        // facing keeps every camera-visible face solid; key/fill light gives direction
        const lit = diff * 0.50 + fill * 0.14 + facing * 0.36;
        const bias = clamp((pwx[idx] * L[0] + pwy[idx] * L[1] + pwz[idx] * L[2]) * 0.95, -1, 1);
        const face = pfb[idx] % 8;
        const here = pfb[idx];
        // silhouette: facing the void OR a different face / another card
        const edge = q === 0 || q === COLS - 1 || r === 0 || r === ROWS - 1 ||
          !ptb[idx - 1] || !ptb[idx + 1] || !ptb[idx - COLS] || !ptb[idx + COLS] ||
          pfb[idx - 1] !== here || pfb[idx + 1] !== here ||
          pfb[idx - COLS] !== here || pfb[idx + COLS] !== here;
        const fog = clamp((depth - 4.2) / 6.0);
        let shade = clamp((0.54 + 0.56 * lit + 0.09 * bias) * (face === 0 ? 1 : 0.92) * (1 - fog * 0.28));

        // card-face print — front: solid emblem, corner pips, inner frame;
        // back: hollow diamond ring, small core diamond, inner frame
        let pat = 0;
        if (!edge) {
          const u = pu[idx], v = pv[idx];
          const du = abs(u - 0.5), dv = abs(v - 0.5);
          if (face === 0) {
            if (du / 0.20 + dv / 0.29 < 1) {
              pat = du / 0.085 + dv / 0.125 < 1 ? 5 : 2;
            } else if (abs(u - 0.150) / 0.058 + abs(v - 0.850) / 0.076 < 1 ||
                       abs(u - 0.850) / 0.058 + abs(v - 0.150) / 0.076 < 1) pat = 1;
            else {
              const bd = min(min(u, 1 - u), min(v, 1 - v));
              if (bd > 0.048 && bd < 0.086) pat = 3;
            }
          } else if (face === 1) {
            if (du / 0.19 + dv / 0.28 < 1) {
              pat = du / 0.115 + dv / 0.170 < 1 ? (du / 0.065 + dv / 0.095 < 1 ? 6 : 5) : 4;
            }
            else {
              const bd = min(min(u, 1 - u), min(v, 1 - v));
              if (bd > 0.048 && bd < 0.086) pat = 3;
            }
          }
        }
        const th = (BAYER[((r & 3) << 2) | (q & 3)] + 0.5) / 16;
        let chc, tone;
        if (edge) { chc = "#"; tone = 3; }
        else if (face === 0) {
          if (pat === 2 || pat === 1) { chc = "#"; tone = 3; }   // emblem + pips: paper white
          else if (pat === 5) { chc = "o"; tone = 2; }           // cutout core in the emblem
          else if (pat === 3) { chc = "#"; tone = 2; }           // inner frame
          else { chc = "x"; tone = shade > 0.80 ? 2 : 1; }       // calm cyan body
        } else if (face === 1) {
          if (pat === 4) { chc = "#"; tone = 2; }                // diamond ring: bright cyan
          else if (pat === 5 || pat === 6) { chc = "#"; tone = 3; } // core diamond: paper white
          else if (pat === 3) { chc = "#"; tone = 2; }           // inner frame
          else { chc = "o"; tone = 1; }                          // dim open-ring body
        } else {
          const ri = floor(clamp(shade * 9 + th - 0.5, 0, 9.999));
          chc = RAMP[max(0, min(9, ri))];
          tone = shade > 0.86 ? 3 : shade > 0.70 ? 2 : 1;
        }
        gidx[idx] = GIDX[chc] + 1; gtone[idx] = tone;
        occupied++; glyphSet.add(chc);
      }
    }
    stats = { coverage: occupied / N, glyphs: glyphSet.size, tris: triCount };
  }

  // ---------- glyph drawing ----------
  // Cells are blitted as whole runs of same-tone glyphs with a letter-spacing
  // that pins every glyph advance to one cell. One fillText per run instead of
  // one per cell keeps 192×104 at a few ms per frame even on software canvas.
  const runs = [];
  function drawGrid(bgFocus = 1) {
    const C = TOKENS.colors;
    const f = clamp(bgFocus, 0, 1);
    const cw = W / COLS, ch = H / ROWS;
    rect(0, 0, W, H, C.depth);
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, C.depth); g.addColorStop(0.5, C.quiet); g.addColorStop(1, C.depth);
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    runs.length = 0;
    for (let r = 0; r < ROWS; r++) {
      const base = r * COLS;
      let q = 0;
      while (q < COLS) {
        let gi = gidx[base + q];
        if (!gi) { q++; continue; }
        const q0 = q, tone = gtone[base + q];
        let str = "";
        while (q < COLS) {
          gi = gidx[base + q];
          if (!gi || gtone[base + q] !== tone) break;
          str += GLYPHS[gi - 1]; q++;
        }
        runs.push({ r, q0, tone, str });
      }
    }

    const fontSize = min(ch * 1.14, cw * 1.60);
    const palette = [C.cobaltStrong, C.edgeBlue, C.aqua, C.paper];
    const palpha = [
      0.24 + 0.46 * f,
      0.28 + 0.52 * f,
      0.30 + 0.50 * f,
      0.28 + 0.62 * f
    ];
    const shAlpha = 0.18 + 0.44 * f;
    const hlAlpha = 0.015 + 0.145 * f;
    c.save();
    c.font = '700 ' + fontSize + 'px "Cascadia Code", "Consolas", "DejaVu Sans Mono", monospace';
    c.textAlign = "left"; c.textBaseline = "middle";
    const adv = c.measureText ? c.measureText("x").width : cw * 0.6;
    const spaced = "letterSpacing" in c;
    const ls = cw - adv;
    if (spaced) c.letterSpacing = ls.toFixed(3) + "px";
    const ox = spaced ? (cw - adv) / 2 : 0;
    if (spaced) {
      const shx = 0.9, shy = 1.0, hlx = 0.45, hly = 0.55;
      // soft shadow first (same layer for every tone)
      c.globalAlpha = shAlpha; c.fillStyle = C.inkShadow;
      for (let i = 0; i < runs.length; i++) {
        const run = runs[i];
        c.fillText(run.str, run.q0 * cw + ox + shx, (run.r + 0.5) * ch + shy);
      }
      for (let i = 0; i < runs.length; i++) {
        const run = runs[i];
        c.globalAlpha = palpha[run.tone]; c.fillStyle = palette[run.tone];
        c.fillText(run.str, run.q0 * cw + ox, (run.r + 0.5) * ch);
      }
      c.globalAlpha = hlAlpha; c.fillStyle = C.paper;
      for (let i = 0; i < runs.length; i++) {
        const run = runs[i];
        if (run.tone !== 3) continue;
        c.fillText(run.str, run.q0 * cw + ox - hlx, (run.r + 0.5) * ch - hly);
      }
    } else {
      // no letterSpacing support: stamp glyph by glyph, centred per cell
      c.textAlign = "center";
      for (let i = 0; i < runs.length; i++) {
        const run = runs[i], y = (run.r + 0.5) * ch;
        c.globalAlpha = shAlpha; c.fillStyle = C.inkShadow;
        for (let k = 0; k < run.str.length; k++) c.fillText(run.str[k], (run.q0 + k + 0.5) * cw + 0.9, y + 1.0);
        c.globalAlpha = palpha[run.tone]; c.fillStyle = palette[run.tone];
        for (let k = 0; k < run.str.length; k++) c.fillText(run.str[k], (run.q0 + k + 0.5) * cw, y);
        if (run.tone === 3) {
          c.globalAlpha = hlAlpha; c.fillStyle = C.paper;
          for (let k = 0; k < run.str.length; k++) c.fillText(run.str[k], (run.q0 + k + 0.5) * cw - 0.45, y - 0.55);
        }
      }
    }
    c.restore();

  }

  // ---------- chapter-timed spring schedule (same curves, same speeds) ----------
  // Reuses the exact cardistry spring sequences (WIND, POSE_W/Z, FLIP_W/Z, BODY_W/Z,
  // ROLL_W/Z, ZOOM_W/Z, CAM_W/Z, ZIP_ORDER, SCAT_OUT, UNFLIP_LEAD, SLIDE_LEAD),
  // triggered ONLY at chapter boundaries T[1..5] instead of the fixed 12s loop times.
  let chCacheKey = "", chTrack = null;
  function buildChapterTrack(times) {
    const key = times.join(",");
    if (key === chCacheKey && chTrack) return chTrack;
    const t0 = 0.08; // opening spawn / fan-out beat
    const t1 = times[1] ?? 4.2;
    const t2 = times[2] ?? 8.6;
    const t3 = times[3] ?? 13.4;
    const t4 = times[4] ?? 18.0;
    const t5 = times[5] ?? 22.6;
    const tR = t4 + 0.50;
    // Opening rest state before t0: compact folded stack slightly low & back
    const init = { gx: -1.45, gy: -0.58, zoom: 0.58, roll: -0.22, yaw: -0.82, pitch: 0.34, cam: [0.32, 0.06, 6.75] };
    const seqOpen = (v0, keys) => {
      const steps = []; let prev = v0;
      for (let i = 0; i < keys.length; i++) {
        const tt = keys[i][0], vv = keys[i][1], d = vv - prev;
        if (abs(d) > 1e-9) {
          if (i > 0) steps.push([tt - WIND_T, -WIND * d]);
          steps.push([tt, i > 0 ? (1 + WIND) * d : d]);
        }
        prev = vv;
      }
      return steps;
    };
    const seqVecOpen = (v0, keys) => {
      const steps = []; let px = v0[0], py = v0[1], pz = v0[2];
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i], dx = k[1] - px, dy = k[2] - py, dz = k[3] - pz;
        if (abs(dx) + abs(dy) + abs(dz) > 1e-9) {
          if (i > 0) steps.push([k[0] - WIND_T, -WIND * dx, -WIND * dy, -WIND * dz]);
          const m = i > 0 ? (1 + WIND) : 1;
          steps.push([k[0], m * dx, m * dy, m * dz]);
        }
        px = k[1]; py = k[2]; pz = k[3];
      }
      return steps;
    };
    const gx = seqOpen(init.gx, [[t0, GX0], [t1, -0.24], [t2, -0.52], [t3, -0.58], [tR, -0.24], [t5, GX0]]);
    const gy = seqOpen(init.gy, [[t0, GY0], [t1, 0.14], [t2, 0.22], [t3, 0.06], [tR, 0.14], [t5, GY0]]);
    const zoom = seqOpen(init.zoom, [[t0, ZOOM0], [t1, 1.56], [t2, 1.68], [t3, 1.18], [tR, 1.56], [t5, ZOOM0]]);
    const roll = seqOpen(init.roll, [[t0, ROLL0], [t1, -0.04], [t2, 0.10], [t3, -0.22], [tR, 0.00], [t5, ROLL0]]);
    const yaw = seqOpen(init.yaw, [[t0, YAW0], [t1, -0.26], [t2, 1.08], [t3, 0.20], [tR, -0.14], [t5, YAW0]]);
    const pitch = seqOpen(init.pitch, [[t0, PITCH0], [t1, 0.18], [t2, -0.28], [t3, 0.20], [tR, 0.10], [t5, PITCH0]]);
    const cam = seqVecOpen(init.cam, [
      [t0, CAM0[0], CAM0[1], CAM0[2]],
      [t1, 0.48, 0.38, 4.76],
      [t2, -0.82, 0.28, 4.26],
      [t3, 0.62, 0.20, 6.38],
      [tR, 0.24, 0.28, 4.80],
      [t5, CAM0[0], CAM0[1], CAM0[2]]
    ]);
    const cardSteps = [];
    for (let i = 0; i < NC; i++) {
      const zOrd = ZIP_ORDER[i], rzOrd = 2 - ZIP_ORDER[i];
      const tInit = t0 + i * 0.050;
      const tG = t1 + zOrd * 0.055;
      const tSP = t2 + abs(i - MID) * 0.042;
      const tS = t3 + i * 0.055;
      const tS2 = tS + SCAT_OUT;
      const tU = t4 - UNFLIP_LEAD + i * 0.028;
      const tH = t4 + SLIDE_LEAD + rzOrd * 0.050;
      const tO = t5 + i * 0.050;
      const st = {};
      for (const k of KEYS) {
        const A = FAN[i][k], B = STACK[i][k], SP = SPLIT_POSE[i][k], C = SCAT[i][k];
        const flipKey = k === "yaw" || k === "pitch";
        const depthKey = k === "z";
        // Start from STACK at t=0, fan out immediately at tInit -> A, then follow chapters
        const seq = [
          [tInit, A],
          [tG, B],
          [tSP, SP],
          flipKey || depthKey ? [tS2, C] : [tS, C],
          flipKey || depthKey ? [tU, B] : [tH, B],
          [tO, A]
        ];
        const steps = []; let prev = B;
        const wind = flipKey || depthKey ? 0 : WIND;
        for (let s = 0; s < seq.length; s++) {
          const d = seq[s][1] - prev;
          if (abs(d) > 1e-9) {
            if (wind && s > 0) steps.push([seq[s][0] - WIND_T, -wind * d]);
            steps.push([seq[s][0], (wind && s > 0 ? 1 + wind : 1) * d]);
          }
          prev = seq[s][1];
        }
        const quick = flipKey || depthKey;
        st[k] = { list: steps, w: quick ? FLIP_W : POSE_W, damp: quick ? FLIP_Z : POSE_Z, base: B };
      }
      cardSteps.push(st);
    }
    chCacheKey = key;
    chTrack = { init, gx, gy, zoom, roll, yaw, pitch, cam, cardSteps };
    return chTrack;
  }

  // ---------- scene director ----------
  const camOff = [0, 0, 0];
  function frameAt(t, chapterMode = false, rawT = t) {
    const useChapters = chapterMode && typeof T !== "undefined" && T.length > 1;
    const tr = useChapters ? buildChapterTrack(T) : null;
    const evT = useChapters ? rawT : t;
    let yaw = (tr ? tr.init.yaw : YAW0) + springSeq(evT, tr ? tr.yaw : YAW_STEPS, BODY_W, BODY_Z);
    let pitch = (tr ? tr.init.pitch : PITCH0) + springSeq(evT, tr ? tr.pitch : PITCH_STEPS, BODY_W, BODY_Z);
    let roll = (tr ? tr.init.roll : ROLL0) + springSeq(evT, tr ? tr.roll : GROLL_STEPS, ROLL_W, ROLL_Z);
    const sc = (tr ? tr.init.zoom : ZOOM0) + springSeq(evT, tr ? tr.zoom : ZOOM_STEPS, ZOOM_W, ZOOM_Z);
    let gx = (tr ? tr.init.gx : GX0) + springSeq(evT, tr ? tr.gx : GX_STEPS, BODY_W, BODY_Z);
    let gy = (tr ? tr.init.gy : GY0) + springSeq(evT, tr ? tr.gy : GY_STEPS, BODY_W, BODY_Z);
    springVec(evT, tr ? tr.cam : CAM_STEPS, CAM_W, CAM_Z, camOff);
    const c0 = tr ? tr.init.cam : CAM0;
    let cx = c0[0] + camOff[0], cy = c0[1] + camOff[1], cz = c0[2] + camOff[2];
    if (useChapters) {
      // Gentle idle breathing between chapter cuts
      gx    += 0.022 * sin(rawT * 0.72);
      gy    += 0.020 * sin(rawT * 0.60 + 0.6);
      yaw   += 0.032 * sin(rawT * 0.54 + 0.2);
      pitch += 0.020 * sin(rawT * 0.48 + 1.1);
      cz    += 0.09  * sin(rawT * 0.46);
    }
    setCam([cx, cy, cz], [0, 0, 0], 38);
    zb.fill(Infinity); ptb.fill(0); pfb.fill(0);
    triCount = 0;
    addDeck(evT, sc, yaw, pitch, roll, gx, gy, tr ? tr.cardSteps : STEPS, useChapters ? rawT : -1);
    buildGrid();
    last.cam[0] = cx; last.cam[1] = cy; last.cam[2] = cz;
    last.gx = gx; last.gy = gy; last.zoom = sc; last.roll = roll; last.yaw = yaw; last.pitch = pitch;
    return evT;
  }
  function draw(t) {
    const inVideo = typeof T !== "undefined" && Array.isArray(T) && T.length > 1;
    frameAt(((t % LOOP) + LOOP) % LOOP, inVideo, t);
    // In video mode, keep the 3D card deck permanently recessed (low presence) so foreground stays dominant.
    drawGrid(inVideo ? 0 : 1);
  }
  function grid(t) {
    const lt = ((t % LOOP) + LOOP) % LOOP;
    frameAt(lt);
    const chars = new Array(ROWS), tones = new Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      const cr = new Array(COLS), tr = new Array(COLS), base = r * COLS;
      for (let q = 0; q < COLS; q++) {
        const gi = gidx[base + q];
        cr[q] = gi ? GLYPHS[gi - 1] : " ";
        tr[q] = gtone[base + q];
      }
      chars[r] = cr; tones[r] = tr;
    }
    return { cols: COLS, rows: ROWS, chars, tones, offsets: new Array(ROWS).fill({ x: 0, y: 0 }), time: lt };
  }
  function probe(t) {
    const lt = ((t % LOOP) + LOOP) % LOOP;
    frameAt(lt);
    return {
      time: lt, cam: last.cam.slice(), gx: last.gx, gy: last.gy, zoom: last.zoom,
      roll: last.roll, yaw: last.yaw, pitch: last.pitch,
      cards: probePose.map(p => p.slice()),
      boxes: boxesAt(lt)
    };
  }
  // Scene spec: the numbers the design contract and the self-check gate refer to.
  const SCENE = Object.freeze({
    id: "deck",
    name: "3D ASCII / DECK",
    cards: NC,
    cardSize: { width: CW, height: CH, thickness: CT },
    grid: [COLS, ROWS],
    loop: LOOP,
    verbs: ["gather", "scatter", "dolly", "fan"],
    windUp: WIND,
    stagger: { gather: 0.055, scatter: 0.055, regather: 0.050, open: 0.050 },
    staging: { scatterOut: SCAT_OUT, unflipLead: UNFLIP_LEAD, slideLead: SLIDE_LEAD },
    stops: {
      roll: { fan: ROLL0, stack: -0.04 },
      zoom: { fan: ZOOM0, compress: 0.90, stack: 1.56, showcase: 1.68, scatter: 1.18 },
      slideX: { fan: GX0, stack: -0.24, scatter: -0.58 },
      camZ: { fan: CAM0[2], stack: 4.76, showcase: 4.26, scatter: 6.38 }
    },
    spring: {
      pose: [POSE_W, POSE_Z], flip: [FLIP_W, FLIP_Z], body: [BODY_W, BODY_Z],
      roll: [ROLL_W, ROLL_Z], zoom: [ZOOM_W, ZOOM_Z], cam: [CAM_W, CAM_Z]
    },
    phases: PHASES
  });
  function render(t) {
    const lt = ((t % LOOP) + LOOP) % LOOP;
    draw(lt);
    return {
      mode: "ascii",
      label: "3D ASCII / DECK",
      detail: "3D ASCII · " + stats.tris + " TRIS · " + Math.round(stats.coverage * 100) + "% FIELD · " + stats.glyphs + " GLYPHS"
    };
  }
  return { render, draw, grid, probe, boxesAt, COLS, ROWS, LOOP, PHASES, SCENE, stats: () => stats };
})();

// ============================================================================
// Public background contract (runtime/components, preview and the density gate).
// ASCII_ART.measure / difference / maskDifference / audit are engine-agnostic:
// they only read { cols, rows, chars, tones } frames, so any future scene that
// implements ASCII3D.grid(t) is measured and gated by the same code.
// ============================================================================
const ASCII_ART = (() => {
  const COLS = ASCII3D.COLS, ROWS = ASCII3D.ROWS;
  // Calibrated for the 192x104 deck grid (4x the cells of the old 96x52 field):
  // 16% cell coverage on 4x cells is ~70% of the old 27% ink floor per screen area.
  // Glyph variety floor is 3 because the 3D scene encodes form through silhouette,
  // pattern and depth tone ( # x o ) instead of a luminance ramp.
  const LIMITS = Object.freeze({
    coverage: 0.16, focalCoverage: 0.25, maxWindowCoverage: 0.56,
    largestCluster: 0.035, uniqueGlyphs: 3, motionDifference: 0.055,
    deconstructionMaskChange: 0.025, reassemblyMaskChange: 0.025
  });
  // Scene contract for the self-check gate: composition, spatial channels, curve shape.
  const SCENE_LIMITS = Object.freeze({
    centroidXMax: 0.45, fanHeightMin: 0.60,
    zoomMinMax: 0.96, zoomMaxMin: 1.52,
    rollFan: -1.66, rollFanTol: 0.08, rollStackAbsMax: 0.30,
    slideXMin: 0.50, camZRangeMin: 1.00,
    zetaMin: 0.45, zetaMax: 0.80, windUpMin: 0.05, windUpMax: 0.12,
    frameDeltaMax: 0.14,
    penetrationMax: 0, clearanceMin: 0.004
  });
  function grid(t) { return ASCII3D.grid(t); }
  function measure(frame) {
    const { chars, cols, rows } = frame;
    let occupied = 0, unique = new Set(), focal = 0, focalTotal = 0, maxWindow = 0;
    const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const ch = chars[y][x], on = ch !== " ";
      if (on) { occupied++; unique.add(ch); mask[y][x] = true; }
      if (x >= Math.floor(cols * .15) && x < Math.ceil(cols * .85) && y >= Math.floor(rows * .08) && y < Math.ceil(rows * .90)) { focalTotal++; if (on) focal++; }
    }
    const wx = Math.max(8, Math.floor(cols * .16)), wy = Math.max(6, Math.floor(rows * .18));
    for (let y = 0; y <= rows - wy; y += Math.max(2, Math.floor(wy / 2))) for (let x = 0; x <= cols - wx; x += Math.max(2, Math.floor(wx / 2))) {
      let n = 0; for (let yy = y; yy < y + wy; yy++) for (let xx = x; xx < x + wx; xx++) if (mask[yy][xx]) n++;
      maxWindow = Math.max(maxWindow, n / (wx * wy));
    }
    let largest = 0;
    const seen = Array.from({ length: rows }, () => Array(cols).fill(false));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (!mask[y][x] || seen[y][x]) continue;
      let count = 0, stack = [[x, y]]; seen[y][x] = true;
      while (stack.length) {
        const [cx, cy] = stack.pop(); count++;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const nx = cx + ox, ny = cy + oy;
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && mask[ny][nx] && !seen[ny][nx]) { seen[ny][nx] = true; stack.push([nx, ny]); }
        }
      }
      largest = Math.max(largest, count);
    }
    return { coverage: occupied / (cols * rows), focalCoverage: focal / Math.max(1, focalTotal), maxWindowCoverage: maxWindow, largestCluster: largest / (cols * rows), uniqueGlyphs: unique.size, occupied, total: cols * rows };
  }
  function difference(a, b) {
    let changed = 0, total = a.cols * a.rows;
    for (let y = 0; y < a.rows; y++) for (let x = 0; x < a.cols; x++) if (a.chars[y][x] !== b.chars[y][x]) changed++;
    return changed / total;
  }
  function maskDifference(a, b) {
    let changed = 0, total = a.cols * a.rows;
    for (let y = 0; y < a.rows; y++) for (let x = 0; x < a.cols; x++) if ((a.chars[y][x] !== " ") !== (b.chars[y][x] !== " ")) changed++;
    return changed / total;
  }
  function audit() {
    const times = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12];
    const frames = times.map(t => ({ time: t, metrics: measure(grid(t)) }));
    const issues = [];
    for (const f of frames) {
      const m = f.metrics;
      if (m.coverage < LIMITS.coverage) issues.push({ code: "ASCII_LOW_DENSITY", time: f.time, metric: "coverage", value: m.coverage, min: LIMITS.coverage });
      if (m.focalCoverage < LIMITS.focalCoverage) issues.push({ code: "ASCII_LOW_FOCAL_DENSITY", time: f.time, metric: "focalCoverage", value: m.focalCoverage, min: LIMITS.focalCoverage });
      if (m.maxWindowCoverage < LIMITS.maxWindowCoverage) issues.push({ code: "ASCII_NO_DENSE_REGION", time: f.time, metric: "maxWindowCoverage", value: m.maxWindowCoverage, min: LIMITS.maxWindowCoverage });
      if (m.largestCluster < LIMITS.largestCluster) issues.push({ code: "ASCII_NO_COHERENT_FORM", time: f.time, metric: "largestCluster", value: m.largestCluster, min: LIMITS.largestCluster });
      if (m.uniqueGlyphs < LIMITS.uniqueGlyphs) issues.push({ code: "ASCII_GLYPH_VARIETY", time: f.time, metric: "uniqueGlyphs", value: m.uniqueGlyphs, min: LIMITS.uniqueGlyphs });
    }
    const motion = [[0, 3], [3, 6], [6, 9], [9, 12]].map(([a, b]) => ({ from: a, to: b, difference: difference(grid(a), grid(b)) }));
    for (const w of motion) if (w.difference < LIMITS.motionDifference) issues.push({ code: "ASCII_STATIC_OR_WEAK_MOTION", from: w.from, to: w.to, value: w.difference, min: LIMITS.motionDifference });
    const deconstruct = maskDifference(grid(0), grid(3));
    const reassemble = maskDifference(grid(6), grid(9));
    if (deconstruct < LIMITS.deconstructionMaskChange) issues.push({ code: "ASCII_NO_DECONSTRUCTION", from: 0, to: 3, value: deconstruct, min: LIMITS.deconstructionMaskChange });
    if (reassemble < LIMITS.reassemblyMaskChange) issues.push({ code: "ASCII_NO_REASSEMBLY", from: 6, to: 9, value: reassemble, min: LIMITS.reassemblyMaskChange });
    return { status: issues.length ? "BLOCK" : "PASS", issues, frames, deconstructionMaskChange: deconstruct, reassemblyMaskChange: reassemble, motion };
  }
  function draw(t) { ASCII3D.draw(t); }
  return { cols: COLS, rows: ROWS, grid, measure, difference, maskDifference, audit, draw, probe: ASCII3D.probe, boxesAt: ASCII3D.boxesAt, SCENE: ASCII3D.SCENE, LIMITS, SCENE_LIMITS };
})();
