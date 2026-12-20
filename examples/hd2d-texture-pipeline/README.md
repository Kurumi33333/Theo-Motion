# hd2d-texture-pipeline

基于 `Theo-Motion` 规范构建的 6 拍 HD-2D 像素地面贴图管线演示工程（27 秒）。

## 复用组件与预设
- 背景预设：`ascii-deconstruct`（已更新为纯动作花切 `SCENE DECK`）
- 共享组件：`dotWave`、`promptInput`、`swatches`、`pillessTag`、`text`
- 项目局部原型：`tile_stage`（`onboarding: "prototype-only"`）

## 本地校验与构建命令
在 `D:\Code_project\Theo-Motion` 根目录依次执行：

```bash
npm run relock && npm run build:preview && npm test
node scripts/gate.cjs plan examples/hd2d-texture-pipeline
node scripts/gate.cjs code examples/hd2d-texture-pipeline
python scripts/build.py examples/hd2d-texture-pipeline --out output/hd2d-texture-pipeline/demo.html
python scripts/render.py output/hd2d-texture-pipeline/demo.html --out output/hd2d-texture-pipeline/demo.mp4 --check-only --width 960
```

如需导出最终 MP4，去掉 `--check-only` 即可。
