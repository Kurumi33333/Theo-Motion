# hd2d-texture-pipeline — 参考作品

`Theo-Motion` 的**权威参考作品（Reference Work）**：34.82s、6 章、6 阶段管线揭幕的 HD-2D 像素地面贴图管线演示。规范、版式、字体、色彩与门禁标准均以它为准，新作品需在六轴上与它保持 90% 以上一致。

- 规范全文：[docs/reference-work.md](../../docs/reference-work.md)
- 机器校验基线：[reference-work.json](reference-work.json)（由 `scripts/test_example_reference.cjs` 逐项比对）
- 入口技能：[SKILL.md](../../SKILL.md)

## 工程组成

| 文件 | 说明 |
| :--- | :--- |
| `job.json` | 时长 `34.82`、`three: true`、`vendor` 清单、6 章起点 `0 / 3.22 / 13.02 / 18.72 / 23.02 / 24.67`、13 项资产、全部章节 `ascii-deconstruct` 背景 |
| `content.js` | 3D 源工程（three.js 场景 + 6 阶段揭幕 `HD2D_SCENE` + 文本/标签/进度条运行时绘制 + 时间轴包装器） |
| `component-plan.json` | 复用 `dotWave` / `promptInput` / `text`；声明局部原型 `tile_stage`（`pixel_tile_stage`，`onboarding: "prototype-only"`） |
| `assets/` | 10 张原贴图 + 3 个 GLB（营火 / 石井 / 苔石组），逐字节锁定，禁止替换或重新编码 |
| `vendor/` | three.js r147 UMD（607,785 B）+ GLTFLoader（103,403 B），附 `LICENSE-three.txt`（MIT） |
| `reference-work.json` | 时间轴、版面、揭幕参数、内容锚点、资产与 vendor 的字节/SHA-256 基线 |

## 关键标准（改任何一处都要同步规范与测试）

- **时间轴**：`drawContentRaw(t < 3.22 ? t * (4.6 / 3.22) : t + 1.38)`；封面镜头压缩 30%，后续节拍整体前移 1.38s。
- **版面**：视口 `58, 152, 844 × 476`、圆角 `22`，收尾字标基线 `656`，页脚线 `677`，安全边距 `48`。
- **字体**：最小字号 **19px**（阶段英文标签 19px），单帧 ≤ 65 字符、≤ 10 段文本。
- **材质管线**：`float P = 1.90;` 统一贴图尺度；多级噪声打散权重 `nzD ×4.70` / `nzE ×9.10`；反射率归一（草 ×1.12、土 ×1.55、石 `0.62×1.22`、沙 `0.58×0.56`）。
- **光照与色调**：太阳光强 `6.6`、色 `0xffd8a2`、方向 `(-0.8784, 0.4695, 0.0923)`、`castShadow = false`；天光 ×1.70；色调映射 `col / (1.0 + 0.30 * max(col, 0))` + `pow(1/2.2)`；暗角 0.26、bloom 0.30。
- **揭幕**：6 个阶段（重复平铺 / 打乱平铺 / 草·土·石·沙 / 法线 / 法线打光 / 成图），扫描线为 `1.5px` 细线 + `0.82` 透明度 + 20px 光晕，进度 pips `15px / 6px / 3.2px`，收尾轻推近 `1.045×`（33.45s 起 2.75s）。

## 本地校验与构建

在仓库根目录执行：

```bash
npm test
node scripts/gate.cjs plan examples/hd2d-texture-pipeline
node scripts/gate.cjs code examples/hd2d-texture-pipeline
python scripts/build.py examples/hd2d-texture-pipeline --out output/hd2d-texture-pipeline/hd2d-texture-pipeline.html
python scripts/render.py output/hd2d-texture-pipeline/hd2d-texture-pipeline.html --out output/hd2d-texture-pipeline/hd2d-texture-pipeline.mp4 --check-only --width 960
```

如需导出最终 MP4，去掉 `--check-only` 即可。若本地没有 Playwright 默认 Chromium，追加 `--chromium "<路径>"` 指定 Chrome / Edge。

门禁预期：`gate.cjs plan` 仅一条 `tile_stage` 的 `prototype-only` 提示（`library: false`）；`render.py --check-only` 输出 `PASS: deterministic frames, no browser errors, storyboard saved`，`ONBOARDING: 1 prototype-only element(s)`。
