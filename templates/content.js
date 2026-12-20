// Starter skeleton for a new work on the reference standard.
// Canonical 6-beat arc (34.82 s) — chapter starts come from templates/job.json:
//   01 0.00-3.22   FINAL RESULT    成果封面   hook: bold two-line title + subject showcase
//   02 3.22-13.02  MASTER DRAFT    抽卡定稿   gacha / selection with viewfinder + winner
//   03 13.02-18.72 PROMPT INPUT    输入指令   reference flies into prompt input, prompt types and sends
//   04 18.72-23.02 STYLE SPLIT     风格裂变   one master cleaves into three right-hand variants
//   05 23.02-24.67 3D RELIGHT      法线打光   full-screen kinetic title driven by a 3D object
//   06 24.67-34.82 PIPELINE REVEAL 管线展示   one fixed stage viewport, six stages wiped left-to-right
// Layout contract: stage viewport 58,152 844x476 r22; closing lockup baseline 656; footer rule 677;
// safe margin 48. Use the reference work (examples/hd2d-texture-pipeline/content.js) for the full motion,
// component choreography and reveal implementation instead of re-inventing them.
function drawContent(t) {
  const vx = 58, vy = 152, vw = 844, vh = 476, vr = 22;
  // 01 hook: stage viewport + subject placeholder (replace with the work's own subject)
  element('subject', () => {
    alpha(0.42, () => rect(vx, vy + 12, vw, vh, TOKENS.colors.ink || blue));
    clip(vx, vy, vw, vh, () => {
      rect(vx, vy, vw, vh, TOKENS.colors.cobaltStrong || blue);
      const q = S(t, 0.2, 0.6);
      alpha(q, () => rect(vx + 40, vy + 40, 6, vh - 80, aqua));
      const beat = Math.max(0, Math.min(JOB.chapters.length - 1, T.findIndex((v, i) => i < T.length - 1 && t >= v && t < T[i + 1])));
      text(JOB.chapters[beat].zh, vx + 72, vy + vh - 40, 24, paper, 700, 'left');
    }, vr);
  });
  // Caption / series label on the shared baseline
  element('label', () => {
    const a = S(t, 0.1, 0.5);
    alpha(a, () => text(JOB.series || JOB.title, 48, 128, 19, dim, 500, 'left'));
  });
  // 06 closing lockup: mirror the reference at y=656 with
  // alpha(a, () => text('总结语', 480, 656, 30, paper, 700, 'center'));
}
