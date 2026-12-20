# Reference Work Standard — HD-2D 像素地面贴图管线

参考作品：`examples/hd2d-texture-pipeline/`（34.82 s，6 章，WebGL / HD-2D）。
机器可校验基线：`examples/hd2d-texture-pipeline/reference-work.json` + `scripts/test_example_reference.cjs`（`npm test` 必过）。

这份文档与示例工程是**同一条规范**：示例给出可运行的全部实现，本文件把其中的视觉语言、节拍、版面、材质、光照、揭幕节奏与验收口径写成可复用的标准。新作品必须沿用这套语法，而不是另起一套风格；目标是在结构、版面、字体、色彩、运动与揭幕语言上与本片高度一致（同题复刻接近逐像素，不同题材时六维一致性 ≥ 90%）。

---

## 1. 地位与更新规则

- 参考作品是当前最高质量产出，也是**规范源**。`docs/style.md`、`docs/governance.md`、`docs/qa.md`、`SKILL.md`、`templates/` 均以它为准。
- 任何视觉/工程口径调整，先改参考作品（`content.js` / `job.json` / `reference-work.json`），再用 `npm run relock && npm run build:preview && npm test` 固化；不允许只改文档或只改模板。
- 旧版 2D 示例已废弃并删除；`examples/hd2d-texture-pipeline/` 直接由本参考作品占据，`templates/` 是它的最小骨架。
- 新作品从 `templates/` 或参考作品起步；**不要**先写一套自己的排版再补规范。

## 2. 章节与节拍（双时间轴）

成片 UI 时间轴（进度条、章节切换、页眉）= `job.json`；`content.js` 底部的 `drawContent(t)` 包装器把 UI 时间映射到作者节拍时间：

```js
function drawContent(t) { drawContentRaw(t < 3.22 ? t * (4.6 / 3.22) : t + 1.38); }
```

- 第 1 章（封面 Hook）以 4.6 s 设计、以 **1.43×** 在 3.22 s 内播完；其后所有节拍保持原时间戳并整体前移 **1.38 s**。
- 新作品沿用同一时间轴：`duration 34.82`，章节起点 `0 / 3.22 / 13.02 / 18.72 / 23.02 / 24.67`。如确需改时长，必须同步 `reference-work.json`、`templates/job.json` 与测试，不能只改 `job.json`。

| 章 | UI 时间 | 作者节拍时间 | 章节（EN / 中文） | 图标 | 画面主体与组件 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | 0.00–3.22 | 0.00–4.60 | `FINAL RESULT` / 成果封面 | `result` | 两行大标题：`像素地面`（46px）+ `无缝`（54px）+ `量产`（116px）；3D 贴图堆叠图标；右侧 2×2 抖动圆角贴图块（188px，圆角 22，2×2 无缝平铺，标签 22px：土地 / 草地 / 石板路 / 沙滩，带实时法线打光 `RELIGHT`）；底栏系列名。核心是“先给结果”。 |
| 02 | 3.22–13.02 | 4.60–14.40 | `MASTER DRAFT` / 抽卡定稿 | `nano-banana` | 全屏动态字 `抽卡`（120px）+ `筛选`（54px）+ 翻滚 3D 骰子 → 纯文字 `promptInput` → 原生 `dotWave` 2×2 抽卡；取景框依次扫过四张候选并打 ✕，落在胜者（草地母版）上放大 356px + 大 ✓，配 20px 淘汰理由。 |
| 03 | 13.02–18.72 | 14.40–20.10 | `PROMPT INPUT` / 输入指令 | `generate` | 胜出母版飞入 `promptInput` 参考图 chip（`母版_土地.png`），逐字打出三地貌指令并发送；后半段全屏动态字 `一母`（54px）+ `裂变`（120px）+ 3D 裂变方块。 |
| 04 | 18.72–23.02 | 20.10–24.40 | `STYLE SPLIT` / 风格裂变 | `split` | 左侧实体母版 + 右侧 3 张 `dotWave` 异步变体（土地 / 草地 / 石板路），火花飞线串联；字幕 `自然耐看`（36px）。 |
| 05 | 23.02–24.67 | 24.40–26.05 | `3D RELIGHT` / 法线打光 | `spatial` | 全屏动态字：3D 法线八面体晶体 + `法线`（54px）+ `打光`（114px，法线浮雕字），点光源光球从左扫到右扫亮。 |
| 06 | 24.67–34.82 | 26.05–36.20 | `PIPELINE REVEAL` / 管线展示 | `result` | 标准舞台视口（见 §3），固定机位材质样张分 6 阶段从左到右揭幕；阶段标签 chip + 6 格进度条 + 细扫描线；最后 2.75 s 轻推近并落在收尾文案 `无缝平铺 · 法线打光`（30px，y=656）。 |

