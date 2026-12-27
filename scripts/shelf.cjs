#!/usr/bin/env node
// Asset shelf: the single generator + hot server for the repository site.
// It collects every registered preset, component role, semantic icon, primitive
// and brand asset from disk (no hand-written catalog), renders preview/index.html
// and preview/preset-picker.html, and serves both routes with live reload.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const picker = require("./preset-picker.cjs");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const json = rel => JSON.parse(read(rel));
const esc = value => String(value).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[ch]));

const RUNTIME_FILES = [
  "runtime/draw.js",
  "runtime/icons.js",
  "runtime/ocean.js",
  "runtime/armillary.js",
  "runtime/reel.js",
  "runtime/headphone.js",
  "runtime/ascii-art.js",
  "runtime/brand-backgrounds.js",
  "runtime/components.js",
  "runtime/typography.js",
  "runtime/grammar.js"
];

// Motion curve presentation: names are copy, all values come from runtime/tokens.json.
// Motion curve presentation: names are copy, all values come from runtime/tokens.json.
// Spring is the only curve; exits reuse its reverse.

const EASINGS = [
  { key: "spring", zh: "弹簧", en: "SPRING", rhythm: null, desc: "局部反馈，约 0.3s 收住无回弹；反向即退场。" }
];

const TIER_COPY = {
  canvas: { zh: "画布", budget: "≥60%", jobZh: "页面底色与满幅背景，可以占据整屏。" },
  plate: { zh: "面板", budget: "≤25%", jobZh: "面板、容器、媒体框与结构层。" },
  accent: { zh: "点缀", budget: "≤10% · 单块≤4%", jobZh: "高光：选中态、关键数字、徽章、细线与悬停。" },
  text: { zh: "文字", budget: "仅文字/描边", jobZh: "文字、细线与安静标记；深底用浅色，浅底用墨色。" }
};

const WEIGHT_ZH = { required: "核心", primary: "首选", supporting: "配合", rare: "少见" };

const TYPE_ORDER = ["text-hero", "text-title", "text-dialog", "text-card", "text-wordmark", "text-emphasis", "text-body", "text-control", "text-meta"];
const TYPE_ZH = { "text-hero": "主标题", "text-title": "章节标题", "text-dialog": "对话框", "text-card": "卡片", "text-wordmark": "字标", "text-emphasis": "强调", "text-body": "正文", "text-control": "控件", "text-meta": "标签" };
const RHYTHM_ZH = { feedback: "即时", quick: "轻触", presence: "出场", content: "内容", dialog: "对话", scene: "场景", archive: "归档", optics: "光学", rest: "静止" };

// The spring evaluator lives only in runtime/draw.js; the shelf and the preview both call it.
const { springResponse } = vm.runInNewContext(read("runtime/draw.js") + "\n({ springResponse })", {});

function springSettleMs(spring) {
  for (let ms = 10; ms <= 2000; ms += 10) {
    if (Math.abs(1 - springResponse(ms / 1000, spring.stiffness, spring.damping, spring.mass)) < 0.01) return ms;
  }
  return 2000;
}

const gateCache = new Map();

function asciiGate(revision) {
  if (gateCache.has(revision)) return gateCache.get(revision);
  const report = require("./ascii-density-gate.cjs").auditRuntime();
  const frames = report.frames || [];
  const avg = key => frames.reduce((sum, f) => sum + f.metrics[key], 0) / Math.max(1, frames.length);
  const value = {
    status: report.status,
    issues: report.issues.length,
    coverage: Number(avg("coverage").toFixed(4)),
    focalCoverage: Number(avg("focalCoverage").toFixed(4)),
    uniqueGlyphs: Math.max.apply(null, frames.map(f => f.metrics.uniqueGlyphs))
  };
  gateCache.set(revision, value);
  return value;
}

