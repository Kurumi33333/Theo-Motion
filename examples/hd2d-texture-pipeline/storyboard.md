# HD-2D 像素地面贴图管线 — 分镜表（27s）

- 背景预设：`ascii-deconstruct`（升级版纯动作花切 `SCENE DECK`，`192×104` 网格，12s 闭环）
- 风格：`geometry-plates`（Theoryu Editorial 排版 + 品牌四色 + `prompt_input` 自建黑壳色板）
- 节奏：6 拍，每拍一个单一概念

| 节拍 | 时间 | 章节标题（EN / 中文） | 语义图标 | 画面主体与核心组件 | 底部字幕 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 0.0s – 4.2s | `UNIFIED STYLE` / 风格统一 | `palette` | `swatches` 色板 + 四种 `40×40` 规格贴图预览 + `pillessTag("40x40 网格")` | 色阶与像素规格锁定 |
| 2 | 4.2s – 8.6s | `MASTER DRAFT` / 抽卡定稿 | `nano-banana` | `dotWave` 波场扫过揭示土地母版 + `pillessTag` 状态切换 | 锁定一张母版纹理 |
| 3 | 8.6s – 13.4s | `PROMPT INPUT` / 输入指令 | `generate` | `promptInput` 纯黑胶囊输入框（`Nano Banana 3` + 母版参考图 + 打字与发送） | 短指令驱动变体生成 |
| 4 | 13.4s – 18.0s | `STYLE SPLIT` / 风格裂变 | `split` | 母版裂变出土地 / 草地 / 石板路 / 沙滩 4 张同规范变体 | 一套规范裂变四种地貌 |
| 5 | 18.0s – 22.6s | `NORMAL RELIT` / 法线打光 | `spatial` | 左：OpenGL `+Y Up` 柔化法线图；右：环绕主光源实时重打光 | 柔化法线带来立体光影 |
| 6 | 22.6s – 27.0s | `PIPELINE END` / 总览收尾 | `result` | `pillessTag("4 步管线闭环")` + 四阶段横向收束总览 | 统一可控的像素贴图流 |