字幕/收尾文字统一 30px，基线 y=656，居中 x=480。

## 3. 版面网格（960×720 逻辑坐标 / 1920×1440 成片）

| 区域 | 坐标与尺寸 | 约束 |
| :--- | :--- | :--- |
| 画布 | 960×720 逻辑，4:3，60 fps，1920×1440 导出 | 安全边距 48px |
| 舞台视口 | `x 58, y 152, w 844, h 476, r 22` | 所有阶段画面、3D 板、收尾都在此框内；进入用 `limitedSpring(t - start)` 做 `dy 34→0`、`scale 0.93→1.0`；底部投影层 `y+12`、`alpha 0.42`、`TOKENS.colors.ink` |
| 页眉 | 标题底板 + EN/CN 章节标题在 y≈100–120；右上语义图标 | 章节标题 ≤ 16 字符、中文 ≤ 5 字（title plate 限制）；页眉由 runtime 自动绘制，`hideHeaderZh: true` 只显示 EN + 图标 |
| 底栏 | 进度线 y=677，系列名基线 y≈705 | runtime 自动绘制，进度按 UI 时间 `t/D` |
| 收尾文案 | 居中 x=480，基线 y=656，30px | 最后 1.5 s 淡入，不遮挡视口 |
| 视频内标签 | 阶段 chip 左下（视口内 `x+24, y+vh-62`，高 44，圆角 11）；进度 pips 右上（`x+vw-26`） | 最小字号 19px，直接画在画布上，不套嵌套卡片 |

## 4. 字体与文字规范

- 字体：Theoryu Editorial 轮廓字（`text / en / small / serifDraw / serifMetrics`），零系统字体回退；`en()` 为斜体大写英文。
- 字号阶梯（全片实际使用，最低 19px）：`120 / 116 / 114 / 56 / 54 / 46 / 36 / 30 / 28 / 26 / 24 / 22 / 20 / 19`。
- 一帧预算：≤ 10 个 text run、≤ 72 字符、单行 ≤ 16 字符（`brand/theoryu.tokens.json → typography.gate`）。参考作品实测：`min_font_px = 19`，`max_chars_per_frame = 65`，`max_text_runs_per_frame = 10`。
- 规范词：章节 EN 用大写斜体短词（`FINAL RESULT / MASTER DRAFT / PROMPT INPUT / STYLE SPLIT / 3D RELIGHT / PIPELINE REVEAL`）；中文标题用动词短语（成果封面 / 抽卡定稿 / 输入指令 / 风格裂变 / 法线打光 / 管线展示）。
- 动效：文字用 12 FPS 离散步进（`steppedEn / steppedCN / PLATE_ENTRANCE`），空间运动（视口、贴图块、3D 物体）用 `limitedSpring` 连续弹簧；退出复用入场曲线反向，按 0.1–0.2 s 错峰异步退场。

## 5. 色彩与材质

- UI 只消费品牌四颜料：`depth`（#2409A8）占满画布；`cobalt`（#245BCF）/ `cobaltStrong` 做视口、卡片；`cyan`（#42E8FF）`aqua` 只做编号、进度、强调线；`frost`（#EAF7FF）`paper` 做正文。禁止在项目代码里写十六进制色值（`gate.cjs` BLOCK）；滑块与透明叠加用 `alpha()`。
- 贴图/照片是**内容资产**，不算 UI 配色：保持原始字节，质量由管线参数决定，不靠换图。
- 背景：全片单一 `ascii-deconstruct`（ASCII 3D / DECK 塔罗牌组，`192×104`，12 s 闭环）；`wave` 位姿沿用参考作品的 6 组数值，让背景随章节换重心而不换预设。

## 6. HD-2D 材质管线标准（第 6 章的“被展示对象”）

参考作品的目的就是展示“**原资产**进入管线后的效果”，因此以下参数是规范的一部分（`content.js` 的 `HD2D_SCENE` 着色器内）：

