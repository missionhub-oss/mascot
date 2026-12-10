# MissionHub 娘 · 桌面宠物套件（Desktop Pets）

面向各类 **Agent 桌面端**（Electron、Tauri、WebView、VS Code Pets、Shimeji、macOS / Windows 原生桌面端）打造的独立全身 Q 版 MissionHub 娘宠物资产与零依赖运行库，遵循 [Apache License 2.0](../../../LICENSE)。

经典版（`classic`）使用红黑剑道服和竹刀。[Endfield 战术剑道版](endfield/README.md)（`endfield`）配备电子竹剑，挥剑动画带有橙色弧光。两款造型使用相同的帧编号和 Agent 状态，可以在同一实例中切换。

## 经典版动画（256 × 256）

| 待机眨眼 (`idle.gif`) | 四帧漫步 (`walk.gif`) | 欢呼摸头 (`happy.gif`) | 三段挥剑 (`strike.gif`) |
| :---: | :---: | :---: | :---: |
| <img src="animations/idle.gif" width="124" alt="待机眨眼"> | <img src="animations/walk.gif" width="124" alt="四帧漫步"> | <img src="animations/happy.gif" width="124" alt="欢呼摸头"> | <img src="animations/strike.gif" width="124" alt="三段挥剑"> |

| 四段跳跃 (`jump.gif`) | 悬空踢腿 (`dangling.gif`) | 跪坐打盹 (`sleep.gif`) |
| :---: | :---: | :---: |
| <img src="animations/jump.gif" width="124" alt="四段跳跃"> | <img src="animations/dangling.gif" width="124" alt="悬空踢腿"> | <img src="animations/sleep.gif" width="124" alt="跪坐打盹"> |

## Endfield 动画（256 × 256）

| 待机 | 行走 | 欢呼 | 挥剑 |
| :---: | :---: | :---: | :---: |
| <img src="endfield/animations/idle.gif" width="124" alt="待机眨眼"> | <img src="endfield/animations/walk.gif" width="124" alt="四步行走"> | <img src="endfield/animations/happy.gif" width="124" alt="举剑欢呼"> | <img src="endfield/animations/strike.gif" width="124" alt="电子竹剑划出橙色弧线"> |

| 跳跃 | 悬空 | 打盹 |
| :---: | :---: | :---: |
| <img src="endfield/animations/jump.gif" width="124" alt="蹲下后跳跃"> | <img src="endfield/animations/dangling.gif" width="124" alt="悬空踢腿"> | <img src="endfield/animations/sleep.gif" width="124" alt="跪坐打盹"> |

## 目录结构

| 路径 | 规格与用途 |
| --- | --- |
| [`endfield/pet.json`](endfield/pet.json) | 战术剑道版清单，图集、单帧和 GIF 路径均相对于此文件 |
| [`pet.json`](pet.json) | 标准化桌面宠物元数据（图集坐标、20 帧清单、7 组动画时长与 Agent 状态映射） |
| [`atlas/pet-sprites.webp`](atlas/pet-sprites.webp) | 5×4 单文件透明 WebP 精灵图集（`1280 × 1024 px`，每帧 `256 × 256 px`，单次加载无闪烁） |
| [`frames/`](frames/) | 20 张独立 `256 × 256 px` 透明 PNG 单帧（`01-idle.png` 至 `20-sleep2.png`），便于原生端或 Shimeji 直接读取 |
| [`animations/`](animations/) | 7 组独立 `256 × 256 px` 透明底循环 GIF，适合 VS Code Pets 与零脚本 `<img>` 挂件直接导入 |
| [`runtime/missionhub-pet.mjs`](runtime/missionhub-pet.mjs) | 零依赖 ES Module 交互运行时，内置 60 FPS 画布渲染、物理重力、摸头/拖拽交互与 Agent 状态 API |
| [`runtime/missionhub-room-pet.mjs`](runtime/missionhub-room-pet.mjs) | 3D 透视展厅空间运行时，支持梯形地坪深度缩放、跪坐起立、墙面投影拖拽与墙顶碰撞反弹 |
| [`runtime/preview.html`](runtime/preview.html) | 本地交互预览页（在仓库根目录执行 `python3 -m http.server 8080` 后访问） |

