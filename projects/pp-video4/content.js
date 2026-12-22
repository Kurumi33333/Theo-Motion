// What is a perfect pixel (pp-video4).
// 33.6 s, 5 chapters. Timeline (UI seconds):
//   Ch1 0.0-7.4    Hero close-up "完美像素" + voxels icon (0-3.0), heart sprite on a lattice,
//                  snap + guide flash (4.55), magnifier lens on the notch (5.5-7.0)
//   Ch2 7.4-15.0   4x4 tile splits into nearest vs bilinear 12x12 panels (8.2), scan reveal,
//                  lens sweeps bilinear -> nearest (10.4-12.5), hero close-up "不插值" + die (12.9-15.0)
//   Ch3 15.0-22.4  x2 / x3 / x4 segment rows, then x2.5 uneven widths 2-3-2-3 with cross mark
//   Ch4 22.4-28.6  one-pixel line slides half a pixel (blur) and snaps to the grid (24.9);
//                  fractional vs whole-pixel heart, lens on the halo
//   Ch5 28.6-33.6  three keywords, crisp heart assembles, closing lockup at y=656

const PP_HEART = ['.XX..XX.', 'XHXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'];
const PP_HW = 8, PP_HH = 7;
const PP_HC = [];
for (let y = 0; y < PP_HH; y++) for (let x = 0; x < PP_HW; x++) {
  const ch = PP_HEART[y][x];
  if (ch !== '.') PP_HC.push({ x, y, hl: ch === 'H' });
}
// the same heart drawn at a half-pixel offset: each output cell averages 4 source cells (bilinear)
const PP_BLUR = [];
for (let y = 0; y <= PP_HH; y++) for (let x = 0; x <= PP_HW; x++) {
  let s = 0;
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const sx = x - 1 + dx, sy = y - 1 + dy;
    if (sx >= 0 && sx < PP_HW && sy >= 0 && sy < PP_HH && PP_HEART[sy][sx] !== '.') s++;
  }
  if (s > 0) PP_BLUR.push({ x, y, v: s / 4 });
}
// 4x4 source tile (a diagonal) upscaled x3 to 12x12 with the two real sampling formulas
const PP_SRC = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
const PP_NEAR = [], PP_BIL = [];
for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
  PP_NEAR.push({ x, y, v: PP_SRC[Math.floor(y / 3)][Math.floor(x / 3)] });
  const gx = (x + 0.5) / 3 - 0.5, gy = (y + 0.5) / 3 - 0.5;
  const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const g = (ix, iy) => PP_SRC[Math.min(3, Math.max(0, iy))][Math.min(3, Math.max(0, ix))];
  const v = g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy;
  PP_BIL.push({ x, y, v });
}

