<div align="center">

<img src="references/readme/hero.svg" width="100%" alt="Theo-Motion brand poster">

# Theo-Motion

**Agent-native Motion Design System (`v1.37.0`)**

**theoryu. motion — One visual identity. Any concept.**

面向 AI Agent 的通用 MG 教学视频生产系统。

`Design System` · `ASCII 3D Engine` · `HD-2D WebGL Plate` · `Agent Skill` · `HTML → MP4`

[在线预览](https://preview.theoryu.me/preview/) · [本地预览页](preview/index.html) · [参考作品](docs/reference-work.md) · [快速开始](#快速开始) · [背景预设](#背景预设5-套) · [技能规范](SKILL.md) · [组件手册](docs/library.md) · [质量验收](docs/qa.md)

</div>

---

## 核心能力

主题可以变，视觉语言不该每次重造。`Theo-Motion` 把配色、像素字体、独立四边形几何（IQD）、运动曲线、ASCII 3D 场景与导出门禁固化为可执行的共享运行库，让 Agent 专注讲清概念而非重复排版。

| 模块 | 解决的问题 |
| :--- | :--- |
| **Design System** | 4 种品牌颜料（`#42E8FF` / `#245BCF` / `#2409A8` / `#EAF7FF`）、统一 Token 与语义层级 |
| **ASCII 3D Engine** | 5 套 `192×104` 实时光栅字符场预设，画幅比例动态跟随 `TOKENS.canvas` |
| **Typography** | 统一 `brand/fonts/` 与 `brand/fonts.json`，构建期转 `SERIF_ART` 矢量轮廓，零系统字体回退 |
| **IQD Title Plates** | `editorial` / `ribbon` / `split` 三组独立四边形构成，凸性与层间距自动校验 |
| **Motion System** | 唯一 `spring` 物理曲线、12 FPS 离散文字姿态、100% 确定性时间轴 |
| **Reference Work** | `examples/hd2d-texture-pipeline`（34.82s · 6 章 · 6 阶段揭幕）是质量标尺与样例，自身基线字节级锁定（`test_example_reference`）；新作品只继承可迁移视觉语法 |
| **Gate & Render** | `gate.cjs` 规划/代码双门禁 + `render.py` 确定性帧校验与 `MP4` 导出 |

## 参考作品（Reference Work）

[`examples/hd2d-texture-pipeline`](examples/hd2d-texture-pipeline/) 是本系统的权威参考成品：34.82s、6 章、6 阶段管线揭幕的 HD-2D 像素地面贴图管线演示。它是**质量标尺与样例**，不是结构模板：可迁移的是版面网格、字阶、色彩角色、动效语法与直接画在背景上；它的章节数、时间轴、章节名、组件、六阶段揭幕与资产只属于它的题材。

- 标准全文：[docs/reference-work.md](docs/reference-work.md)
- 机器基线：[examples/hd2d-texture-pipeline/reference-work.json](examples/hd2d-texture-pipeline/reference-work.json)
- 资产全部逐字节锁定（10 张原贴图 + 3 个 GLB + three.js r147 UMD / GLTFLoader），`scripts/test_example_reference.cjs` 每次 `npm test` 逐项校验
- 起手模板：[templates/](templates/) 已改为中性起手式（3 章 9.6s、直接画在背景上、字号层级 + 弹簧入退 + 收尾基线），不含参考作品的章节、时间轴、组件或揭幕

## 视觉语言

![四种品牌颜料](references/readme/palette.svg)

四种固定颜料（Cyan / Cobalt / Ultramarine / Frost），按覆盖面积严格分层。

![17 个真实语义图标](references/readme/icons.svg)

17 个语义图标，直接取自运行库的独立多边形轮廓。

![ASCII 解构概念图](references/readme/ascii.svg)

`192×104` 高密度 ASCII 字符场与 3D 透视相机渲染示意，动态效果见 [本地预览页](preview/index.html)。

## 背景预设（5 套）

一个作品全程只使用**一种**背景预设，不在循环中混用或切换。所有 ASCII 3D 预设均按运行时画布 `W / H` 动态计算投影宽高比，`scripts/test_brand.cjs` 拦截硬编码 `16/9` 或 `1080/1920` 常量。

| 预设 ID | 名称 | 适用主题 | 引擎 | 周期 |
| :--- | :--- | :--- | :--- | :--- |
| `ascii-deconstruct` | **塔罗牌组**（默认） | 秩序与聚散、牌面/策略、结构化演示 | `runtime/ascii-art.js` | `12s` · 10 阶段 |
| `ocean` | **ASCII 波场** | 流体、波浪、节奏、传播与渐变 | `runtime/ocean.js` | 连续 |
| `armillary` | **星盘浑天仪** | 精密机制、天文、空间纵深与层级拆解 | `runtime/armillary.js` | `12s` · 9 阶段 |
| `reel` | **开卷磁带机** | 模拟信号、音频录制/回放、工业机电拆解 | `runtime/reel.js` | `12s` · 8 阶段 |
| `headphone` | **极简有线耳机** | 声学、降噪、消费电子产品特写拆解 | `runtime/headphone.js` | `12s` · 8 阶段 |

可在热更新选择器 `preview/preset-picker.html` 中直接切换与预览。

## 字体系统（单目录 · 单清单）

全局字体已收口为单一目录与单一配置清单：

- 字体目录：`brand/fonts/`（当前唯一字体：`fusion-pixel-12px-monospaced-zh_hans.ttf`，`Fusion Pixel 12px Mono zh-Hans`，SIL OFL 1.1）
- 配置文件：`brand/fonts.json`（统一声明 `primary` 与 `fallback`）
- 构建流程：`scripts/build.py` 与 `scripts/serif_art.py` 在构建期将所需字符转为 `SERIF_ART` 矢量路径内嵌进 HTML，支持单字重 `400` 复用为 `700` 轮廓，不依赖浏览器或系统字体回退。
- 按镜头临时换字体：可通过 `--serif-regular` / `--serif-bold` 覆盖，无需改动全局锁。

## IQD / 独立四边形解构

![IQD 算法输出：三种构成及其形态变化](references/iqd.svg)

每层四个独立顶点、独立关键姿势，禁止平移复制。三种预设（`editorial` / `ribbon` / `split`）按标题确定性轮换，由 `scripts/test_geometry.cjs` 逐帧校验凸性与最小层间距（`>= 0.045`）。

- `split` 预设的青色 `accent` 层采用沿顶边平行错位的切条设计，避免锐角穿插感。
- 规范：[docs/geometry.md](docs/geometry.md) · 运行库：[runtime/geometry.js](runtime/geometry.js)

## 生产流程

![生产流程](references/readme/flow.svg)

## 快速开始

环境要求：Node 18+、Python 3.10+、FFmpeg / ffprobe。

**01 / 安装与自检**

```bash
npm install
npm test                # 12 套测试：ASCII 密度、门禁、几何、品牌/字体/宽高比防回归、图标、预设、动画、组件纳入、参考作品基线、资产仓库、覆盖率
npm run build:preview   # 自动收集资产，重建 preview/index.html 与 preview/preset-picker.html
npm run picker:serve    # 本地热更新服务：http://127.0.0.1:4780/ 与 /picker
```

**02 / 门禁、构建与校验**

```bash
node scripts/gate.cjs plan output/<shot>
node scripts/gate.cjs code output/<shot>
python scripts/build.py output/<shot> --out output/<shot>/index.html

# 确定性帧校验（不导出视频）
python scripts/render.py output/<shot>/index.html --out output/<shot>/check.mp4 --check-only

# 重建参考作品（可与基线逐帧对比）
python scripts/build.py examples/hd2d-texture-pipeline --out output/hd2d-texture-pipeline-official.html
```

如果本地未安装 Playwright 默认的 Chromium，可直接指定系统 Chrome 或 Edge：

```powershell
python scripts/render.py output/<shot>/index.html --out output/<shot>/check.mp4 --check-only --chromium "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

**03 / 正式导出 MP4**

在浏览器打开生成的 `index.html` 确认视觉效果后导出：

```bash
python scripts/render.py output/<shot>/index.html --out output/<shot>/out.mp4
```

默认输出 `1920 × 1440`、`4:3`、`60 FPS`、H.264。

**04 / 修改运行库后的标准流程**

改动 `runtime/`、`brand/`、`scripts/` 后按顺序执行：

```bash
# 1. 提升 package.json 版本号
# 2. 同步并重新锁定哈希
npm run sync:brand
npm run relock
npm run build:preview
npm test
node scripts/ascii-density-gate.cjs
```

## 与 Agent 一起使用

仓库根目录即 Agent Skill 包（`SKILL.md` frontmatter `name: motionkit`）。将仓库安装或链接到支持 [Agent Skills 开放规范](https://agentskills.io/specification) 的客户端，或直接让 Agent 阅读 [SKILL.md](SKILL.md)：

> 调用 `motionkit` Skill，制作一期关于「主题」的 MG 教学视频。复用锁定的视觉系统和动效组件，先交付通过 gate 的 HTML 并做视觉验收。

## 项目结构

```text
Theo-Motion/                          # 根目录 = Agent Skill 包 + 四库一 Gate
├── README.md
├── SKILL.md                          # Agent Skills 入口
├── brand/
│   ├── fonts/                        # 唯一字体目录（Fusion Pixel 12px Mono zh-Hans）
│   ├── fonts.json                    # 唯一字体配置清单
│   ├── theoryu.tokens.json           # 品牌 Token 唯一规范源
│   ├── theoryu.css                   # 自动生成的 CSS 变量与 @font-face
│   └── logo.svg
├── runtime/
│   ├── presets.json                  # 5 套背景预设目录
│   ├── brand-backgrounds.js          # 单背景解析与调度
│   ├── ascii-art.js                  # ASCII 3D / DECK（塔罗牌组）
│   ├── ocean.js                      # OCEAN / FLOW（ASCII 波场）
│   ├── armillary.js                  # ASCII 3D / ARMILLARY（星盘浑天仪）
│   ├── reel.js                       # ASCII 3D / REEL（开卷磁带机）
│   ├── headphone.js                  # ASCII 3D / HEADPHONE（极简有线耳机）
│   ├── geometry.js                   # IQD 独立四边形底板引擎
│   ├── icons.js                      # 17 个语义图标
│   ├── serif.js                      # 构建期矢量轮廓绘制器
│   ├── components.js                 # 标题栏、底栏、章节与公共组件
│   └── tokens.json / tokens.js       # 运行时 Token
├── scripts/
│   ├── gate.cjs                      # 规划 / 代码双门禁
│   ├── ascii-density-gate.cjs        # ASCII 密度与连续性门禁
│   ├── build.py / serif_art.py       # 构建与矢量字形轮廓提取
│   ├── render.py                     # Playwright 确定性校验与 FFmpeg 导出
│   ├── shelf.cjs / preset-picker.cjs # 资产仓库与选择器生成/热更新
│   ├── sync-brand.mjs / relock.cjs   # Token 同步与 SHA-256 重锁
│   └── test_*.cjs                    # 12 套回归测试（含 test_example_reference.cjs 参考作品基线）
├── preview/                          # 活体预览页（index.html / preset-picker.html / template.html）
├── docs/ · references/ · examples/   # 规范文档、视觉参考与示例（examples/hd2d-texture-pipeline = 参考作品）
├── component-registry.json           # 组件注册表
├── animation-registry.json           # 动画预设注册表
├── style-lock.json                   # 44 个锁定文件的 SHA-256 校验
└── output/                           # 镜头构建与渲染产物（不入库）
```

## 设计原则

- 一幕一个核心概念；画面负责解释，文字负责引导。
- 已有组件优先复用；缺失能力需声明 `onboarding: "prototype-only"` 或按 [组件纳入规则](docs/governance.md#new-component-onboarding) 入库。
- 物体与镜头运动保持连续；只有文字使用刻意的 12 FPS 离散帧姿态。
- 不硬编码颜色或画幅比例；统一消费 `TOKENS.colors` 与 `TOKENS.canvas`。
- 不在没有实际验证的情况下宣称通过门禁或完成渲染。

## 文档索引

[参考作品标准](docs/reference-work.md) · [品牌规范](docs/brand-system.md) · [ASCII 3D 规范](docs/ascii-art.md) · [IQD 几何规范](docs/geometry.md) · [字体规范](docs/typography.md) · [组件手册](docs/library.md) · [Gate 规范](docs/governance.md) · [质量验收](docs/qa.md) · [测试记录](TEST_RESULTS.md)
