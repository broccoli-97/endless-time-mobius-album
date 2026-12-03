# Endless Time · 莫比乌斯星环影像志

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Zero Build](https://img.shields.io/badge/Zero--Build-HTML_%2F_JS-emerald.svg)](#自己动手运行)
[![AI Skill](https://img.shields.io/badge/AI_Skill-一键装入你的照片-amber.svg)](#交给-ai-一句话搭好你的相册)

拍完的照片常常安静地躺在电脑的某个文件夹里，久而久之便很少再被翻起。

**Endless Time** 想做一件很小、也很温柔的事——把这些散落的旧日画面装裱进雪花石膏相框，排成一枚悬浮在夜空里的莫比乌斯星环。轻轻拨动星环时，走过正前方的那一帧会微微弹起；鼠标停下来，巡航也会跟着安静驻足，不急着把画面带走；点开任意一张相片，背后的星海慢慢融成柔和的散景，右侧用霞鹜文楷一行一行浮现出那段回忆的注脚，耳边响起萨蒂与德彪西的轻柔钢琴声。

就像莫比乌斯环没有起点也没有尽头——走得再远，每一次回眸，依然能与当时的自己重逢。

<p align="center">
  <img src="./docs/preview/demo.gif" alt="Endless Time 3D 莫比乌斯星环相册动态效果展示" width="100%" />
</p>

### 画面一览

<p align="center">
  <img src="./docs/preview/01-cosmic-ring.jpg" alt="星环漫游与前槽轻弹" width="100%" />
  <br />
  <sub><em>星环漫游：78 帧相片沿莫比乌斯曲线在星海中缓缓流转，正前方的一帧随刻度轻弹浮现</em></sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/preview/02-memory-manuscript.jpg" alt="画廊聚焦与诗行显影" width="100%" />
      <br />
      <sub><em>展开回忆：背景化作柔焦散景，霞鹜文楷诗行逐句显影</em></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/preview/03-orbit-and-music.jpg" alt="自由环绕视角与星夜配乐匣" width="100%" />
      <br />
      <sub><em>多维环绕与星夜配乐匣：内置毛毡钢琴曲目，也可导入私藏歌单</em></sub>
    </td>
  </tr>
</table>

---

## 交给 AI 一句话搭好你的相册

仓库内置了一个通用的 Agent Skill：[skills/mobius-album-installer/SKILL.md](./skills/mobius-album-installer/SKILL.md)。
如果你正在使用 Claude Code、Cursor、Codex、Antigravity 或 Windsurf 等大模型工具，**只需要告诉它你的照片放在哪个文件夹**，其余的安装、格式转换与启动都交给它来完成。

安装 Skill 到你的 AI 助手：

```bash
npx skills add broccoli-97/endless-time-mobius-album
```

然后直接对它说：

> 「帮我用 `~/Pictures/2026旅行` 这个文件夹里的照片，搭建一个莫比乌斯星环相册。」

（即使没有安装 CLI，直接把 [SKILL.md](./skills/mobius-album-installer/SKILL.md) 的内容发给任意大模型并附上照片文件夹路径，它也能按步骤自动拉取项目并启动。）

脚本会自动处理这些琐事：
- 扫描整个照片文件夹，支持常见图片格式（macOS 下遇到 iPhone 导出的 `.heic` / `.tiff` 或超大原图，会直接调用系统自带的 `sips` 转换和压缩）；
- 根据文件名整理标题并配上不重样的回忆诗行，生成相片清单；
- 启动本地预览服务并在浏览器里直接打开。

---

## 自己动手运行

项目没有任何需要编译打包的前端依赖，也不需要 `npm install`，只要系统里有 Python 3 和现代浏览器就能跑起来。

### 用自己的照片文件夹一键生成

```bash
git clone https://github.com/broccoli-97/endless-time-mobius-album.git
cd endless-time-mobius-album

# 把路径换成你自己的照片文件夹
python3 skills/mobius-album-installer/scripts/setup_album.py "/path/to/your/photos" --background --open
```

不想看的时候，一行命令关掉后台服务即可：

```bash
python3 skills/mobius-album-installer/scripts/setup_album.py --stop
```

### 先逛逛默认示例相册

```bash
npm start
# 或者直接运行：python3 -m http.server 8080
```

打开 `http://localhost:8080` 就能开始漫游。如果你只是想临时试试自己的照片或音乐，也不用改任何文件——点击网页右上角的 **「导入相片」** 或 **「歌单 → 导入音乐」**，选好文件就能立刻生效。

---

## 漫游小贴士

- **环绕星空**：在空白星域按住鼠标左键拖拽，可以从任意角度打量整枚莫比乌斯星环；按住 `Ctrl / Cmd + 滚轮` 可以推拉远近。
- **拨动时间刻度**：滚动鼠标滚轮、拖动底部 78 格刻度条，或者按键盘 `←` / `→` 方向键，都可以一帧一帧地把相片转到眼前。
- **展开与合上回忆**：点击任意一张相片或底部的标题胶囊展开大图与诗句；按 `Esc` 或点击空白处，相片会顺着原路落回星环。
- **配乐与定制**：右上角自带 3 首免版权的星夜钢琴与氛围乐曲；如果想换上自己喜欢的电影原声（比如《星际穿越》的 *Cornfield Chase*、坂本龙一的 *Aqua*），把音频放进 `music/` 并在 `music/playlist.js` 里加上一行即可。想改写每张照片对应的回忆文字，直接编辑 `assets/photos-catalog.js`。

---

## 目录一览

```text
.
├── index.html                           # 入口页面
├── css/style.css                        # 界面与文学排版样式
├── js/                                  # 星环、相片装裱、星空、散景与配乐逻辑
├── assets/
│   ├── photos/                          # 相片文件
│   ├── photos-catalog.js                # 相片标题与诗意回忆文案
│   ├── photos-inline.js                 # 离线 file:// 打开时的 Base64 回退清单
│   └── fonts/                           # 霞鹜文楷与手写英文字体
├── music/                               # 内置星夜配乐与 playlist.js 歌单配置
├── vendor/                              # 本地打包的前端运行时库
├── docs/preview/                        # README 动态演示 GIF 与场景截图
├── skills/mobius-album-installer/       # 大模型一键安装 Skill 与 Python 脚本
├── AGENTS.md                            # 面向 Coding Agent 的简明项目说明
├── LICENSE                              # Apache License 2.0 协议全文
└── NOTICE                               # 第三方归属与许可声明
```

---

## 依赖检查与第三方许可清单

经逐项核查，本项目 **无任何 `npm` 运行时或构建依赖**，安装脚本也 **仅依赖 Python 3 标准库**（无需 `pip install`）。仓库内包含的全部第三方库与静态资源如下：

| 组件 / 资源 | 本地路径 | 版本 | 许可类型 | 协议说明 |
| :--- | :--- | :--- | :--- | :--- |
| **Three.js** | `vendor/three.global.min.js`<br>`vendor/three.module.min.js` | r162 | 开源 | MIT License |
| **GSAP (GreenSock)** | `vendor/gsap.min.js` | 3.12.5 | **闭源 / 专有许可** | Standard "No Charge" GreenSock License（见下方特别声明） |
| **霞鹜文楷 (LXGW WenKai TC)** | `assets/fonts/LXGWWenKai-Regular.ttf` | 1.330 | 开源字体 | SIL Open Font License 1.1 (OFL-1.1) |
| **Pinyon Script** | `assets/fonts/CalligraphyScript-Regular.ttf` | 1.008 | 开源字体 | SIL Open Font License 1.1 (OFL-1.1) |
| **Cormorant Garamond** | `assets/fonts/CormorantGaramond-Italic.ttf` | 4.001 | 开源字体 | SIL Open Font License 1.1 (OFL-1.1) |
| **内置示例相片** | `assets/photos/01.jpg` – `12.jpg` | — | 免费使用 | Lorem Picsum / Unsplash |
| **内置星夜配乐** | `music/01–03-*.wav` | — | 公版 / 免版税 | 萨蒂、德彪西公版古典乐曲改编及原创氛围合成 |

---

## ⚠️ 闭源 / 专有依赖特别声明

> [!IMPORTANT]
> 本仓库内随附的 **`vendor/gsap.min.js`（GSAP v3.12.5，GreenSock Animation Platform）** 属于 **非 OSI 开源的专有软件（Proprietary Software）**，**不受本项目的 Apache License 2.0 协议覆盖**。

- **版权归属**：Copyright © 2024 GreenSock / Webflow. All rights reserved.
- **适用协议**：[Standard "No Charge" GreenSock License](https://gsap.com/standard-license)
- **使用范围**：个人项目、商业网站及客户端应用均可 **免费使用**，无需付费或授权密钥。
- **必须遵守的限制**：
  1. 不可移除或修改 `vendor/gsap.min.js` 文件头部的版权与许可声明；
  2. 不可将 `vendor/gsap.min.js` 按 Apache-2.0 或其他开源协议再授权分发；
  3. 不可将 GSAP 用于构建、贡献或逆向工程与 Webflow 直接竞争的可视化无代码动画工具。

如需 100% 纯 OSI 开源依赖栈，可自行移除 `vendor/gsap.min.js`，并将 `js/app.js` 与 `js/audio.js` 中使用的 `gsap.to` / `gsap.killTweensOf` 替换为原生 `requestAnimationFrame` 缓动实现。

---

## 开源协议

除上述已声明的第三方组件与闭源专有依赖（`vendor/gsap.min.js`）外，本项目的全部原创代码均基于 **[Apache License 2.0](./LICENSE)** 开源发布。完整第三方归属请查阅 [NOTICE](./NOTICE)。
