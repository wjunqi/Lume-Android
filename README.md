# Lume · Android 音乐播放器

浅色 Material 3 界面、随封面变化的播放背景，以及横屏时的旋转唱片和三行歌词。支持 Android 8.0 及以上版本。

[下载 v0.4.0 测试版 APK](https://github.com/wjunqi/Lume-Android/releases/download/v0.4.0/Lume-0.4.0.apk)　·　[校验值与版本说明](https://github.com/wjunqi/Lume-Android/releases/tag/v0.4.0)　·　[v0.3.0](https://github.com/wjunqi/Lume-Android/releases/tag/v0.3.0)

<img src="docs/material-home.png" width="30%" alt="薄荷绿的推荐页"> <img src="docs/material-library.png" width="30%" alt="音乐库示例账号"> <img src="docs/material-player.png" width="30%" alt="封面取色与波形进度条">

以上为示例数据下的页面预览。**同步网易云歌单不会下载音乐。** 导入的本地音频可以独立播放。未匹配本地文件的在线歌曲仍由网易云官方 App 播放。

## 连接网易云音乐库

1. 打开「我的音乐 → 网页登录或添加公开主页」。免登录时可输入数字用户 UID、网易云个人主页长链接或单张歌单长链接。短链接需要先在浏览器中展开。公开主页可能隐藏红心和私密歌单。
2. 要尝试同步个人内容，选择「打开网易云网页登录」，在网易云官方网页完成登录，再点顶部的「登录完成，同步」。这是一项只读实验功能。网页登录、红心、歌单和每日推荐是否可用取决于网易云的服务状态与账号权限。没有开放平台授权，不保证所有账号或地区都能使用。
3. 歌单页会区分创建、收藏与红心。点「刷新」更新账号资料、歌单列表和当日推荐。账号未返回推荐时显示重试入口。断网时可以看到最近同步的列表和时间，歌单详情仍需要网络。退出账号将清除本机网页登录状态和音乐库快照。收藏按钮只影响「本机收藏」。
4. 「导入音乐」支持多选音频。歌单内按歌名、歌手及曲长匹配已导入的文件。点「播放本机匹配」只播放标有「本机」的曲目，保持歌单顺序。可先用本机文件试音，无需通知使用权。歌曲名、版本、歌手或时长不一致可能导致无法匹配。
5. 需要官方播放器时，进入「我的音乐 → 联动官方 App」。Lume 优先连接 Android 媒体服务。若连接被拒绝，可选择通知联动。此模式下由官方 App 处理音乐播放和播放权限，也可能需要手动打开官方 App。

## 交互与歌词

首页用薄荷绿，音乐库用淡紫，搜索用浅杏。播放页按封面的主色，从十组浅色主题中选择最接近的一组。横竖屏共用配色、字体、播放进度和队列。系统状态栏使用深色图标，横屏时自动隐藏。歌词统一使用寒蝉全圆体，英文歌词使用 Google Sans Flex 的圆角轴。未覆盖的字形会回退到 Noto Sans SC 或系统字体。

<img src="docs/material-wide.png" width="84%" alt="横屏唱片与三行歌词">

- 点迷你播放器或向上拖动展开。点击封面进入歌词，点当前句返回，点其他有时间标记的行跳转。「全文」可连续阅读。横握手机自动切换到唱片和三行高对比度歌词。
- 「我的音乐 → 歌词设置」可开启网易云自动匹配、选择 LRCLIB 补查或指定本地歌词文件夹。目录支持同名的 `歌名.lrc` 或 `歌手 - 歌名.lrc` 文件。本版本不内置在线曲目音频。未导入本地文件时的演示曲目无声。
- 搜索可在网易云与本机之间切换。未登录时优先展示官方 App 共享的每日推荐，否则「Lume 今日推荐」按公开飙升榜和本机偏好生成。已登录的音乐库单独展示账号返回的推荐。
- Media3 ExoPlayer 负责本机音频，后台保存队列和进度，重启后保持暂停。联动时，网易云队列最多显示 200 首，允许的操作由媒体服务决定。Lume 待播列表仅在本次会话内有效。
- 「我的音乐」右上角菜单可开启流畅度监测，点读数关闭。读数反映页面动画回调频率与最长间隔。系统关闭动画时会减少页面动效。

## 隐私和限制

音乐库连接页使用 Kotlin 和 Compose。登录网页与展示本地界面的 WebView 相互隔离，登录网页不提供 JavaScript 原生桥。Lume 不要求粘贴 Cookie，不将账号密码或登录凭据写入项目。网页会话由设备上的 WebView 管理。退出时清除网页登录状态和音乐库缓存。账号昵称、ID、列表和推荐摘要保存在应用私有目录，具体歌单的曲目详情仅短暂保存在内存中。

公共搜索、歌单、推荐、歌词使用网易云网页接口。搜索会向 music.163.com 发送关键词。启用歌词匹配后会使用歌名和歌手查询，只有选择补查才会发送到 lrclib.net。通知使用权可选，用于访问系统媒体会话，不处理通知正文。为本机排序保留最近最多 30 条联动曲目标题和歌手。本地文件引用、收藏、歌词和播放状态可通过清除应用数据重置。

本项目与网易云音乐及 Google 没有官方关联。测试覆盖公开歌单元数据、模拟账号、队列、页面和横竖屏切换。私人账号同步、实际设备的锁屏控制、耗电与性能仍需真机验证。

## 构建与测试

需要 Python 3.9+、JDK 17 或 21、Android SDK Platform 35 与 Build Tools 35.0.0。配置 `JAVA_HOME` 和 `ANDROID_HOME` 后执行以下命令。Gradle Wrapper 首次构建需联网。Windows 下请将 `./gradlew` 换成 `gradlew.bat`。

```sh
python build.py
./gradlew :app:testDebugUnitTest
node tests/player.cjs
node tests/rotation.cjs
node tests/discover.cjs
node tests/shelf.cjs
node tests/colors.cjs
```

设置环境变量 `LUME_CATALOG_CHECK=1` 可在单元测试中加入公开元数据联网检查。构建输出为 `build/Lume-0.4.0.apk` 和 `build/SHA256SUMS.txt`。首次构建默认在 `.private/` 生成本机签名，可通过 `LUME_SIGN_DIR` 指定私有目录。不要提交签名或密码。自行签名的安装包不能直接覆盖官方仓库发布的版本。

## 字体和图标

- [Google Sans Flex](https://github.com/google/fonts/tree/main/ofl/googlesansflex) 和 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 使用 SIL OFL 1.1。[英文字体许可](app/src/main/assets/OFL-googlesansflex.txt) · [中文字体许可](app/src/main/assets/OFL-notosanssc.txt)
- 歌词使用[寒蝉全圆体 v3.0](https://github.com/Warren2060/ChillRound)，原始字体按 SIL OFL 1.1 分发。[圆体许可](app/src/main/assets/OFL-chillround.txt)
- [Google Material Icons](https://github.com/google/material-design-icons) 使用 Apache 2.0，项目选取并整合了部分圆角 SVG 图标。[图标许可](app/src/main/assets/LICENSE-material-icons.txt)
- 示例封面由图像生成工具创作，示例歌词为演示文本。
