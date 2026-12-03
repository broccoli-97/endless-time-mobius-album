# Endless Time — 莫比乌斯星环影像志

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Zero Build](https://img.shields.io/badge/Build-Zero--Build_Vanilla_JS-emerald.svg)](#快速开始手动使用)
[![Agent Skill](https://img.shields.io/badge/AI_Skill-One--Click_Install-amber.svg)](#ai-大模型一键安装skill)

**Endless Time（莫比乌斯星环影像志）** 是一款零构建、开箱即用的 3D WebGL 莫比乌斯星环相册。78 帧博物馆雪花石膏装裱相片沿 180° 莫比乌斯环优雅旋扭，悬浮于 4,400 颗星辰与星尘环带之间，配合二阶弹簧「烤面包机式」前槽弹起、多尺度光学散景虚化、霞鹜文楷逐行浮现回忆手稿与星夜配乐。

---

## ✨ 核心特性

- **78 帧莫比乌斯立体星环**：严格连续半扭转几何与同平面切槽弹起物理，零穿模碰撞。
- **物理弹簧交互与智能缓流**：二阶弹簧前槽弹起（Toaster Pop-Up）、指针悬停自动缓停、底部 78 格阻尼刻度条、键盘方向键与视角自由环绕。
- **电影级多尺度光学散景**：`HalfFloat` 金字塔高斯散景模糊背景（Layer 0）与原生 Retina 清晰度聚焦相片（Layer 1）分层合成。
- **文学质感回忆手稿**：左侧画廊构图放大 + 右侧霞鹜文楷逐行显影诗句，支持自定义标题与文案。
- **内置星夜配乐匣**：自带 3 首免版权星夜氛围曲目，支持平滑淡入淡出、目录扩展与页面即时导入音频。
- **AI Agent 一键安装 Skill**：只需向任意大模型提供一个本地照片文件夹路径，即可自动安装、转换照片并启动本地相册。

---

## 🤖 AI 大模型一键安装（Skill）

本项目内置标准 Agent Skill：[skills/mobius-album-installer/SKILL.md](./skills/mobius-album-installer/SKILL.md)。
其他大模型（Claude Code、Cursor、Codex、Antigravity、Windsurf 等）可直接加载此 Skill —— **用户只需提供一个照片文件夹路径即可一键完成安装与启动**。

### 方式一：通过 Skills CLI 安装给你的 AI 助手

```bash
npx skills add broccoli-97/endless-time-mobius-album
```

安装后直接对大模型说：

> 「帮我用 `~/Pictures/2026旅行` 这个文件夹里的照片搭建一个 3D 莫比乌斯星环相册」

### 方式二：直接将 `SKILL.md` 提供给任意大模型

将 [skills/mobius-album-installer/SKILL.md](./skills/mobius-album-installer/SKILL.md) 内容发给大模型并附上你的照片文件夹路径，大模型会自动执行一键脚本完成：

1. 自动拉取本仓库（无 `git` 时自动降级使用 Python 标准库下载压缩包）；
2. 递归扫描照片目录（支持 `.jpg`/`.png`/`.webp`/`.gif`/`.avif`/`.bmp`，macOS 下自动用系统 `sips` 转换 `.heic`/`.heif`/`.tiff` 并优化超大图片）；
3. 自动生成 `assets/photos-catalog.js` 与 `assets/photos-inline.js`；
4. 后台启动本地 HTTP 服务并校验 `HTTP 200`，自动打开浏览器预览。

---

## 🚀 快速开始（手动使用）

本项目 **零 npm 依赖、无需构建编译**，仅需 Python 3 与现代 WebGL2 浏览器。

### 1. 用你的照片文件夹一键生成并启动

```bash
git clone https://github.com/broccoli-97/endless-time-mobius-album.git
cd endless-time-mobius-album

# 导入你的照片文件夹并后台启动预览（自动打开浏览器）
python3 skills/mobius-album-installer/scripts/setup_album.py "/path/to/your/photos" --background --open

# 或使用 npm script（同样无需 npm install）
npm run setup -- "/path/to/your/photos" --background --open
```

停止后台服务：

```bash
python3 skills/mobius-album-installer/scripts/setup_album.py --stop
```

### 2. 直接预览默认示例相册

```bash
npm start
# 等效于：python3 -m http.server 8080
```

浏览器访问 `http://localhost:8080` 即可体验。页面右上角也支持直接点击 **「导入相片」** 或 **「歌单 → 导入音乐」** 在浏览器内即时替换内容。

---

## 📁 目录结构

```text
.
├── index.html                           # 主入口页面（零构建全局脚本加载）
├── css/style.css                        # 界面与文学排版样式
├── js/
│   ├── app.js                           # 78 帧莫比乌斯环几何、物理与交互主循环
│   ├── photos.js                        # 相片装裱纹理合成与目录加载
│   ├── audio.js                         # 星夜配乐控制器
│   ├── starfield.js                     # 深空星穹、4,400 闪烁星辰与星尘环带
│   └── postprocess.js                   # 多尺度光学散景后处理合成器
├── assets/
│   ├── photos/                          # 相片资源目录
│   ├── photos-catalog.js                # 相片标题与诗意回忆文案清单
│   ├── photos-inline.js                 # 离线 file:// 协议 Base64 回退清单
│   └── fonts/                           # 本地打包的开源字体文件
├── music/                               # 内置免版权配乐与 playlist.js 配置
├── vendor/                              # 本地打包的第三方前端运行时库
├── skills/mobius-album-installer/       # AI 大模型一键安装 Skill 与 Python 安装脚本
├── .agents/skills.json                  # Antigravity 工作区 Skill 自动发现配置
├── AGENTS.md                            # 面向 Coding Agent 的精简项目指南
├── LICENSE                              # Apache License 2.0 协议全文
└── NOTICE                               # 第三方归属与许可声明
```

---

## 📦 依赖检查与第三方许可清单

经全面检查，本项目 **无任何 `npm` 运行时/构建依赖**，也 **无第三方 Python 依赖**（安装脚本仅使用 Python 3 标准库）。项目内嵌的所有第三方库与静态资源核查结果如下：

| 组件 / 资源 | 本地路径 | 版本 | 许可类型 | 协议说明 |
| :--- | :--- | :--- | :--- | :--- |
| **Three.js** | `vendor/three.global.min.js`<br>`vendor/three.module.min.js` | r162 | 开源 | MIT License |
| **GSAP (GreenSock)** | `vendor/gsap.min.js` | 3.12.5 | **闭源 / 专有许可** | Standard "No Charge" GreenSock License（见下方声明） |
| **霞鹜文楷 (LXGW WenKai TC)** | `assets/fonts/LXGWWenKai-Regular.ttf` | 1.330 | 开源字体 | SIL Open Font License 1.1 (OFL-1.1) |
| **Pinyon Script** | `assets/fonts/CalligraphyScript-Regular.ttf` | 1.008 | 开源字体 | SIL Open Font License 1.1 (OFL-1.1) |
| **Cormorant Garamond** | `assets/fonts/CormorantGaramond-Italic.ttf` | 4.001 | 开源字体 | SIL Open Font License 1.1 (OFL-1.1) |
| **内置示例相片** | `assets/photos/01.jpg` – `12.jpg` | — | 免费使用 | Lorem Picsum / Unsplash |
| **内置星夜配乐** | `music/01–03-*.wav` | — | 公版 / 免版税 | 萨蒂、德彪西公版古典乐曲改编及原创氛围合成 |
| **本地预览 / 安装工具** | `skills/.../setup_album.py` | — | 系统内置 | Python 3 标准库（macOS 可选调用系统 `sips` 转换 HEIC） |

---

## ⚠️ 闭源 / 专有依赖特别声明

> [!IMPORTANT]
> 本项目仓库内打包的 **`vendor/gsap.min.js`（GSAP v3.12.5，GreenSock Animation Platform）** 属于 **非 OSI 开源的专有软件（Proprietary Software）**，**不受本仓库的 Apache License 2.0 协议覆盖**。

- **版权归属**：Copyright © 2024 GreenSock / Webflow. All rights reserved.
- **适用协议**：[Standard "No Charge" GreenSock License](https://gsap.com/standard-license)
- **允许范围**：个人网站、商业项目及客户端应用均可 **免费使用**，无需付费或授权密钥。
- **必须遵守的限制**：
  1. 不可移除或篡改 `vendor/gsap.min.js` 文件头部的版权与许可声明；
  2. 不可将 `vendor/gsap.min.js` 作为 Apache-2.0 或其他开源协议代码进行再授权分发；
  3. 不可将 GSAP 用于构建、贡献或逆向工程与 Webflow 直接竞争的可视化无代码动画构建工具。

如果你希望获得 100% 纯 OSI 开源依赖栈，可自行移除 `vendor/gsap.min.js`，并将 `js/app.js` 与 `js/audio.js` 中使用的 `gsap.to` / `gsap.killTweensOf` 替换为自定义 `requestAnimationFrame` 缓动插值函数。

---

## 📄 开源协议

除上述已明确声明的第三方组件与闭源专有依赖（`vendor/gsap.min.js`）外，本项目的全部原创源代码（包括 `index.html`、`css/`、`js/`、`skills/` 等）均基于 **[Apache License 2.0](./LICENSE)** 开源发布。完整第三方归属信息请参见 [NOTICE](./NOTICE)。
