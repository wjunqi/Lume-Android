# Lume · Android 音乐播放器

把手机里的歌变成一张旋转唱片。横屏时左侧显示唱片，右侧只显示三句歌词。磨砂效果沿笔画裁切，背景取自专辑封面。

**[下载 v0.1.0 APK](https://github.com/wjunqi/Lume-Android/releases/download/v0.1.0/Lume-0.1.0.apk)**　·　[版本与校验文件](https://github.com/wjunqi/Lume-Android/releases/tag/v0.1.0)

![Lume 横屏唱片和三行歌词](docs/landscape.png)

## 开始听歌

1. 在 Android 手机上安装 APK。最低系统版本为 Android 8.0，建议使用更新后的 Android System WebView。
2. 打开首页，点「导入音乐」，用系统文件选择器选取一首或多首可播放的本地音频。首次导入前，列表是无声的界面演示。
3. 点歌名进入播放页。点右上角「···」可为这首歌导入带时间标记的 LRC 文件。支持 UTF-8 和 GB18030，单个歌词文件上限为 256 KiB。
4. 点「横屏播放」。轻触唱片可以暂停或继续，点歌词可以跳转到对应时间。要查看完整歌词，退出横屏，点封面，再点「全文」。

<img src="docs/home.png" width="270" alt="首次打开时的导入入口">

## 当前版本

- 每日推荐按日期排列本地歌曲。搜索、喜欢、最近播放和专辑都使用本机数据。
- Android 原生 MediaPlayer 负责音频播放，MediaSession 提供媒体按键和通知控制。界面用随应用打包的 WebView 资源实现。
- 应用没有广告、内置音频或网络权限。文件选择器授予对所选文件的读取权限。请保留原始音频文件，移动或删除后可能需要重新导入。
- **尚未接入网易云音乐**。不支持网易云账号登录、在线搜歌、会员曲库或在线歌单同步，也不处理受保护的缓存文件。
- 安装包已做签名、对齐和包内容检查。界面与原生接口间的调用经过模拟测试，尚未在安卓真机上验证。

## 从源码构建

需要 Python 3.9 或更高版本、JDK 17 或 21，以及 Android SDK 的以下两个包。

```sh
sdkmanager "platforms;android-35" "build-tools;35.0.0"
```

将 `JAVA_HOME` 指向 JDK，`ANDROID_HOME` 指向 Android SDK 根目录。在项目根目录运行以下命令。

```sh
python build.py
```

脚本使用 Android SDK 中的 AAPT2、D8、zipalign 和 apksigner。构建产物为 `build/Lume-0.1.0.apk` 和 `build/SHA256SUMS.txt`。安装 Node.js 后可选运行 `node tests/player.cjs` 检查歌词解析及文字转义。

首次构建在 `.private/` 下生成本机独立的签名密钥及密码。可通过 `LUME_SIGN_DIR` 指定单独的私有目录。请妥善备份，不要把这些文件提交到仓库。自行构建的 APK 与发布版签名不同，无法直接覆盖安装。

## 隐私与素材

歌曲的文件引用、封面缓存、播放记录、收藏与同步歌词都留在设备上。清除应用数据会重置这些信息。示例封面和雪山主图由图像生成工具创作，示例歌词为界面演示文本。本项目与网易云音乐没有官方关联。
