#!/usr/bin/env node
/**
 * PLAYWRIGHT_SMOKE: Automated timeline zero-pageerror smoke check.
 * Launches headless Chromium (via Python Playwright), seeks across chapter/sample timestamps
 * using window.renderAtTime(t), and fails non-zero on any runtime pageerror.
 *
 * Usage:
 *   node scripts/playwright_smoke.cjs <path/to/film.html> [--duration 109.5] [--steps 16]
 */
const path = require("path");
const fs = require("fs");
const cp = require("child_process");

function runSmoke(htmlPath, opts = {}) {
  const abs = path.resolve(htmlPath);
  if (!fs.existsSync(abs)) {
    return { status: "BLOCK", issues: [{ code: "PLAYWRIGHT_SMOKE", msg: "HTML file not found: " + abs }] };
  }
  const duration = Number(opts.duration || 30);
  const steps = Math.max(4, Number(opts.steps || 12));
  const pyCode = `
import json, sys
from playwright.sync_api import sync_playwright

html_path, dur, steps = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('file://' + html_path, wait_until='load')
    page.wait_for_timeout(300)
    page.keyboard.press('Space')
    for i in range(steps + 1):
        t = round(dur * i / steps, 3)
        page.evaluate('(sec) => { if (typeof window.renderAtTime === "function") window.renderAtTime(sec); }', t)
        page.wait_for_timeout(40)
    browser.close()
print(json.dumps({"errors": errors, "checkedTimestamps": steps + 1}))
`;
  for (const py of ["python3", "python"]) {
    const res = cp.spawnSync(py, ["-c", pyCode, abs, String(duration), String(steps)], { encoding: "utf8" });
    if (res.error) continue;
    try {
      const out = JSON.parse(res.stdout.trim());
      if (out.errors && out.errors.length) {
        return {
          status: "BLOCK",
          issues: out.errors.map((e) => ({ code: "PLAYWRIGHT_SMOKE", msg: e })),
          checkedTimestamps: out.checkedTimestamps,
        };
      }
      return { status: "PASS", issues: [], checkedTimestamps: out.checkedTimestamps };
    } catch (err) {
      return {
        status: "BLOCK",
        issues: [{ code: "PLAYWRIGHT_SMOKE", msg: (res.stderr || res.stdout || err.message).slice(0, 300) }],
      };
    }
  }
  return { status: "BLOCK", issues: [{ code: "PLAYWRIGHT_SMOKE", msg: "Python with Playwright not available" }] };
}

module.exports = { runSmoke };

if (require.main === module) {
  const args = process.argv.slice(2);
  const html = args.find((a) => !a.startsWith("--"));
  if (!html) {
    console.error("Usage: node scripts/playwright_smoke.cjs <film.html> [--duration 109.5] [--steps 16]");
    process.exit(2);
  }
  const durIdx = args.indexOf("--duration");
  const stepIdx = args.indexOf("--steps");
  const r = runSmoke(html, {
    duration: durIdx >= 0 ? Number(args[durIdx + 1]) : 30,
    steps: stepIdx >= 0 ? Number(args[stepIdx + 1]) : 12,
  });
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.status === "PASS" ? 0 : 1);
}
