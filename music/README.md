# 莫比乌斯星环相册 · 音乐文件夹管理说明 (`./music/`)

本目录专门用于管理相册的背景音乐。

## 1. 已内置免版权星夜曲目（开箱即听）
为了让你打开网页就能立即感受氛围，且不产生任何商业版权纠纷，当前目录已内置三首专为星环与回忆定制的立体声毛毡钢琴与星际混响曲目：
1. **`01-satie-gymnopedie-starlight.wav`** — *Erik Satie《Gymnopédie No. 1 · 星夜柔板》*（公版经典印象派慢板，失重、怀旧、如时间悬停）
2. **`02-endless-orbit-cosmos.wav`** — *《Endless Orbit · 星环回响》*（原创星际管风琴与钟琴琶音，呼应莫比乌斯环的无尽循环）
3. **`03-debussy-clair-de-lune.wav`** — *Claude Debussy《Clair de Lune · 月光慢板》*（公版经典月光夜曲，清澈静谧）

---

## 2. 强烈推荐搭配下载的商业版权神作（契合「星际 · 时间闭环 · 回忆浮现」）
以下曲目因受唱片版权保护未直接打包，非常推荐你自行下载 `.mp3` / `.flac` / `.m4a` 放入本 `music/` 文件夹：

| 推荐曲目 | 艺术家 / 出处 | 艺术契合度说明 | 建议保存文件名 |
| :--- | :--- | :--- | :--- |
| **Cornfield Chase** 或 **Day One** | Hans Zimmer（《星际穿越》原声） | 空灵管风琴与循环琶音，五维空间回望记忆的绝配 | `cornfield-chase.mp3` |
| **On the Nature of Daylight** | Max Richter（电影《降临》配乐） | 《降临》本身探讨「首尾相接的非线性环形时间」，弦乐催泪克制 | `on-the-nature-of-daylight.mp3` |
| **Aqua** 或 **Merry Christmas Mr. Lawrence** | 坂本龙一 (Ryuichi Sakamoto) | 温润留白的钢琴触键，极适合右侧回忆文字逐行浮现时的呼吸感 | `sakamoto-aqua.mp3` |
| **Saman** 或 **Near Light** | Ólafur Arnalds | 冰岛新古典毛毡钢琴与微光弦乐，安静如星尘飘落 | `olafur-saman.mp3` |
| **Time** | Hans Zimmer（《盗梦空间》原声） | 从极简钢琴单音层层推向恢弘星海，极具宿命感 | `hans-zimmer-time.mp3` |
| **Flight from the City** | Jóhann Jóhannsson | 温暖大提琴持续低音与细碎微光电子音色，沉静深邃 | `flight-from-the-city.mp3` |

---

## 3. 如何添加你下载的音乐？
- **方式一（永久配置）**：将音频文件放入本 `music/` 目录，打开同目录的 `playlist.js`，取消对应曲目的注释或仿照格式新增一行 `{ title, artist, src: './music/你的文件名.mp3' }`，刷新网页即可。
- **方式二（页面内即时试听）**：点击网页右上角音乐按钮展开播放面板，直接点击 **「导入音乐」** 选择电脑上的任意音频文件即可立即播放。