| 项 | 规范值 |
| :--- | :--- |
| 资产 | `grass / dirt / stone / sand / stone_normal` 为原始资产，字节锁在 `reference-work.json → assets`，禁止再编码或替换 |
| 统一尺度 | 四张 160px 贴图统一 **1.90 m / tile**（约 84 px/m，屏幕上约 2 像素/纹素）；阶段 01 的平铺格线同用 1.90 |
| 纹理过滤 | `magFilter = NearestFilter`、`minFilter = LinearMipmapLinearFilter`、`anisotropy = 8`、`makeCanvasTex` 原生 160px（`imageSmoothingEnabled=false`）；按距离 mip bias（`clamp((dist-8.5)/5.0, 0, 1.8)`） |
| 反射率归一（线性均值） | 草 ×1.12 → ≈.12；土 ×1.55 → ≈.08；石去饱和 0.62 ×1.22 → ≈.17；沙去饱和 0.58 ×0.56 → ≈.31 |
| 打乱平铺（阶段 02） | fbm2 域扭曲 `tileWarp = (fbm2(xz*.55+1.7)-.5, fbm2(xz*.55+8.3)-.5) * 0.42`，草 +、土 −0.75、石/沙不扭曲（保持砖缝连续） |
| 权重混合（阶段 03） | 片元内逐像素解析 splat：`nzA/nzB/nzC (×.85, ×2.3)` + 高频 `nzD (×4.7)`、`nzE (×9.1)`；`nSp = smoothstep(.64,.84, nzD*.4+nzE*.6)` 负责碎石/沙点；优先级 沙 > 石 > 土 > 草；石板区被噪声侵蚀 + 路肩 `cHalo*nSp` 散落碎石；草地 `dFar/dPatch` 散土斑；沙地 `sHalo` 甩粒 |
| 法线 | 草/土/沙由 `makeNormalFromAlbedo`（强度 1.7 / 2.2 / 1.4），石板用原 `stone_normal`；法线强度 1.35 / 1.35 / 1.70 / 1.05；阶段 04 直接输出 `(N.x, N.z, N.y)*.5+.5` 并围绕 (0.5,0.5,0.64) ×1.7 |
| 光照（阶段 05） | 固定机位 `PLATE_CAM = { pos:[0.35,5.8,6.3], look:[0.15,0,0.05], fov:30 }`；太阳 `(-0.8784, 0.4695, 0.0923)`、暖色 `(1.0,0.847,0.635)`、强度 **6.6**、`castShadow=false`；天光 `skyGI × 1.70`；`directSun` 上限 3.6；云影 cookie `mix(white, raw, 0.40)` 夹在 [0.60,1.0]；高光只给石板 `pow(nh,24)*0.10` |
| 色调映射（阶段 06） | 柔和 shoulder：`col = col/(1+0.30*max(col,0))` 后 `pow(1/2.2)`；冷暖分离 `shTint (0.89,0.96,1.07)` / `hiTint (1.11,1.02,0.87)`，`hiW = smoothstep(.22,.82,luma-.04)`；对比 `1.08`、饱和 `1.05`；暗角 `smoothstep(.40,.98)*0.26`；bloom `0.30` 暖色。**不要**用纯 ACES 压暗深绿 |
| 地形 | 缓坡 `sin(x*.95+z*.35+.4)*.17 + sin(z*1.35-x*.55+1.1)*.13 + sin(x*2.05+z*1.75+2.3)*.045`，沿路压平；网格 200×200、28×22 m；无 GLB 道具、无粒子、无营地 |
| 渲染 | three.js **r147** UMD + `GLTFLoader` 通过 `job.vendor` 内联（MIT，`vendor/LICENSE-three.txt`）；`HD2D_SCENE = { init, render(t), reveal(t) }`；`window.ready` 等 `initContent()` 完成后才可用 |

## 7. 管线揭幕（第 6 章）实现标准

- 固定机位一次性把 6 个阶段**烘焙**成 6 张 1280×720 画布（`bakeRevealLayers`），每阶段：设 `uStage`、非成图阶段 `uRaw=1`（直出显示域，不做 bloom/DoF/调色）、成图阶段走完整合成。
- 擦除：`rvEase` 五次平滑 `x³(x(6x-15)+10)`，从左到右推过 6 阶段，擦除宽度 `VW+160`、软边 160px；擦除窗口（章节内作者秒）：`[1.30,2.15,1] [2.45,3.40,2] [3.70,4.65,3] [4.95,5.95,4] [6.30,7.40,5]`。
- 阶段标签（固定文案，**不翻译改写**）：

| # | 中文 | 英文 | 画面 |
| :--- | :--- | :--- | :--- |
| 01 | 重复平铺 | REPEAT TILING | 整片只有草地贴图按 1.90m 方格平铺，格线 `mix(0.30,1.0,smoothstep(.005,.020,ge))` 可见 |
| 02 | 打乱平铺 | STOCHASTIC TILING | 同一贴图经域扭曲，重复感消失、无拼接线 |
| 03 | 草 · 土 · 石 · 沙 | SPLAT BLENDING | 逐像素权重 + 噪声散点长出土路、碎石板、沙地（无光） |
| 04 | 法线 | NORMAL MAP | 蓝紫/品红法线向量图 |
| 05 | 法线打光 | NORMAL LIGHTING | 侧逆暖阳 + 云影，坡面与石板明暗出现（未调色） |
| 06 | 成图 | FINAL GRADE | shoulder + 冷暖分离 + 暗角 + 轻推近定格 |