function drawContent(t) {
  element('pixels', () => {
    // magnifier lens: dark backing, real circular clip, rim and handle
    const lens = (lx, ly, R, Z, a, inner) => {
      alpha(a, () => {
        line(lx + R * 0.7, ly + R * 0.7, lx + R * 0.7 + 58, ly + R * 0.7 + 58, paper, 9);
        circ(lx, ly, R + 4, ink);
        clip(lx - R, ly - R, 2 * R, 2 * R, () => {
          withPose({ x: lx, y: ly, scale: Z }, () => inner(lx, ly));
        }, R);
        circ(lx, ly, R, aqua, true, 4);
        circ(lx, ly, R + 5, paper, true, 1.5);
      });
    };
    const oceanMid = TOKENS.colors.oceanMid;

    // ===== Chapter 1: heart sprite on a lattice (3.05 - 7.35) =====
    if (t >= 3.05 && t < 7.35) {
      const ex = S(t, 6.98, 7.28);
      const CS = 36, SX = 150, SY = 236;
      for (let i = 0; i <= PP_HW; i++) {
        const k = ep(t, 3.1 + i * 0.035, 3.5 + i * 0.035);
        alpha(k * (1 - ex) * 0.38, () => line(SX + i * CS - ex * 30, SY, SX + i * CS - ex * 30, SY + k * PP_HH * CS, aqua, 1.5));
      }
      for (let j = 0; j <= PP_HH; j++) {
        const k = ep(t, 3.12 + j * 0.04, 3.52 + j * 0.04);
        alpha(k * (1 - ex) * 0.38, () => line(SX - ex * 30, SY + j * CS, SX - ex * 30 + k * PP_HW * CS, SY + j * CS, aqua, 1.5));
      }
      const pop = t < 4.55 ? 1 : 1 + 0.06 * (1 - clamp(limitedSpring(t - 4.55)));
      withPose({ x: SX + 4 * CS - ex * 30, y: SY + 3.5 * CS, scale: pop }, () => {
        for (const cl of PP_HC) {
          const di = t - (3.5 + cl.y * 0.1 + cl.x * 0.012);
          const a = ep(di, 0, 0.16) * (1 - ex);
          if (a <= 0.005) continue;
          const w = CS * mix(0.35, 1, clamp(limitedSpring(di), 0, 1.08));
          const cx0 = (cl.x + 0.5) * CS - 4 * CS, cy0 = (cl.y + 0.5) * CS - 3.5 * CS;
          alpha(a, () => rect(cx0 - w / 2, cy0 - w / 2, w, w, cl.hl ? paper : aqua));
        }
      });
      // guide flash on snap
      const fl = ep(t, 4.55, 4.62) * (1 - S(t, 4.62, 4.98)) * (1 - ex);
      if (fl > 0.005) {
        alpha(fl * 0.9, () => {
          line(SX, SY - 34, SX, SY + PP_HH * CS + 34, paper, 2);
          line(SX + PP_HW * CS, SY - 34, SX + PP_HW * CS, SY + PP_HH * CS + 34, paper, 2);
          line(SX - 34, SY, SX + PP_HW * CS + 34, SY, paper, 2);
          line(SX - 34, SY + PP_HH * CS, SX + PP_HW * CS + 34, SY + PP_HH * CS, paper, 2);
        });
      }
      // magnifier on the notch between the two lobes
      const la = ep(t, 5.5, 5.72) * (1 - ex);
      if (la > 0.005) {
        const u = clamp(limitedSpring(t - 5.5), 0, 1.1);
        const lx = mix(660, 294, u) + Math.sin(t * 1.7) * 5, ly = mix(470, 292, u) + Math.cos(t * 1.4) * 4;
        lens(lx, ly, 82 * mix(0.6, 1, Math.min(u, 1)), 2.3, la, (cx1, cy1) => {
          for (const cl of PP_HC) rect(SX + cl.x * CS - cx1, SY + cl.y * CS - cy1, CS, CS, cl.hl ? paper : aqua);
        });
      }
    }

    // ===== Chapter 2: nearest vs bilinear (7.38 - 12.8) =====
    if (t >= 7.38 && t < 12.82) {
      const ex = S(t, 12.45, 12.78);
      // source tile -> chip
      const sa = ep(t, 7.38, 7.62) * (1 - ex);
      if (sa > 0.005) {
        const u = S(t, 8.2, 8.75);
        const cs = mix(44, 12, u) * mix(0.8, 1, clamp(limitedSpring(t - 7.38), 0, 1.08));
        const scx = 480, scy = mix(330, 205, u);
        alpha(sa, () => {
          alpha(0.85, () => rect(scx - 2 * cs - 4, scy - 2 * cs - 4, 4 * cs + 8, 4 * cs + 8, ink));
          for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
            if (PP_SRC[y][x] > 0) rect(scx - 2 * cs + x * cs, scy - 2 * cs + y * cs, cs, cs, paper);
          }
          line(scx - 2 * cs - 4, scy - 2 * cs - 4, scx + 2 * cs + 4, scy - 2 * cs - 4, aqua, 2);
          line(scx - 2 * cs - 4, scy + 2 * cs + 4, scx + 2 * cs + 4, scy + 2 * cs + 4, aqua, 2);
        });
      }
      // two 12x12 panels fly out of the tile
      const pa = ep(t, 8.25, 8.5) * (1 - ex);
      if (pa > 0.005) {
        const sp = clamp(limitedSpring(t - 8.25), 0, 1.06);
        const reveal = S(t, 8.7, 9.5) * 12;
        for (let side = 0; side < 2; side++) {
          const cx2 = mix(480, side ? 690 : 270, sp) + (side ? 1 : -1) * 90 * ex;
          const ox = cx2 - 120, oy = 240;
          const arr = side ? PP_BIL : PP_NEAR;
          alpha(pa, () => {
            alpha(0.85, () => rect(ox - 4, oy - 4, 248, 248, ink));
          });
          for (const cl of arr) {
            const rv = clamp(reveal - cl.x);
            if (cl.v > 0.01 && rv > 0) alpha(pa * cl.v * rv, () => rect(ox + cl.x * 20, oy + cl.y * 20, 20, 20, paper));
          }
          alpha(pa, () => {
            line(ox - 4, oy - 4, ox + 244, oy - 4, aqua, 2);
            line(ox - 4, oy + 244, ox + 244, oy + 244, aqua, 2);
          });
        }
        if (reveal < 12 && reveal > 0) {
          for (let side = 0; side < 2; side++) {
            const ox = mix(480, side ? 690 : 270, sp) - 120;
            alpha(pa * 0.9, () => line(ox + reveal * 20, 236, ox + reveal * 20, 484, aqua, 2));
          }
        }
      }
      // lens sweeps bilinear -> nearest
      const la = ep(t, 10.4, 10.62) * (1 - S(t, 12.4, 12.65));
      if (la > 0.005) {
        const mv = S(t, 11.5, 12.1);
        const u = clamp(limitedSpring(t - 10.4), 0, 1.1);
        const baseX = mix(660, 240, mv), baseY = 330 - 46 * Math.sin(Math.PI * mv);
        const lx = mix(790, baseX, Math.min(u, 1)), ly = mix(520, baseY, Math.min(u, 1));
        const useBil = lx > 465;
        const arr = useBil ? PP_BIL : PP_NEAR, pox = useBil ? 570 : 150;
        lens(lx, ly, 84 * mix(0.6, 1, Math.min(u, 1)), 2.6, la, (cx1, cy1) => {
          for (const cl of arr) if (cl.v > 0.01) alpha(cl.v, () => rect(pox + cl.x * 20 - cx1, 240 + cl.y * 20 - cy1, 20, 20, paper));
        });
      }
    }

    // ===== Chapter 3: integer scale rows (15.0 - 22.3) =====
    if (t >= 15.0 && t < 18.42) {
      const ex = S(t, 18.08, 18.4);
      const scales = [2, 3, 4], ys = [270, 356, 442], cols = [aqua, paper, oceanMid, dim];
      const ga = ep(t, 15.05, 15.4) * (1 - ex);
      if (ga > 0.005) alpha(ga * 0.5, () => line(330 - ex * 40, 240, 330 - ex * 40, 500, aqua, 1.5));
      for (let i = 0; i < 3; i++) {
        const w = scales[i] * 22;
        for (let s = 0; s < 4; s++) {
          const di = t - (15.1 + i * 0.35 + s * 0.07);
          const a = ep(di, 0, 0.14) * (1 - ex);
          if (a <= 0.005) continue;
          const h = 56 * clamp(limitedSpring(di), 0, 1.06);
          alpha(a, () => rect(330 + s * w - ex * 40, ys[i] + 28 - h / 2, w, h, cols[s]));
        }
        const ck = ep(t, 15.1 + i * 0.35 + 0.5, 15.1 + i * 0.35 + 0.72) * (1 - ex);
        if (ck > 0.005) {
          const cx3 = 330 + 4 * w + 40 - ex * 40, cy3 = ys[i] + 28;
          alpha(ck, () => {
            line(cx3 - 13, cy3, cx3 - 4, cy3 + 10, aqua, 4);
            line(cx3 - 4, cy3 + 10, cx3 + 14, cy3 - 11, aqua, 4);
          });
        }
      }
    }
    if (t >= 18.32 && t < 22.32) {
      const ex = S(t, 21.98, 22.28);
      const U = 26, X0 = 330, YC = 350, BH = 80;
      const wid = [2, 3, 2, 3];
      let xs = X0;
      for (let s = 0; s < 4; s++) {
        const w = wid[s] * U;
        const di = t - (18.5 + s * 0.12);
        const a = ep(di, 0, 0.16) * (1 - ex);
        if (a > 0.005) {
          const sp = clamp(limitedSpring(di), 0, 1.06);
          const xx = xs + mix(60, 0, sp) - ex * 50;
          alpha(a, () => {
            rect(xx, YC - BH / 2, w, BH, [aqua, paper, oceanMid, dim][s]);
            for (let k = 1; k < wid[s]; k++) line(xx + k * U, YC - BH / 2, xx + k * U, YC + BH / 2, ink, 1.5);
          });
        }
        // uneven ones get an aqua outline
        const ha = (wid[s] === 3 ? ep(t, 19.55 + (s > 1 ? 0.12 : 0), 19.75 + (s > 1 ? 0.12 : 0)) : 0) * (1 - ex);
        if (ha > 0.005) {
          const xx = xs - ex * 50;
          alpha(ha, () => {
            line(xx, YC - BH / 2 - 7, xx + w, YC - BH / 2 - 7, aqua, 4);
            line(xx, YC + BH / 2 + 7, xx + w, YC + BH / 2 + 7, aqua, 4);
          });
        }
        xs += w;
      }
      // actual vs ideal boundaries
      const ta = ep(t, 19.2, 19.5) * (1 - ex);
      if (ta > 0.005) {
        alpha(ta, () => {
          let bx = X0;
          for (let s = 0; s <= 4; s++) {
            line(bx - ex * 50, YC + BH / 2 + 22, bx - ex * 50, YC + BH / 2 + 44, aqua, 2.5);
            if (s < 4) bx += wid[s] * U;
          }
          for (let s = 0; s <= 4; s++) line(X0 + s * 65 - ex * 50, YC + BH / 2 + 52, X0 + s * 65 - ex * 50, YC + BH / 2 + 70, paper, 1.5);
        });
      }
      // cross mark
      const xa = ep(t, 20.35, 20.55) * (1 - ex);
      if (xa > 0.005) {
        const sp = clamp(limitedSpring(t - 20.35), 0, 1.08);
        const cx4 = X0 + 260 + 62 - ex * 50, cy4 = YC, d = 17 * sp;
        alpha(xa, () => {
          line(cx4 - d, cy4 - d, cx4 + d, cy4 + d, aqua, 5);
          line(cx4 - d, cy4 + d, cx4 + d, cy4 - d, aqua, 5);
        });
      }
    }

    // ===== Chapter 4: one-pixel line vs the pixel grid (22.4 - 25.7) =====
    if (t >= 22.28 && t < 25.68) {
      const ex = S(t, 25.4, 25.65);
      const OX = 240, OY = 260, CW = 40, NC = 12, NR = 5;
      for (let i = 0; i <= NC; i++) {
        const k = ep(t, 22.3 + i * 0.03, 22.62 + i * 0.03);
        alpha(k * (1 - ex) * 0.4, () => line(OX + i * CW, OY, OX + i * CW, OY + k * NR * CW, aqua, 1.5));
      }
      for (let j = 0; j <= NR; j++) {
        const k = ep(t, 22.32 + j * 0.05, 22.66 + j * 0.05);
        alpha(k * (1 - ex) * 0.4, () => line(OX, OY + j * CW, OX + k * NC * CW, OY + j * CW, aqua, 1.5));
      }
      const p = t < 24.9 ? 0.5 * S(t, 23.75, 24.3) : 0.5 + 0.5 * clamp(limitedSpring(t - 24.9), 0, 1);
      const la = ep(t, 23.1, 23.3) * (1 - ex);
      if (la > 0.005) {
        const dropY = mix(-26, 0, clamp(limitedSpring(t - 23.1), 0, 1.06));
        alpha(la * (1 - p), () => rect(OX + 5 * CW, OY + dropY, CW, NR * CW, aqua));
        alpha(la * p, () => rect(OX + 6 * CW, OY + dropY, CW, NR * CW, aqua));
      }
      const fl = ep(t, 24.9, 24.97) * (1 - S(t, 24.97, 25.3)) * (1 - ex);
      if (fl > 0.005) {
        alpha(fl * 0.9, () => {
          line(OX + 6 * CW, OY - 38, OX + 6 * CW, OY + NR * CW + 38, paper, 2.5);
          line(OX + 7 * CW, OY - 38, OX + 7 * CW, OY + NR * CW + 38, paper, 2.5);
        });
      }
    }
    // fractional vs whole-pixel heart (25.8 - 28.5)
    if (t >= 25.78 && t < 28.52) {
      const ex = S(t, 28.2, 28.5);
      const CS = 22;
      const dl = t - 25.85, dr = t - 26.1;
      const al = ep(dl, 0, 0.2) * (1 - ex), ar = ep(dr, 0, 0.2) * (1 - ex);
      const lxo = mix(-70, 0, clamp(limitedSpring(dl), 0, 1.06)) - ex * 60;
      const rxo = mix(70, 0, clamp(limitedSpring(dr), 0, 1.06)) + ex * 60;
      if (al > 0.005) {
        alpha(al, () => {
          for (const cl of PP_BLUR) alpha(cl.v, () => rect(170 + lxo + cl.x * CS, 270 + cl.y * CS, CS, CS, aqua));
        });
      }
      if (ar > 0.005) {
        alpha(ar, () => {
          for (const cl of PP_HC) rect(620 + rxo + cl.x * CS, 270 + cl.y * CS, CS, CS, cl.hl ? paper : aqua);
        });
      }
      const la = ep(t, 26.9, 27.1) * (1 - S(t, 28.0, 28.22));
      if (la > 0.005) {
        const u = clamp(limitedSpring(t - 26.9), 0, 1.1);
        const lx = mix(400, 214, Math.min(u, 1)), ly = mix(450, 300, Math.min(u, 1));
        lens(lx, ly, 72 * mix(0.6, 1, Math.min(u, 1)), 2.6, la, (cx1, cy1) => {
          for (const cl of PP_BLUR) alpha(cl.v, () => rect(170 + cl.x * CS - cx1, 270 + cl.y * CS - cy1, CS, CS, aqua));
        });
      }
    }

    // ===== Chapter 5: keywords markers + crisp heart (28.65 - 33.6) =====
    if (t >= 28.65 && t < 30.9) {
      const ys = [300, 390, 480], t0 = [28.75, 29.1, 29.45];
      for (let i = 0; i < 3; i++) {
        const ex = S(t, 30.55 + i * 0.1, 30.8 + i * 0.1);
        const di = t - t0[i];
        const a = ep(di, 0, 0.14) * (1 - ex);
        if (a <= 0.005) continue;
        const sz = 24 * clamp(limitedSpring(di), 0, 1.1);
        alpha(a, () => rect(100 - sz / 2 - ex * 20, ys[i] - 19 - sz / 2, sz, sz, aqua));
      }
    }
    if (t >= 30.8) {
      const CS = 28, HX = 480 - 4 * CS, HY = 232;
      for (const cl of PP_HC) {
        const di = t - (30.85 + cl.y * 0.09 + cl.x * 0.012);
        const a = ep(di, 0, 0.15);
        if (a <= 0.005) continue;
        const w = CS * mix(0.35, 1, clamp(limitedSpring(di), 0, 1.08));
        alpha(a, () => rect(HX + (cl.x + 0.5) * CS - w / 2, HY + (cl.y + 0.5) * CS - w / 2, w, w, cl.hl ? paper : aqua));
      }
      const fl = ep(t, 31.9, 31.96) * (1 - S(t, 31.96, 32.32));
      if (fl > 0.005) {
        alpha(fl * 0.9, () => {
          line(HX, HY - 30, HX, HY + PP_HH * CS + 30, paper, 2);
          line(HX + PP_HW * CS, HY - 30, HX + PP_HW * CS, HY + PP_HH * CS + 30, paper, 2);
          line(HX - 30, HY, HX + PP_HW * CS + 30, HY, paper, 2);
          line(HX - 30, HY + PP_HH * CS, HX + PP_HW * CS + 30, HY + PP_HH * CS, paper, 2);
        });
      }
    }
  });

  element('hero_solid', () => {
    // close-up 1: voxels (pixels) beside "完美像素"
    if (t < 3.1) {
      solid3d('voxels', 150, 362, 46, 18 + t * 20, -30 + t * 60, 8, 1, { t, start: -0.05, end: 3.05, from: [-70, 0] });
    }
    // close-up 2: die (pick one value) beside "不插值"
    if (t >= 12.88 && t < 15.02) {
      solid3d('die', 160, 362, 44, 14 + (t - 12.9) * 16, -26 + (t - 12.9) * 44, 4, 1, { t, start: 12.9, end: 15.0, from: [-70, 0] });
    }
  });

  element('caption', () => {
    // close-up 1 (0 - 3.0)
    if (t < 3.0) {
      const a1 = ep(t, 0.10, 0.34) * (1 - S(t, 2.40, 2.64));
      if (a1 > 0.005) {
        const dy = mix(20, 0, limitedSpring(t - 0.10)), dx = mix(0, -20, S(t, 2.40, 2.64));
        alpha(a1, () => text('什么是', 236 + dx, 330 + dy, 46, paper, 700, 'left'));
      }
      const outH = S(t, 2.55, 2.85);
      const a2 = ep(t, 0.22, 0.48) * (1 - outH);
      if (a2 > 0.005) {
        const sp = clamp(limitedSpring(t - 0.22), 0, 1.08);
        const sc = mix(0.82, 1.0, sp) * mix(1, 1.04, t / 2.9);
        alpha(a2, () => {
          withPose({ x: 236 + mix(0, -28, outH), y: 452 + mix(24, 0, sp), scale: sc }, () => {
            text('完美像素', 0, 0, 112, aqua, 700, 'left');
          });
        });
      }
    }

    // chapter 1 shot 2 (4.7 - 7.2)
    if (t >= 4.6 && t < 7.25) {
      const ex = S(t, 6.95, 7.2);
      const a1 = ep(t, 4.75, 4.98) * (1 - ex);
      if (a1 > 0.005) {
        const sp = clamp(limitedSpring(t - 4.75), 0, 1.08);
        alpha(a1, () => text('边缘锐利', 520 + mix(18, 0, sp) - ex * 24, 300, 54, aqua, 700, 'left'));
      }
      const a2 = ep(t, 4.95, 5.18) * (1 - ex);
      if (a2 > 0.005) {
        const sp = clamp(limitedSpring(t - 4.95), 0, 1.08);
        alpha(a2, () => text('颜色不混', 520 + mix(18, 0, sp) - ex * 24, 390, 54, paper, 700, 'left'));
      }
    }

    // chapter 2 labels (9.0 - 12.8)
    if (t >= 8.95 && t < 12.82) {
      const ex = S(t, 12.45, 12.78);
      const a1 = ep(t, 9.0, 9.24) * (1 - ex);
      if (a1 > 0.005) alpha(a1, () => text('最近邻', 270 - ex * 90, 548 + mix(14, 0, limitedSpring(t - 9.0)), 40, aqua, 700, 'center'));
      const a2 = ep(t, 9.15, 9.39) * (1 - ex);
      if (a2 > 0.005) alpha(a2, () => text('双线性', 690 + ex * 90, 548 + mix(14, 0, limitedSpring(t - 9.15)), 40, paper, 700, 'center'));
    }

    // close-up 2 (12.9 - 15.0)
    if (t >= 12.9 && t < 15.0) {
      const a1 = ep(t, 12.98, 13.22) * (1 - S(t, 14.5, 14.74));
      if (a1 > 0.005) {
        const dy = mix(20, 0, limitedSpring(t - 12.98)), dx = mix(0, -20, S(t, 14.5, 14.74));
        alpha(a1, () => text('不新增颜色', 250 + dx, 330 + dy, 46, paper, 700, 'left'));
      }
      const outH = S(t, 14.62, 14.92);
      const a2 = ep(t, 13.1, 13.36) * (1 - outH);
      if (a2 > 0.005) {
        const sp = clamp(limitedSpring(t - 13.1), 0, 1.08);
        const sc = mix(0.82, 1.0, sp) * mix(1, 1.04, (t - 13.1) / 1.8);
        alpha(a2, () => {
          withPose({ x: 250 + mix(0, -28, outH), y: 452 + mix(24, 0, sp), scale: sc }, () => {
            text('不插值', 0, 0, 112, aqua, 700, 'left');
          });
        });
      }
    }

    // chapter 3 labels
    if (t >= 15.0 && t < 18.42) {
      const ex = S(t, 18.08, 18.4);
      const lab = ['x2', 'x3', 'x4'], ys = [270, 356, 442];
      for (let i = 0; i < 3; i++) {
        const di = t - (15.1 + i * 0.35);
        const a = ep(di, 0, 0.2) * (1 - ex);
        if (a > 0.005) alpha(a, () => text(lab[i], 250 - ex * 40 + mix(-16, 0, limitedSpring(di)), ys[i] + 46, 54, i === 1 ? aqua : paper, 700, 'center'));
      }
    }
    if (t >= 18.4 && t < 22.32) {
      const ex = S(t, 21.98, 22.28);
      const a = ep(t, 18.5, 18.74) * (1 - ex);
      if (a > 0.005) alpha(a, () => text('x2.5', 220 - ex * 50 + mix(-16, 0, limitedSpring(t - 18.5)), 372, 54, aqua, 700, 'center'));
      const digs = ['2', '3', '2', '3'], cxs = [356, 443, 534, 625];
      for (let s = 0; s < 4; s++) {
        const da = ep(t, 19.2 + s * 0.08, 19.42 + s * 0.08) * (1 - ex);
        if (da > 0.005) alpha(da, () => text(digs[s], cxs[s] - ex * 50, 505, 40, paper, 700, 'center'));
      }
    }

    // chapter 4 labels
    if (t >= 24.0 && t < 25.45) {
      const a1 = ep(t, 24.0, 24.24) * (1 - S(t, 24.75, 24.88));
      if (a1 > 0.005) alpha(a1, () => text('半个像素', 480, 222 + mix(14, 0, limitedSpring(t - 24.0)), 48, paper, 700, 'center'));
      const a2 = ep(t, 24.95, 25.19) * (1 - S(t, 25.3, 25.52));
      if (a2 > 0.005) alpha(a2, () => text('取整落格', 480, 222 + mix(14, 0, limitedSpring(t - 24.95)), 48, aqua, 700, 'center'));
    }
    if (t >= 26.1 && t < 28.52) {
      const ex = S(t, 28.2, 28.5);
      const a1 = ep(t, 26.2, 26.44) * (1 - ex);
      if (a1 > 0.005) alpha(a1, () => text('小数坐标', 270 - ex * 60, 536 + mix(14, 0, limitedSpring(t - 26.2)), 40, paper, 700, 'center'));
      const a2 = ep(t, 26.45, 26.69) * (1 - ex);
      if (a2 > 0.005) alpha(a2, () => text('整数坐标', 708 + ex * 60, 536 + mix(14, 0, limitedSpring(t - 26.45)), 40, aqua, 700, 'center'));
    }

    // chapter 5 keywords + lockup
    if (t >= 28.65 && t < 30.9) {
      const kw = ['整数倍放大', '最近邻取样', '落在整数格'], ys = [300, 390, 480], t0 = [28.75, 29.1, 29.45];
      for (let i = 0; i < 3; i++) {
        const ex = S(t, 30.55 + i * 0.1, 30.8 + i * 0.1);
        const di = t - (t0[i] + 0.08);
        const a = ep(di, 0, 0.22) * (1 - ex);
        if (a > 0.005) alpha(a, () => text(kw[i], 140 + mix(24, 0, limitedSpring(di)) - ex * 30, ys[i], 54, i === 0 ? aqua : paper, 700, 'left'));
      }
    }
    if (t >= 32.1) {
      const a = ep(t, 32.1, 32.5);
      if (a > 0.005) alpha(a, () => text('放大不糊 · 才是完美像素', 480, 656, 30, paper, 700, 'center'));
    }
  });
}
