# 制作工具

## 桌面宠物素材打包

[pack-pet-sprites.mjs](pack-pet-sprites.mjs) 按[经典版清单](../characters/missionhub-chan/pets/pet.json)中的帧序和动画时长，从四张绿底原图生成 20 张透明 PNG、5 × 4 的 WebP 图集和 7 段 GIF。每张原图从左到右排列五个姿势。

在仓库根目录运行 `node tools/pack-pet-sprites.mjs [原图目录] [输出目录]`。默认从 `.pet-build/` 读取 `row1.jpg` 至 `row4.jpg`，将结果写入 [Endfield 套件](../characters/missionhub-chan/pets/endfield/)，覆盖同名图片。工具校验尺寸、透明度与 GIF 帧时长，并将深浅背景预览图写回原图目录。

需要 Node.js、支持 `libwebp` 编码的 FFmpeg 和 ffprobe。可用 `FFMPEG` 与 `FFPROBE` 环境变量指定可执行文件。

## 规划方向

后续计划围绕社区各 IP 形象的 `static/`、`animated/` 与 `manifest.json` 标准结构，陆续发布以下开源工具：

| 规划工具 | 目标用途 | 当前状态 |
| --- | --- | --- |
| 1:1 规格与元数据校验脚本 | 自动检查各角色 `static/` 与 `animated/` 中每张图片是否为严格 1:1 比例，并核验 `manifest.json` 与 Markdown 链接 | 规划中 |
| 多平台表情包打包导出脚本 | 基于 `manifest.json` 自动缩放与导出适用于微信、飞书、Telegram、Discord 的 1:1 规格与透明背景版本 | 规划中 |
| 角色视觉参考与提示词模板 | 提供标准色板文件（ASE / GPL）、上 M 下 H 矢量徽章源文件与角色一致性绘制指南 | 规划中 |
| 简易表情包文字合成工具 | 统一底栏粗黑红影描边排版，帮助社区成员快速制作新梗图并保持风格一致 | 规划中 |

## 参与共建

欢迎开发者通过 Issue 或 Pull Request 贡献实用脚本与工具。工具代码同样依据根目录 [Apache License 2.0](../LICENSE) 分发，提交前请先阅读 [贡献指南与准则](../CONTRIBUTING.md)。
