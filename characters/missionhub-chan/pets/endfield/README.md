# MissionHub 娘 · Endfield 战术剑道版桌面宠物

Endfield 版保留 MissionHub 娘的红色发饰和剑道服，换上带橙色细节的战术装备。电子竹剑在蓄势时带有电光，挥动时留下一道橙色弧线。设计细节见[角色参考图](../../variants/endfield/reference/missionhub-chan-endfield-reference.png)。

| 文件 | 规格 |
| --- | --- |
| [pet.json](pet.json) | 20 张姿势、7 组动画、8 种 Agent 状态与共享运行时路径 |
| [PNG 帧](frames/) | 20 张 `256 × 256` RGBA 图片，完全不透明的最下方像素位于 `y = 250` |
| [WebP 图集](atlas/pet-sprites.webp) | `1280 × 1024`，5 列 4 行，保留每帧的颜色和透明度 |
| [GIF 动画](animations/) | 7 段 `256 × 256` 透明循环动画 |

| [待机](animations/idle.gif) | [行走](animations/walk.gif) | [欢呼](animations/happy.gif) | [挥剑](animations/strike.gif) |
| :---: | :---: | :---: | :---: |
| <img src="animations/idle.gif" width="120" alt="待机眨眼"> | <img src="animations/walk.gif" width="120" alt="四步行走"> | <img src="animations/happy.gif" width="120" alt="举剑欢呼"> | <img src="animations/strike.gif" width="120" alt="挥动电子竹剑"> |

| [跳跃](animations/jump.gif) | [悬空](animations/dangling.gif) | [打盹](animations/sleep.gif) |
| :---: | :---: | :---: |
| <img src="animations/jump.gif" width="120" alt="蹲下后跳跃"> | <img src="animations/dangling.gif" width="120" alt="悬空踢腿"> | <img src="animations/sleep.gif" width="120" alt="跪坐打盹"> |

桌面端可以通过 `pet.json` 加载独立帧或图集。浏览器端可使用[共享运行时](../runtime/missionhub-pet.mjs)，设置 `variant: 'endfield'` 即可加载对应的图集和互动特效。元数据中的 `strike` 和 `jump` 各播放一次。独立 GIF 均循环播放。GIF 的计时单位为 10 毫秒，`walk.gif` 交替使用 140 和 130 毫秒，每轮共 540 毫秒。`pet.json` 仍按每帧 135 毫秒计时。

## 从原图生成

把四张绿底原图按 `pet.json` 的姿势顺序保存为 `.pet-build/row1.jpg` 至 `.pet-build/row4.jpg`。在仓库根目录运行以下命令。需要 Node.js 和带 `libwebp` 编码器的 FFmpeg 工具（`ffmpeg` 与 `ffprobe`）。可用 `FFMPEG` 和 `FFPROBE` 指定可执行文件路径。

```sh
node tools/pack-pet-sprites.mjs
```

打包工具以经典版站立姿势的可见高度计算缩放比例，保留蹲姿和坐姿的高度差异。工具会验证各帧的尺寸、边界和绿色残留，重新解码 GIF 检查时长及逐帧透明区域，并在 `.pet-build/` 输出 `atlas-qa-dark.png` 和 `atlas-qa-light.png`。

素材按照 [Apache License 2.0](../../../../LICENSE) 分发。