function listExamples() {
  return fs.readdirSync(path.join(root, "examples"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
}

function usageCorpus(roleSources) {
  const runtimeFiles = fs.readdirSync(path.join(root, "runtime")).filter(f => f.endsWith(".js")).map(f => "runtime/" + f);
  const files = {
    preview: ["preview/template.html"],
    examples: listExamples().map(name => "examples/" + name + "/content.js"),
    templates: ["templates/content.js"],
    runtime: runtimeFiles.filter(f => !roleSources.includes(f))
  };
  const out = {};
  for (const [label, list] of Object.entries(files)) {
    out[label] = list.filter(rel => fs.existsSync(path.join(root, rel))).map(rel => read(rel)).join("\n");
  }
  return out;
}

function called(source, api) {
  return new RegExp("\\b" + String(api).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\(").test(source);
}

function buildModel() {
  const revision = picker.currentRevision();
  const catalog = picker.loadCatalog();
  const registry = json("component-registry.json");
  const pkg = json("package.json");
  const tokens = json("runtime/tokens.json");
  const semanticsSource = (tokens.brand && tokens.brand.colorSemantics) || {};
  const gate = asciiGate(revision);

  const presets = catalog.backgrounds.map(p => Object.assign({}, p, p.family === "ascii" ? { gate } : {}));

  const previewSource = read("preview/template.html");
  const iconSources = {
    examples: listExamples().map(name => ["examples/" + name + "/content.js", "examples/" + name + "/job.json", "examples/" + name + "/component-plan.json"]).filter(files => files.every(rel => fs.existsSync(path.join(root, rel)))).map(files => files.map(rel => read(rel)).join("\n")).join("\n"),
    templates: ["templates/content.js", "templates/job.json", "templates/component-plan.json"].filter(rel => fs.existsSync(path.join(root, rel))).map(rel => read(rel)).join("\n")
  };

  const icons = (registry.semantic_icons || []).map(item => {
    const usedIn = ["preview"];
    for (const [label, text] of Object.entries(iconSources)) {
      if (new RegExp("(semantic\\(\\s*[\"']" + item.name + "[\"']|\"icon\"\\s*:\\s*\"?" + item.name + "\"?|\"icon\"\\s*:\\s*" + item.id + "\\b)").test(text)) usedIn.push(label);
    }
    return {
      id: item.id,
      name: item.name,
      zh: item.zh,
      en: item.en,
      intro: item.intro,
      whenToUse: item.whenToUse,
      weight: item.weight,
      usedIn,
      usedInWork: usedIn.includes("examples") || usedIn.includes("templates")
    };
  });

  const allComponents = Object.entries(registry.components).map(([role, apis]) => {
    const meta = (registry.library || {})[role];
    const corpus = usageCorpus(meta.source || []);
    const usedIn = [];
    for (const [label, text] of Object.entries(corpus)) {
      if (apis.some(api => called(text, api))) usedIn.push(label);
    }
    return {
      role,
      shelf: meta.shelf || "component",
      title: meta.title,
      zh: meta.zh,
      intro: meta.intro,
      where: meta.where,
      weight: meta.weight,
      whenToUse: meta.whenToUse,
      avoid: meta.avoid,
      source: meta.source,
      apis,
      automatic: (registry.automatic || []).includes(role),
      usedIn,
      orphan: usedIn.length === 0
    };
  });
  // `shelf` in the registry decides where an asset is shown: "component" (default),
  // "object" (物体运动 section) or "covered" (already shown in its own section above,
  // so it is not repeated in the component grid).
  const components = allComponents.filter(c => c.shelf === "component");
  const objects = allComponents.filter(c => c.shelf === "object");
  const covered = allComponents.filter(c => c.shelf === "covered");

  const C = tokens.colors;
  const extraColors = [
    { group: "别名", items: [["paper", C.paper], ["blue", C.blue], ["aqua", C.aqua], ["dim", C.dim], ["white", C.white]] },
    { group: "波场", items: [...C.waves.map((v, i) => ["waves[" + i + "]", v]), ...C.waveLines.map((v, i) => ["waveLines[" + i + "]", v])] },
    { group: "舞台", items: [["stage", C.stage], ["footerLine", C.footerLine]] }
  ].map(group => ({ group: group.group, items: group.items.map(([name, value]) => ({ name, value })) }));

  const typography = tokens.brand.typography || {};
  const typeScale = TYPE_ORDER.filter(key => typography.sizes && typography.sizes[key] !== undefined).map(key => ({
    key, short: key.replace(/^text-/, ""), zh: TYPE_ZH[key] || key, value: typography.sizes[key]
  }));
  const typeMeta = {
    leading: typography.leading || {},
    fontCount: Object.keys(typography.fontAssets || {}).length + Object.keys(json("brand/fallback-fonts.json").assets || {}).length
  };

  const iconMeta = {
    style: (tokens.brand.icons || {}).style,
    construction: (tokens.brand.icons || {}).construction,
    microMotion: (tokens.brand.icons || {}).microMotion,
    usedInWork: icons.filter(icon => icon.usedInWork).length
  };

  const visible = components.concat(objects);
  const orphans = visible.filter(c => c.orphan).map(c => c.role);
  const semantics = Object.entries(semanticsSource.tiers || {}).map(([tier, spec]) => ({
    tier,
    zh: (TIER_COPY[tier] || {}).zh || tier,
    budgetZh: (TIER_COPY[tier] || {}).budget || "",
    job: (TIER_COPY[tier] || {}).jobZh || spec.job || "",
    budget: (semanticsSource.coverage || {})[tier] || "",
    roles: spec.roles || []
  }));
  const animationRegistry = json("animation-registry.json");
  const animations = (animationRegistry.animations || []).map(item => {
    const spec = item.spec || {};
    if (!item.key || !item.zh || !item.intro) throw new Error("Animation preset incomplete: " + item.key);
    if (spec.fps !== tokens.motion.typeFPS) throw new Error("Animation preset fps must match tokens.motion.typeFPS: " + item.key);
    return {
      key: item.key, zh: item.zh, en: item.en, desc: item.intro, where: item.where, weight: item.weight,
      whenToUse: item.whenToUse, avoid: item.avoid, source: item.source || [],
      fps: spec.fps, frames: spec.frames, textFrames: spec.textFrames, exitFrames: spec.exitFrames,
      variants: spec.variants || [],
      meta: spec.fps + "fps · " + spec.frames + " 格"
    };
  });
  const brandMotion = (tokens.brand && tokens.brand.motion) || {};
  const rhythm = Object.entries(brandMotion.rhythm || {}).map(([key, seconds]) => ({
    key, zh: RHYTHM_ZH[key] || key, ms: Math.round(seconds * 1000)
  }));
  const timing = {
    typeFPS: tokens.motion.typeFPS,
    waveLead: tokens.motion.waveLead,
    waveDuration: tokens.motion.waveDuration,
    gsapEase: tokens.motion.gsapEase,
    cssDurations: Object.entries(brandMotion.cssDurations || {}).map(([key, value]) => ({ key, value }))
  };
  const easings = EASINGS.map(item => {
    if (item.key === "spring") {
      const spring = brandMotion.spring || {};
      return {
        key: item.key, zh: item.zh, en: item.en, kind: "spring", desc: item.desc,
        args: [spring.stiffness, spring.damping, spring.mass],
        durationMs: springSettleMs(spring),
        spec: spring.stiffness + " / " + spring.damping + " / " + spring.mass
      };
    }
    const ease = brandMotion[item.key];
    if (!Array.isArray(ease) || ease.length !== 4) throw new Error("Motion easing missing in tokens: " + item.key);
    const durationMs = Math.round(((brandMotion.rhythm || {})[item.rhythm] || 0) * 1000);
    return { key: item.key, zh: item.zh, en: item.en, kind: "cubic", desc: item.desc, args: ease.slice(), durationMs, spec: "cubic-bezier(" + ease.join(", ") + ")" };
  });

  return {
    version: pkg.version,
    revision,
    default: catalog.default,
    presets,
    icons,
    components,
    objects,
    covered: covered.map(c => c.role),
    primitives: registry.primitive || [],
    weights: registry.weight_legend || {},
    semantics,
    extraColors,
    typeScale,
    typeMeta,
    iconMeta,
    easings,
    rhythm,
    timing,
    animations,
    gate,
    stats: {
      presets: presets.length,
      components: components.length,
      objects: objects.length,
      icons: icons.length,
      primitives: (registry.primitive || []).length,
      easings: easings.length,
      animations: animations.length,
      motion: easings.length + animations.length,
      orphans: orphans.length,
      orphanRoles: orphans
    }
  };
}

function sceneButtons(model) {
  return model.presets.map(p =>
    `<button class="scene-btn" data-scene="${esc(p.id)}" data-preset="${esc(p.id)}" aria-pressed="${String(p.id === model.default)}" data-s="${searchText([p.zh, p.name, p.short, p.tagline, p.bestFor, p.avoid])}" title="${esc(p.name)}"><canvas width="960" height="720"></canvas><strong>${esc(p.zh)}</strong><small>${esc(p.short)}</small></button>`
  ).join("\n");
}

function searchText(parts) {
  return esc(parts.filter(Boolean).join(" ").toLowerCase());
}

function iconTiles(model) {
  return model.icons.map(item => {
    const weight = WEIGHT_ZH[item.weight] || (model.weights || {})[item.weight] || String(item.weight).toUpperCase();
    return `<div class="icon-tile" data-icon-tile="${esc(item.name)}" title="${esc(item.whenToUse)}" data-s="${searchText([item.name, item.zh, item.en, item.intro, item.whenToUse, item.weight, weight])}"><canvas width="120" height="120" data-icon="${esc(item.name)}" aria-hidden="true"></canvas><strong>${esc(item.zh)}</strong><em>${esc(item.intro)} · ${esc(weight)}</em></div>`;
  }).join("\n");
}

function componentCards(list) {
  return list.map(c => {
    const weight = WEIGHT_ZH[c.weight] || c.weight;
    const s = searchText([c.zh, c.title, c.intro, c.where, c.whenToUse, c.avoid, weight, c.orphan ? "未接入" : ""]);
    return `<article class="comp-card" data-role="${esc(c.role)}" data-orphan="${c.orphan}" data-s="${s}" title="何时 · ${esc(c.whenToUse)} ｜ 避免 · ${esc(c.avoid)}">` +
      `<div class="comp-stage"><canvas width="960" height="720" data-demo="${esc(c.role)}" role="img" aria-label="${esc(c.zh)}组件演示"></canvas></div>` +
      `<div class="comp-body">` +
      `<div class="comp-title"><h3>${esc(c.zh)}</h3><span class="comp-weight${c.weight === "required" ? " is-required" : ""}">${esc(weight)}</span></div>` +
      `<p class="comp-intro">${esc(c.intro)}</p>` +
      (c.orphan ? `<p class="comp-orphan">未接入作品 · 可直接使用</p>` : "") +
      `</div>` +
      `</article>`;
  }).join("\n");
}

function motionCards(model) {
  return model.easings.map(e => {
    const kindAttr = e.kind === "spring" ? `data-spring="${esc(e.args.join(","))}"` : `data-ease="${esc(e.args.join(","))}"`;
    const dur = e.kind === "spring" ? "≈ " + e.durationMs + "ms" : e.durationMs + "ms";
    return `<article class="ease-card" data-ease-kind="${e.kind}" ${kindAttr} data-s="${searchText([e.zh, e.en, e.desc, e.spec, dur, "动效 曲线 反向 退场"])}" title="${esc(e.spec)}">` +
      `<div class="ease-top"><h3>${esc(e.zh)}</h3><div class="ease-meta"><em>${esc(dur)}</em><button class="ease-dir" type="button" aria-pressed="false" title="切换正向 / 反向">反向</button></div></div>` +
      `<div class="ease-body">` +
      `<svg class="ease-graph" viewBox="0 0 240 160" role="img" aria-label="${esc(e.zh)}缓动曲线"></svg>` +
      `<div class="ease-demo"><div class="ease-track"><i class="ease-knob"></i></div></div>` +
      `</div>` +
      `<p class="ease-desc">${esc(e.desc)}</p>` +
      `</article>`;
  }).join("\n");
}

function animCards(model) {
  return model.animations.map(a => {
    const weight = WEIGHT_ZH[a.weight] || a.weight;
    const s = searchText([a.zh, a.en, a.desc, a.where, a.whenToUse, a.avoid, a.meta, weight, "动效 动画 预设 定格 反向 退场"]);
    return `<article class="anim-card" data-anim="${esc(a.key)}" data-anim-fps="${a.fps}" data-anim-frames="${a.frames}" data-anim-text-frames="${a.textFrames}" data-anim-exit-frames="${a.exitFrames}" data-anim-variants="${esc(a.variants.join(","))}" data-s="${s}" title="何时 · ${esc(a.whenToUse)} ｜ 避免 · ${esc(a.avoid)}">` +
      `<div class="anim-top"><h3>${esc(a.zh)}</h3><div class="anim-meta"><em>${esc(a.meta)}</em><button class="anim-dir" type="button" aria-pressed="false" title="切换正向 / 反向">反向</button></div></div>` +
      `<div class="anim-stage"><canvas width="960" height="720" data-anim-canvas="${esc(a.key)}" role="img" aria-label="${esc(a.zh)}动画预设演示"></canvas></div>` +
      `<p class="anim-desc">${esc(a.desc)}</p>` +
      `</article>`;
  }).join("\n");
}

function semanticTiers(model) {
  return (model.semantics || []).map((s, i) => {
    const chips = (s.roles || []).map(role => `<i style="background:var(--${esc(role)})" title="${esc(role)}"></i>`).join("");
    return `<div class="sem-tier" data-tier="${esc(s.tier)}" title="${esc(s.job)}">` +
      `<div class="sem-tier-head"><strong><i>${String(i + 1).padStart(2, "0")}</i>${esc(s.zh)}</strong><em>${esc(s.budgetZh || s.budget)}</em></div>` +
      `<div class="sem-chips" aria-hidden="true">${chips}</div></div>`;
  }).join("\n");
}

function extraColorsRow(model) {
  return model.extraColors.map(group =>
    `<div class="extra-group"><span class="extra-label">${esc(group.group)}</span><div class="extra-chips">` +
    group.items.map(item => `<span class="extra-chip" title="${esc(item.name)}"><i style="background:${esc(item.value)}"></i><em>${esc(item.name)}</em></span>`).join("") +
    `</div></div>`
  ).join("\n");
}

function typeScaleRows(model) {
  return model.typeScale.map(item => `<div title="${esc(item.value)}"><span>${esc(item.short.toUpperCase())}</span><em>${esc(item.zh)}</em></div>`).join("\n");
}

function typeMetaLine(model) {
  const m = model.typeMeta || {};
  const leading = Object.values(m.leading || {}).join(" / ");
  return "行高 " + leading + " · " + m.fontCount + " 个字体文件";
}

function iconMetaLine(model) {
  const m = model.iconMeta || {};
  const ms = (String(m.microMotion || "").match(/\d+ms/g) || []).join(" / ");
  return "微动效 " + ms + " · 示例已用 " + m.usedInWork + " / " + model.icons.length;
}

function rhythmRow(model) {
  return model.rhythm.map(item => `<div><strong data-rhythm="${esc(item.key)}">${item.ms}ms</strong><span>${esc(item.zh)}</span></div>`).join("\n");
}

function timingRow(model) {
  const t = model.timing;
  const ms = value => String(value).endsWith("ms") ? value : Math.round(parseFloat(value) * 1000) + "ms";
  return [
    ["文字", t.typeFPS + "fps"],
    ["波场", "提前 " + t.waveLead + "s · 过渡 " + t.waveDuration + "s"],
    ["CSS", t.cssDurations.map(c => ms(c.value)).join(" / ")],
    ["GSAP", t.gsapEase]
  ].map(([key, value]) => `<span><em>${esc(key)}</em><strong>${esc(value)}</strong></span>`).join("");
}

function statsRow(model) {
  const s = model.stats;
  return [
    [s.presets, "背景"],
    [s.easings, "曲线"],
    [s.animations, "动画"],
    [s.objects, "物体运动"],
    [s.components, "组件"],
    [s.icons, "图标"]
  ].map(([value, zh]) => `<div class="stat"><strong>${value}</strong><span>${zh}</span></div>`).join("\n");
}

function buildShelfHtml({ serve = false } = {}) {
  const pkg = json("package.json");
  const tokens = json("runtime/tokens.json");
  const model = buildModel();
  const prelude = "const TOKENS=" + JSON.stringify(tokens).replace(/</g, "\\u003c") + ";\nconst W=960,H=720,D=30,T=[0,4,8,12,16,20,24,28,30];let c=null;\nconst {ink,paper,blue,aqua,dim,white}=TOKENS.colors;\nconst S=(t,a,b)=>ease((t-a)/(b-a));const ep=(t,a,b)=>out((t-a)/(b-a));\n"
    + "const PREVIEW_FONT=(TOKENS.brand&&TOKENS.brand.roles&&TOKENS.brand.roles.type)||('\"'+TOKENS.fonts.display+'\",monospace');\n"
    + "function serifMetrics(value,size,weight=700){c.save();c.font=weight+' '+size+'px '+PREVIEW_FONT;const m=c.measureText(String(value));c.restore();return {width:m.width,actualBoundingBoxAscent:m.actualBoundingBoxAscent||size*.8,actualBoundingBoxDescent:m.actualBoundingBoxDescent||size*.2}}\n"
    + "function serifDraw(value,x,y,size,{weight=700,align='left',italic=false}={}){c.save();c.font=weight+' '+size+'px '+PREVIEW_FONT;c.textBaseline='alphabetic';c.textAlign='left';const m=c.measureText(String(value)),off=align==='center'?-m.width/2:['right','end'].includes(align)?-m.width:0;c.translate(x+off,y);if(italic)c.transform(1,0,-.13,1,0,0);c.fillText(String(value),0,0);c.restore()}\n";
  const runtime = RUNTIME_FILES.map(rel => read(rel)).join("\n");
  if (/<\/script/i.test(runtime)) throw new Error("Runtime contains a script-closing sequence");
  const shell = read("preview/template.html");
  const replacements = {
    "<!-- BRAND_CSS -->": () => picker.brandCss({ serve }),
    "/* TOKENS_AND_RUNTIME */": () => prelude + runtime,
    "__THEME_COLOR__": () => tokens.brand.pigments.ultramarine,
    "__MOTIONKIT_VERSION__": () => pkg.version,
    "/*SHELF_DATA_PLACEHOLDER*/": () => JSON.stringify(model).replace(/</g, "\\u003c"),
    "/*REVISION_PLACEHOLDER*/": () => model.revision,
    "const SERVE=false,REVISION=": () => "const SERVE=" + (serve ? "true" : "false") + ",REVISION=",
    "<!-- SHELF_SCENE_BUTTONS -->": () => sceneButtons(model),
    "<!-- SHELF_ICONS -->": () => iconTiles(model),
    "<!-- SHELF_COMPONENTS -->": () => componentCards(model.components),
    "<!-- SHELF_OBJECTS -->": () => componentCards(model.objects),
    "<!-- SHELF_MOTION -->": () => motionCards(model),
    "<!-- SHELF_ANIMATIONS -->": () => animCards(model),
    "<!-- SHELF_STATS -->": () => statsRow(model),
    "<!-- SHELF_SEMANTICS -->": () => semanticTiers(model),
    "<!-- SHELF_EXTRA_COLORS -->": () => extraColorsRow(model),
    "<!-- SHELF_TYPE_SCALE -->": () => typeScaleRows(model),
    "<!-- SHELF_TYPE_META -->": () => typeMetaLine(model),
    "<!-- SHELF_ICON_META -->": () => iconMetaLine(model),
    "<!-- SHELF_RHYTHM -->": () => rhythmRow(model),
    "<!-- SHELF_TIMING -->": () => timingRow(model)
  };
  let html = shell;
  for (const [marker, value] of Object.entries(replacements)) html = html.split(marker).join(value());
  if (html.includes("SHELF_DATA_PLACEHOLDER") || html.includes("REVISION_PLACEHOLDER") || html.includes("<!-- SHELF_")) throw new Error("Unresolved shelf placeholder");
  return html;
}

function buildAll() {
  const shelfHtml = buildShelfHtml({ serve: false });
  fs.writeFileSync(path.join(root, "preview/index.html"), shelfHtml);
  const pickerHtml = picker.buildHtml({ serve: false });
  fs.writeFileSync(path.join(root, "preview/preset-picker.html"), pickerHtml);
  return { revision: picker.currentRevision() };
}

function serve(port) {
  const selectionPath = path.join(root, "preset-selection.json");
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const send = (code, type, body) => { res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
    try {
      const p = url.pathname;
      if (req.method === "GET" && ["/", "/index.html", "/shelf", "/preview/", "/preview/index.html"].includes(p)) {
        return send(200, "text/html; charset=utf-8", buildShelfHtml({ serve: true }));
      }
      if (req.method === "GET" && ["/picker", "/preset-picker.html", "/preview/preset-picker.html"].includes(p)) {
        return send(200, "text/html; charset=utf-8", picker.buildHtml({ serve: true }));
      }
      if (req.method === "GET" && p.startsWith("/brand/fonts/")) {
        const name = path.basename(p);
        const abs = path.join(root, "brand/fonts", name);
        if (!fs.existsSync(abs)) return send(404, "application/json; charset=utf-8", JSON.stringify({ error: "Not found" }));
        const ext = path.extname(name).toLowerCase();
        const type = ext === ".woff2" ? "font/woff2" : ext === ".otf" ? "font/otf" : ext === ".ttf" ? "font/ttf" : "application/octet-stream";
        res.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=3600", "Content-Length": fs.statSync(abs).size });
        return fs.createReadStream(abs).pipe(res);
      }
      if (req.method === "GET" && p === "/api/revision") {
        return send(200, "application/json; charset=utf-8", JSON.stringify({ revision: picker.currentRevision() }));
      }
      if (req.method === "GET" && p === "/api/selection") {
        const selection = fs.existsSync(selectionPath) ? JSON.parse(fs.readFileSync(selectionPath, "utf8")) : null;
        return send(200, "application/json; charset=utf-8", JSON.stringify({ selection }));
      }
      if (req.method === "POST" && p === "/api/select") {
        let body = "";
        req.on("data", chunk => { body += chunk; if (body.length > 65536) req.destroy(); });
        req.on("end", () => {
          try {
            const input = JSON.parse(body || "{}");
            const catalog = picker.loadCatalog();
            const preset = catalog.backgrounds.find(item => item.id === input.preset);
            if (!preset) return send(400, "application/json; charset=utf-8", JSON.stringify({ ok: false, error: "Unknown preset: " + input.preset }));
            const selection = {
              source: "preset-picker",
              preset: preset.id,
              family: preset.family,
              name: preset.name,
              selectedAt: new Date().toISOString()
            };
            fs.writeFileSync(selectionPath, JSON.stringify(selection, null, 2) + "\n");
            send(200, "application/json; charset=utf-8", JSON.stringify({ ok: true, path: "preset-selection.json", selection }));
          } catch (error) {
            send(400, "application/json; charset=utf-8", JSON.stringify({ ok: false, error: String(error.message || error) }));
          }
        });
        return;
      }
      send(404, "application/json; charset=utf-8", JSON.stringify({ error: "Not found" }));
    } catch (error) {
      send(500, "application/json; charset=utf-8", JSON.stringify({ error: String(error.message || error) }));
    }
  });
  server.listen(port, "127.0.0.1", () => {
    console.log("MotionKit shelf live: http://127.0.0.1:" + port + "/  (repository)");
    console.log("Preset picker route:  http://127.0.0.1:" + port + "/picker");
    console.log("Hot reload: pages poll /api/revision; edits to presets/runtime/templates auto-refresh them.");
    console.log("User choice is written to: " + selectionPath);
  });
  server.on("error", error => { console.error("Shelf server error: " + error.message); process.exitCode = 1; });
  return server;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node scripts/shelf.cjs [--serve] [--port 4780] [--build]\n  --build    write preview/index.html (repository) and preview/preset-picker.html (picker)\n  --serve    live server for both routes with hot reload + selection handoff");
  } else if (args.includes("--serve")) {
    const at = args.indexOf("--port");
    const port = Number(at >= 0 ? args[at + 1] : process.env.PORT || 4780);
    serve(port);
  } else {
    const { revision } = buildAll();
    const model = buildModel();
    console.log("wrote preview/index.html + preview/preset-picker.html (" + model.stats.presets + " presets, " + model.stats.easings + " curves, " + model.stats.objects + " object motion, " + model.stats.components + " components, " + model.stats.icons + " icons, revision " + revision + ")");
  }
}

module.exports = { buildModel, buildShelfHtml, buildAll, serve, RUNTIME_FILES };
