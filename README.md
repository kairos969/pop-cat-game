# POP CAT · 打地鼠

吃饭睡觉打猫猫！

一只猫从猫碗里探头，手快就点它。无尽模式，不限时，随时暂停；点得越多猫缩得越快，还会同时探出两只。

## 截图

<img src="screenshots/home.png" width="260" alt="首页"> <img src="screenshots/gameplay.png" width="260" alt="游戏中"> <img src="screenshots/result.png" width="260" alt="结算">

## 玩法

- 猫从 9 个猫碗里随机探头，点中 +1
- 停留时间随分数变短：开局平均 630ms，每 10 分 −35ms，最低 300ms
- 15 分后开始概率双猫，80 分后双猫概率 75%（同时最多 2 只）
- 顶部有计数、最高纪录和用时；暂停 / 继续 / 重新开始 / 结算齐全
- 设置里音乐与音效分开开关和调音量，自动记住

## 运行

纯静态页面，无构建步骤。任选一种：

- 直接用浏览器打开 `index.html`
- 或起个本地服务器：`python3 -m http.server` 后访问该目录

背景音乐在第一次点击后开始播放（浏览器自动播放策略）。

## 技术

原生 HTML / CSS / JS，无框架无依赖。点击音效为 Web Audio 实时合成；背景音乐为内置 MP3（首页 / 游戏共用一首，切换时同步播放位置）。

## 来源与授权

- 玩法原型：[GBRJo/popcat-game](https://github.com/GBRJo/popcat-game) 的打地鼠变体；原仓库无 LICENSE，本项目代码为独立重写
- 猫图沿用原仓库素材，授权状态未确认，详见 [SOURCE.md](SOURCE.md)
- 代码部分以 MIT 授权发布；素材的权利状态以 SOURCE.md 的说明为准，权利人可联系补充署名 / 授权或提出移除