## Agent 状态映射规范

`pet.json` 与 `runtime/missionhub-pet.mjs` 统一定义了 8 种 Agent 生命周期状态，桌面端宿主直接将当前会话状态传入 `pet.setAgentState(state)` 即可联动：

| Agent 状态 | 对应动作序列 | 适用时机 |
| --- | --- | --- |
| `idle` | `idle` ↔ `idle_blink` + 偶发自主漫步 | 空闲待命 |
| `thinking` | `curious`（歪头思考 + 轻缓眨眼） | 模型推理或规划中 |
| `working` | `walk1 → walk_pass1 → walk2 → walk_pass2` | 正在执行代码编辑、构建或测试 |
| `tool_call` | `swing_windup → swing → swing_follow` | 调用工具、命令或脚本 |
| `success` | `crouch → jump → fall → crouch → happy` | 任务或测试全部完成 |
| `error` | `dangling` 惊跳 → `swing` 持剑反击 | 工具报错或构建失败 |
| `waiting` | `idle_wave` ↔ `idle` 挥手提醒 | 等待用户确认或回复 |
| `sleeping` | `sleep` ↔ `sleep2` 跪坐呼吸 + `z` / `Z` | 会话暂停或长时间无操作 |

## 快速集成

### MissionHub 官网及 Web、Electron、Tauri

保留 `pets/` 目录结构，运行时会按模块位置加载图集。以下示例假设入口文件位于该目录。省略 `variant` 时默认使用经典版。已有官网宠物容器可通过同一模块导出的 `initMissionHubPetElement(rootEl, { variant: 'classic' })` 接入。

```js
import { createMissionHubPet } from './runtime/missionhub-pet.mjs';

const pet = createMissionHubPet(document.body, {
  variant: 'classic',
  size: 132,
  floorOffset: 24,
});

pet.setVariant('endfield');
pet.setAgentState('thinking');
pet.setAgentState('tool_call');
pet.setAgentState('success');

```

### MFCP 的 Vue / Nuxt 组件

将下面的组件放在复制到项目中的 `pets/` 目录内。组件在浏览器挂载后创建宠物，离开页面时清理动画与事件监听。

```vue
<script setup>
import { onMounted, onBeforeUnmount } from 'vue';
import { createMissionHubPet } from './runtime/missionhub-pet.mjs';

let pet;
onMounted(() => {
  pet = createMissionHubPet(document.body, { variant: 'endfield' });
});
onBeforeUnmount(() => pet?.destroy());
</script>

<template><span hidden></span></template>
```

需要嵌入单点透视 3D 舞台（如 MFCP 开源道场）时，可引入同一目录下的 `createMissionHubRoomPet`：

```js
import { createMissionHubRoomPet } from './runtime/missionhub-room-pet.mjs';

const roomPet = createMissionHubRoomPet(stageViewportEl, {
  variant: 'endfield',
  perspective: 760,
  backZ: 380,
  originYRatio: 0.41,
});
```

### VS Code Pets / 轻量图片挂件

直接使用 [`animations/`](animations/) 中的 7 组透明 GIF（`idle.gif`、`walk.gif`、`happy.gif`、`strike.gif`、`jump.gif`、`dangling.gif`、`sleep.gif`），无需额外脚本即可作为透明桌面角色展示。

### macOS（SwiftUI / AppKit）/ Windows（WinUI / WPF）/ Qt / Shimeji

解析 [`pet.json`](pet.json) 读取 `frames/` 下的 20 张 `256 × 256 px` 透明 PNG（脚底基线已统一对齐至 `y = 0.977`），或直接按 `5 × 4` 网格裁切 [`atlas/pet-sprites.webp`](atlas/pet-sprites.webp)。