- 标签 chip：视口内左下 `x0+24, y0+vh-62`，高 44、圆角 11、底色 `rgba(9,12,42,0.66)`；编号 19px `aqua` + 1.5px 分隔线 + 中文 22px `paper` + 英文 19px `rgba(234,247,255,0.72)`；每个阶段展示窗口（作者秒）：`[26.26,27.62] [27.60,28.84] [28.75,30.09] [30.00,31.34] [31.25,32.69] [32.60,∞]`，淡入 0.22 s、淡出 0.20 s。
- 进度 pips：右上 6 格，`w 15 / gap 6 / h 3.2`，已过 `aqua`、当前 `paper`、未到 `rgba(234,247,255,0.30)`，底板 `alpha 0.62`。
- 扫描线：**细线**——1.5px 高亮线 `rgba(255,250,236,0.82)` + 两侧 20px 极淡光晕（三层叠加，总峰值约 0.18），禁止做成宽光柱。
- 收尾：最后一次擦除落定后（作者 33.45 s 起 2.75 s）视口整幅 `scale 1→1.045` 轻推近；收尾文字见 §2。
- 渲染约束：项目代码只能调用 runtime 原语（`rect / alpha / clip / image / text / en / serifMetrics / withPose` 等），不得直接 `c.fillRect / c.fill / c.beginPath / c.fillText`；`gate.cjs` 的 `RAW_CANVAS` 会拦截。

## 8. 用本规范产出新作品（目标是 90%+ 相似）

1. **起步**：复制 `examples/hd2d-texture-pipeline/` 为新的 `examples/<slug>/`（或从 `templates/` 起步再对照参考作品补齐）；保留 `job.json` 的 6 章结构与起点，只替换 `title / series / 章节文案 / wave 位姿`（如果题材不同，wave 可微调但保持 6 组）。
2. **保持版面骨架**：页眉 + 844×476 圆角视口 + 底栏 + 收尾基线 656；大标题在左半屏，主体在右半屏或视口内；最小字号 19px，单帧 ≤ 72 字符、≤ 10 run。
3. **保持节拍功能**：Hook（先给结果）→ 抽卡/筛选（看到多个候选并选出母版）→ 输入指令（参考图飞入输入框、打字、发送）→ 一母裂变（1 左实体 + 3 右变体）→ 全屏 3D 动态字 → 管线揭幕（固定舞台 + 6 阶段擦除 + 收尾）。把主题映射到这些功能位，而不是换一套结构。
4. **复用共享组件**：`dotWave`（抽卡波场 / 变体显影）、`promptInput`（输入框 / 参考 chip / 打字发送）、`swatches / pillessTag / semantic / grid`（按需）；新能力在 `component-plan.json` 声明 `onboarding:"prototype-only"` 并在 `gate plan` 失败前补齐。
5. **背景**：`ascii-deconstruct` 全程；不得混用其他预设。
6. **3D/WebGL 段**：如需实景或材质展示，严格遵守 §6–§7：原资产不改字节、统一尺度/反射率、噪声打散、固定机位烘焙阶段、细线擦除、19px+ 标签；`job.vendor` 内联 three.js r147 + GLTFLoader 并保留 MIT 许可；无 WebGL 时回退到 `WebGL 渲染未就绪` 文案而非崩溃。
7. **验收**：`node scripts/gate.cjs plan|code <PROJECT>` → `python scripts/build.py <PROJECT> --out <out.html>` → `python scripts/render.py <out.html> --out <check.mp4> --check-only`；检查首尾帧、章节边界 ±0.2/±0.6 s、抽卡与揭幕关键帧；`npm test` 全绿（含参考作品基线测试）。对照本文件 §2–§7 逐项自检，任何一项偏离都会显著拉低相似度。

## 9. 否决清单（出现即退回）

- 换掉/重新编码参考贴图，或用程序自造贴图替代原资产
- 贴图平铺周期不统一、反射率不归一、材质边界干净成块、石板成规整 3×3 方砖
- 管线揭幕做成贴地微距实景、加入 GLB 道具/树/篝火/营地、镜头在场景里飞
- 扫描线做成宽光柱；阶段标签 < 19px；揭幕阶段数与标签文案被改写
- 直接改已构建的 HTML（必须改源工程后重新 `build.py`）；源工程不在 `examples/` 内
- 在项目代码里写十六进制颜色、原生 Canvas 文字/填充 API、调用未声明的新角色
- 时间轴只改 `job.json` 不同步 `content.js` 包装器 / `reference-work.json` / 模板
