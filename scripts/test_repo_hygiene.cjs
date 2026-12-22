// Repo hygiene: what Git must refuse to carry. Runs in npm test and in the pre-commit hook.
const cp = require("child_process"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, "..");
const git = (args, input) => cp.spawnSync("git", args, { cwd: root, encoding: "utf8", input });
const tracked = git(["ls-files", "-z"]).stdout.split("\0").filter(Boolean);
if (!tracked.length) { console.log("PASS repo hygiene (not a git checkout)"); process.exit(0); }

// 1. build output, rendered media and local selection never enter the repo
for (const f of tracked) {
  assert(!(f.startsWith("output/") && f !== "output/.gitkeep"), "build output is tracked: " + f);
  assert(!/\.(mp4|miora)$/i.test(f) && !/\.(sfx\.wav|mux\.mp4|storyboard\.jpg|gate\.json)$/i.test(f), "generated artifact is tracked: " + f);
  assert(!/(^|\/)preset-selection\.json$/.test(f), "local selection file is tracked: " + f);
  assert(!/(^|\/)(__pycache__|node_modules)\//.test(f), "dependency/cache folder is tracked: " + f);
}
// 2. no huge files (sound library files stay small; long ambiences are trimmed)
for (const f of tracked) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) assert(fs.statSync(p).size <= 10 * 1024 * 1024, "file over 10 MB is tracked: " + f);
}
// 3. no personal absolute paths in tracked text
const TEXT = /\.(json|md|js|cjs|mjs|py|html|yml|yaml|txt)$/i;
for (const f of tracked) {
  if (!TEXT.test(f) || /package-lock|^preview\/|^examples\/.*\/vendor\//.test(f)) continue;
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  const t = fs.readFileSync(p, "utf8");
  const m = t.match(/[A-Za-z]:[\\/](Users|视频|Code_project)[\\/]/);
  assert(!m, "personal absolute path in " + f + ": " + (m && m[0]));
}
// 4. the sound library must be committable: nothing under assets/sfx may be git-ignored
const lib = [];
(function walk(d) { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : lib.push(path.relative(root, p).split(path.sep).join("/")); } })(path.join(root, "assets/sfx"));
if (lib.length) {
  const ign = git(["check-ignore", "--stdin", "-z"], lib.join("\0")).stdout.split("\0").filter(Boolean);
  assert(!ign.length, "sound library files would be git-ignored: " + ign.slice(0, 3).join(", "));
}
// 5. binary audio is never line-ending converted
const attrs = fs.readFileSync(path.join(root, ".gitattributes"), "utf8");
for (const ext of ["wav", "mp3", "m4a"]) assert(attrs.includes("*." + ext + " binary"), ".gitattributes must mark *." + ext + " binary");
console.log("PASS repo hygiene (%d tracked files, %d library files)", tracked.length, lib.length);
