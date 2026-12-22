// Neutral starter skeleton for Theo-Motion.
//
// This template is deliberately NOT a copy of the reference work. It carries only the
// transferable visual grammar every work shares; it does NOT carry the reference's topic,
// chapter list, timings, components, 3D-icon shots or pipeline reveal.
//
// Shared grammar (keep):
//   - the canvas is the stage: draw directly on the ASCII background; never wrap a beat in an
//     opaque full-bleed rect/clip container. An opaque plate (e.g. 58,152 844x476 r22) is only
//     for a beat that genuinely presents a full-frame image.
//   - layout: safe margin 48, runtime header/footer, closing lockup on baseline y=656 at 30px.
//   - type: one oversized hero word (100px+), a mid line (46-56px), labels >= 24px; the 19px
//     floor is for stage chips / EN labels only. No micro annotations, no filler captions.
//   - motion: stepped type + limitedSpring spatial motion, staggered entrances and exits.
//   - restraint: at most one closing summary line.
//
// Topic content (replace):
//   Three beats below are ONE topic-agnostic example arc:
//     Beat 1  0.00-3.20  THE RESULT     result first: generic orbit subject + 46/116px type
//     Beat 2  3.20-7.20  HOW IT WORKS   three-node mechanism: staggered nodes, grown connectors,
//                                       flowing light dot, 54px section line + 24px labels
//     Beat 3  7.20-9.60  TAKEAWAY       closing mark + one 30px lockup on y=656
//   Chapter count, duration, background preset and components are the topic's own choice:
//   edit job.json freely (2 chapters or 7 are both fine). Reuse a registered component only
//   when the topic really has that role, never because the reference work used it.
//
// Passes gate.cjs plan|code, build.py and render.py --check-only as shipped.
function drawContent(t) {
  element('subject', () => {
    // Beat 1: generic orbit subject (replace with the topic's own subject)
    if (t < 3.20) {
      const outA = S(t, 2.92, 3.16);
      const a1 = ep(t, 0.05, 0.30) * (1 - outA);
      if (a1 > 0.005) {
        const cx = 716 + mix(0, 26, outA), cy = 372;
        const sp = clamp(limitedSpring(t - 0.05), 0, 1.08);
        const R = 104;
        alpha(a1, () => {
          alpha(0.85, () => circ(cx, cy, R * mix(0.72, 1, sp), aqua, true, 1.8));
          alpha(0.42, () => circ(cx, cy, R * 0.62 * mix(0.72, 1, sp), paper, true, 1.2));
          alpha(0.22, () => circ(cx, cy, 40, aqua));
          alpha(0.95, () => circ(cx, cy, 15 * mix(0.6, 1, sp), paper));
          for (let k = 0; k < 3; k++) {
            const ang = t * 0.9 + k * (Math.PI * 2 / 3);
            const ox = cx + Math.cos(ang) * R, oy = cy + Math.sin(ang) * R * 0.62;
            alpha(0.42, () => line(cx, cy, ox, oy, paper, 1.2));
            alpha(k === 0 ? 0.95 : 0.72, () => circ(ox, oy, k === 0 ? 7 : 4.6, k === 0 ? aqua : paper));
          }
        });
      }
    }

    // Beat 2: nodes spring in, connectors grow, a light dot keeps flowing
    if (t >= 3.20 && t < 7.20) {
      const outB = S(t, 6.92, 7.16);
      const xs = [190, 480, 770], ny = 430;
      const t0 = [3.42, 4.06, 4.70];
      for (let i = 0; i < 3; i++) {
        const di = t - t0[i];
        const a = ep(di, 0, 0.26) * (1 - outB);
        if (a <= 0.005) continue;
        const sp = clamp(limitedSpring(di), 0, 1.06);
        alpha(a, () => {
          const yy = ny + mix(14, 0, sp);
          const r = 36 * mix(0.72, 1, sp);
          alpha(0.20, () => circ(xs[i], yy, r, aqua));
          alpha(0.95, () => circ(xs[i], yy, r, i === 2 ? aqua : paper, true, 2.4));
          alpha(0.85, () => circ(xs[i], yy, 7, i === 2 ? aqua : paper));
        });
        if (i < 2) {
          const c0 = t0[i] + 0.34;
          const u = S(t, c0, c0 + 0.34) * (1 - outB);
          if (u > 0.002) {
            const x0 = xs[i] + 44, x1 = xs[i + 1] - 44;
            const xe = mix(x0, x1, u);
            alpha(0.55, () => line(x0, ny, xe, ny, paper, 1.6));
            if (u > 0.98) {
              const flow = (t * 0.55 + i * 0.5) % 1;
              alpha(0.90, () => circ(mix(x0, x1, flow), ny, 3.6, aqua));
            }
          }
        }
      }
    }

    // Beat 3: closing mark
    if (t >= 7.20) {
      const a = ep(t, 7.24, 7.56);
      if (a > 0.005) {
        const cx = 480, cy = 316;
        const sp = clamp(limitedSpring(t - 7.24), 0, 1.08);
        alpha(a, () => {
          alpha(0.80, () => circ(cx, cy, 46 * mix(0.72, 1, sp), aqua, true, 1.8));
          alpha(0.30, () => circ(cx, cy, 70 * mix(0.72, 1, sp), paper, true, 1.0));
          alpha(0.95, () => circ(cx, cy, 8 * mix(0.5, 1, sp), paper));
          const ang = t * 0.8;
          alpha(0.85, () => circ(cx + Math.cos(ang) * 46, cy + Math.sin(ang) * 46, 4.2, paper));
          alpha(0.55, () => circ(cx + Math.cos(ang + Math.PI) * 46, cy + Math.sin(ang + Math.PI) * 46, 3.2, aqua));
        });
      }
    }
  });

  element('hero_solid', () => {
    // Text close-up subject: a lit 3D solid beside the hero word (swap kind: 'crystal' | 'cube' | 'slab' to suit the topic)
    if (t < 3.20) {
      solid3d('crystal', 700, 330, 120, 18 + t * 20, -30 + t * 60, 8, 1, { t, start: 0.20, end: 3.16, from: [60, 0] });
    }
  });

  element('caption', () => {
    // Beat 1 copy: one 46px line + the 116px hero word
    if (t < 3.20) {
      const outC = S(t, 2.92, 3.16);
      const aLine = ep(t, 0.14, 0.36) * (1 - outC);
      if (aLine > 0.005) {
        const dx = mix(0, -18, outC), dy = mix(18, 0, limitedSpring(t - 0.14));
        alpha(aLine, () => text('一个概念，一句话讲清', 72 + dx, 404 + dy, 46, paper, 700, 'left'));
      }
      const aHero = ep(t, 0.24, 0.48) * (1 - outC);
      if (aHero > 0.005) {
        const sp = clamp(limitedSpring(t - 0.24), 0, 1.08);
        const dx = mix(0, -22, outC), dy = mix(26, 0, sp);
        alpha(aHero, () => text(JOB.chapters[0].zh, 72 + dx, 512 + dy, 116, aqua, 700, 'left'));
      }
    }

    // Beat 2 copy: 54px section line + 24px node labels
    if (t >= 3.20 && t < 7.20) {
      const outD = S(t, 6.92, 7.16);
      const aHead = ep(t, 3.30, 3.56) * (1 - outD);
      if (aHead > 0.005) {
        const sp = clamp(limitedSpring(t - 3.30), 0, 1.08);
        alpha(aHead, () => text(JOB.chapters[1].zh, 72 + mix(-16, 0, sp), 258, 54, paper, 700, 'left'));
      }
      const labels = [['输入', 190], ['处理', 480], ['结果', 770]];
      const labT = [3.62, 4.26, 4.90];
      for (let i = 0; i < 3; i++) {
        const di = t - labT[i];
        const a = ep(di, 0, 0.26) * (1 - outD);
        if (a > 0.005) {
          const sp = clamp(limitedSpring(di), 0, 1.08);
          alpha(a, () => text(labels[i][0], labels[i][1], 520 + mix(18, 0, sp), 24, paper, 700, 'center'));
        }
      }
    }

    // Beat 3 copy: only the closing lockup on baseline y=656 at 30px
    if (t >= 7.20) {
      const a = ep(t, 7.52, 7.90);
      if (a > 0.005) alpha(a, () => text('一句话总结 · 写在这里', 480, 656, 30, paper, 700, 'center'));
    }
  });
}
