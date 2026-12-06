# POP CAT · 打地鼠 — 来源与授权说明

- 玩法来源：GitHub 项目 GBRJo/popcat-game（RS School 学生作业，2023）的
  「noodle-cat」打地鼠变体：猫从洞中探头、点击计分。本游戏按站长要求保留
  该玩法（速度调快、无尽模式、计数 UI），代码为独立重写，未复制原仓库代码。
- 原仓库授权状态：仓库内无 LICENSE 文件，GitHub 显示无许可证，即作者保留
  全部权利。站长知情后决定：代码独立重写；猫图与音效沿用原素材并在此如实
  标注来源，致谢中归类为「作者/授权暂未能确认」一类处理。
- 素材（assets/）：
  - p_cat.png / op_cat.png：Popcat 梗猫闭嘴/张嘴图（450×450），来自原仓库。
  - pop.mp3：原仓库的 pop 音效（原文件名 pop-cat-original-meme_3ObdYkj.mp3）。自声音系统升级起已不再使用——点击与全部 UI 音效改为 Web Audio 实时合成的原创声音；文件暂留 assets 中仅作来源存档。
  - 洞口碗：站长提供的分层猫碗 SVG（cat_bowl_v2，1000×620，见 ~/workspace/popcat-bowl/），未使用原仓库的 holle.svg 等素材；
    原仓库的 RS School 标志、页脚与外链均未带入。
- 洞口素材：站长提供的分层猫碗 SVG（cat_bowl_v2，1000×620）按自带分层拆成
  两张同画布透明 PNG（hole-back.png / hole-front.png，2000×1240 对齐）：
  back 含地面阴影、碗体、洞内与 rim-back；front 为 rim-front、外侧底缘与
  爪印，压在猫身体前方形成遮挡，猫夹在两者之间的 cat-slot 位置。9 个洞
  复用同一套素材。每个洞独立维护 empty/appearing/visible/disappearing
  四态与自己的动画计时器。
- 背景底图：站长于 2026-12-06 提供的云朵爪印插画（941×1672），原图备份在
  hidden_files/popcat-bg-original.jpg。 shipped 版本切成三片
  （bg-top 0–743 / bg-mid 743–818 / bg-bot 818–1672）：上下两片保持原比例，
  只有经逐行检测确认零装饰的纯渐变中段（743–818 行）拉伸填充高度，
  避免云朵、花朵、星星被纵向拉变形。
- 首页背景：站长于 2026-12-06 提供的纯背景底图（assets/home-bg.jpg），
  标题与装饰均来自底图本身，首页不另行绘制标题或装饰。
- 技术：原生 HTML/CSS/JS；localStorage 存设置与最高纪录；自定义背景音乐
  文件存 IndexedDB（仅本机）；父页协议 kairos:stop / kairos:mute(d)。
