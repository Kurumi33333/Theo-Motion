# Theo-Motion (v1.39.0)

theoryu. motion：面向 AI Agent 的 MG 教学视频生产系统。统一品牌、可复用动效组件、ASCII 3D 背景，输出 HTML 并确定性导出 MP4。

## 快速开始
```
pip install -r requirements.txt
npm install
npm run setup:browser
npm test
```

## 做一个视频
1. 让 agent 读 [SKILL.md](SKILL.md)。它会先打开背景选择页（`npm run picker:serve`），等你选好背景再开工。
2. 新作品放在 `projects/<name>/`，从 `templates/` 起步。
3. 构建与导出：
```
python scripts/build.py projects/<name>
python scripts/render.py output/<name>/<name>.html
```

## 目录
| 目录 | 内容 |
|---|---|
| `runtime/` | 背景预设与动效组件 |
| `brand/` | 品牌令牌与字体（锁定） |
| `scripts/` | 构建、渲染、gate 与测试 |
| `docs/` | 规范；规则全文见 `docs/constraints.md` |
| `templates/` | 中性起手模板 |
| `assets/sfx/` | 音效素材库（嗖嗖声、相机、氛围营造、自然、战斗，神圣为预留），清单与规则见 `docs/sound.md` |
| `examples/hd2d-texture-pipeline/` | 唯一的参考作品（质量标尺，只读） |
| `output/` | 构建产物（不入库），**每个项目一个文件夹** `output/<项目名>/`（html、mp4、gate.json、storyboard.jpg 都在里面）；临时文件放 `output/_scratch/<任务名>/` |
