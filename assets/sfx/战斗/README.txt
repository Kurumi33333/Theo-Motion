Sonniss GDC 打击感战斗音效（15 个棚录 WAV）
================================================================

来源  Sonniss.com GDC Game Audio Bundle（GDC 2021-2023），经 gamesounds.xyz 精选提取；
      02_Epic_Impacts 来自 344 Audio，03_Whooshes 来自 CB Sound Design / Justsoundeffects。
授权  Royalty-Free：免费商用、不限项目数、无需署名；仅限影视 / 游戏 / 多媒体制作，
      禁止用于 AI/ML 训练。原始 README 随作品包保存在交付物中，此处为落库副本。
格式  24-bit PCM 立体声，96 kHz 或 48 kHz，未经重采样或降噪。
裁剪  05_Heavy_Low_Whoosh.wav 原始 25.7 s / 14.8 MB，超过仓库单文件 10 MB 上限，裁到前 16.0 s
      （保留前 3 段呼啸：0.56-3.36 / 6.79-9.03 / 11.52-14.11 s；成片用到的 1.24 s、1.30 s、
      13.29 s 三处切片都在其中）。其余 14 个文件与母带一致。

文件与推荐用法
--------------------------------------------------------------
01_Sword_Sheath_Draw.wav       拔刀/收刀金属摩擦——起手蓄力、定格收尾          0.9 s   neutral
02_Large_Sword_Swing.wav       重剑挥砍破风——主挥砍动作                          0.7 s   neutral
03_Sword_Slash_Impact.wav      剑刃切入命中——刀光命中瞬间                        1.0 s   dramatic
04_Wood_Post_Impact.wav        击中木桩实体闷响——受击反馈层                      1.2 s   dramatic
01_Epic_Impact_021.wav         重击冲击波 #1——普攻命中叠层                       4.4 s   dramatic
02_Epic_Impact_038.wav         重击冲击波 #2——重击/暴击叠层                      4.7 s   dramatic
03_Epic_Impact_045.wav         重击冲击波 #3（低频下潜）——顿帧爆发               4.1 s   dramatic
04_Epic_Impact_059.wav         重击冲击波 #4（清脆+重低音）——命中叠层             4.0 s   dramatic
05_Distorted_Finisher_Boom.wav 失真低频终结重炮——风格化定格必杀                  11.6 s  dramatic
01_Cinematic_Whoosh_Hit.wav    电影感破风+重击一体——大标题切换 / 重斩            6.0 s   dramatic
02_Epic_Whoosh.wav             宏大呼啸转场——镜头推拉                           3.6 s   dramatic
03_Charge_Energy_Whoosh.wav    能量蓄力呼啸——蓄力 / 子弹时间                      1.9 s   dramatic
04_Fast_Swish.wav              极速破风——连击抽帧（文件内含 4 段独立 swish）       7.2 s   neutral
05_Heavy_Low_Whoosh.wav        沉重低频挥砍风声——给武器加重量感（内含多段呼啸）   16.0 s  dramatic
06_Short_Snap_Whoosh.wav       短促瞬发破风——UI 弹窗 / 切镜（文件内含 5 段独立 snap） 13.8 s neutral

在声音系统里的用法
--------------------------------------------------------------
- 类目 `战斗` 在 POLICY.allowed 中；文件名含 epic / impact / boom / heavy / finisher /
  cinematic / charge / slash 的条目是 style "dramatic"，cue 必须同时写
  "allow_dramatic": true 与 "reason"（见 docs/sound.md）。
- 只适合 `"profile": "impact"` 的 cue 表：层采样按原始电平叠加（不做等响归一），
  默认不切 90 Hz 以下、不加房间混响，母带不做过带滤波。详见 docs/sound.md。
- 长条文件（04 / 05 / 06）是多段素材合集：用 `start` 选段、`dur` 截取，别整条播放。
