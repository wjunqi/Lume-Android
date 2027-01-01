package app.lume.player

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import android.webkit.*
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView

// The sign-in page never has a JavaScript bridge. Only the chosen mode and a public ID return.
class AccountActivity : ComponentActivity() {
    private var browser: WebView? = null
    private var opened = false
    private var keepSession = false
    private val ink = Color(0xff2c2435)
    private val hint = Color(0xff61586d)
    private val paper = Color(0xfffcf9ff)
    private fun done(mode: String, id: String = "") {
        keepSession = mode == "member"
        setResult(Activity.RESULT_OK, Intent().putExtra("mode", mode).putExtra("id", id))
        finish()
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        setContent {
            val type = remember {
                val cn = FontFamily(Font(R.font.notosanssc))
                val base = Typography()
                Typography(bodyLarge = base.bodyLarge.copy(fontFamily = cn),
                    labelLarge = base.labelLarge.copy(fontFamily = cn, fontWeight = FontWeight.Medium),
                    bodyMedium = base.bodyMedium.copy(fontFamily = cn))
            }
            MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xff674696), surface = paper,
                onSurface = ink, outline = Color(0xff867b92)), typography = type) {
                var login by remember { mutableStateOf(false) }
                var input by remember { mutableStateOf("") }
                var error by remember { mutableStateOf(false) }
                var address by remember { mutableStateOf("music.163.com") }
                var failed by remember { mutableStateOf(false) }
                BackHandler(enabled = login) { login = false }
                Column(Modifier.fillMaxSize().background(paper).safeDrawingPadding().imePadding()) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(onClick = { if (login) login = false else finish() }) { Text("返回") }
                        if (login) {
                            TextButton(onClick = { browser?.reload() }) { Text("重载") }
                            Button(onClick = { CookieManager.getInstance().flush(); done("member") }) {
                                Text("登录完成，同步")
                            }
                        }
                    }
                    if (login) {
                        Text(if (failed) "网页无法加载，请重试或返回使用公开主页" else "网易云网页登录  ·  $address",
                            fontSize = 13.sp, color = hint, modifier = Modifier.padding(18.dp, 8.dp))
                        AndroidView(factory = { signIn({ address = it; failed = false }, { failed = true }) },
                            modifier = Modifier.fillMaxSize())
                        DisposableEffect(Unit) { onDispose { disposeBrowser() } }
                    } else {
                        Column(Modifier.verticalScroll(rememberScrollState()).padding(26.dp)) {
                            Text("网易云音乐库", fontSize = 31.sp, lineHeight = 42.sp, color = ink)
                            Spacer(Modifier.height(14.dp))
                            Text("使用网易云网页登录后，点顶部的同步按钮。Lume 将只读获取昵称、红心、歌单、曲目和每日推荐。", color = hint)
                            Spacer(Modifier.height(18.dp))
                            Button(onClick = { login = true }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                                Text("打开网易云网页登录", fontSize = 16.sp)
                            }
                            Text("登录状态保留在此设备的网页中。退出时会清除登录状态和音乐库缓存。网页可能限制第三方登录。", fontSize = 13.sp,
                                color = hint, modifier = Modifier.padding(vertical = 16.dp))
                            HorizontalDivider()
                            Spacer(Modifier.height(22.dp))
                            Text("只看公开歌单", fontSize = 20.sp)
                            Text("免登录。输入用户 UID、个人主页长链接或歌单长链接。", fontSize = 14.sp,
                                color = hint, modifier = Modifier.padding(vertical = 10.dp))
                            OutlinedTextField(value = input, onValueChange = { input = it.take(512); error = false },
                                label = { Text("UID 或 music.163.com 链接") }, isError = error,
                                maxLines = 3, modifier = Modifier.fillMaxWidth())
                            if (error) Text("请使用纯数字 UID 或网易云个人主页、歌单的完整链接。", color = hint)
                            OutlinedButton(onClick = {
                                val target = ShelfData.target(input)
                                if (target == null) error = true else done(target.first, target.second)
                            }, modifier = Modifier.padding(top = 14.dp).fillMaxWidth().height(50.dp)) { Text("读取公开歌单") }
                            Spacer(Modifier.height(24.dp))
                            Text("歌单同步不包含音频。已导入并匹配的文件可在 Lume 独立播放，其余歌曲可选用官方 App 联动。", color = hint, fontSize = 13.sp)
                        }
                    }
                }
            }
        }
    }
    private fun official(uri: Uri): Boolean {
        val host = uri.host ?: return false
        return uri.scheme == "https" && (host == "music.163.com" || host.endsWith(".music.163.com") ||
            host == "reg.163.com" || host == "dl.reg.163.com" || host == "passport.163.com") &&
            uri.userInfo == null && uri.port in listOf(-1, 443)
    }
    @SuppressLint("SetJavaScriptEnabled")
    private fun signIn(show: (String) -> Unit, failed: () -> Unit) = WebView(this).apply {
        browser = this
        opened = true
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            mediaPlaybackRequiresUserGesture = true
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest) =
                if (req.isForMainFrame) !official(req.url) else req.url.scheme != "https"
            override fun onPageStarted(v: WebView, url: String, icon: Bitmap?) {
                val uri = Uri.parse(url)
                if (!official(uri)) { v.stopLoading(); failed() } else show(uri.host.orEmpty())
            }
            override fun onReceivedError(v: WebView, req: WebResourceRequest, e: WebResourceError) {
                if (req.isForMainFrame) failed()
            }
        }
        loadUrl("https://music.163.com/login")
    }
    private fun disposeBrowser() {
        browser?.apply { stopLoading(); destroy() }
        browser = null
    }
    override fun onDestroy() {
        disposeBrowser()
        if (isFinishing && opened && !keepSession) CloudShelf.clearWebSession {}
        super.onDestroy()
    }
}
