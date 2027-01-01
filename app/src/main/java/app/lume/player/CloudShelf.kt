package app.lume.player

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.webkit.*
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.ByteArrayInputStream
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Each read opens one JSON document on the music site. The browser owns all session state.
 * There is no login form, cookie or token access, remote playback API, or site-to-native bridge. */
internal class CloudShelf(private val host: MainActivity) {
    private val prefs = host.getSharedPreferences("music-shelf", Context.MODE_PRIVATE)
    private val scope = MainScope()
    private var active: Job? = null
    private var current = runCatching { JSONObject(prefs.getString("snapshot", null) ?: "{}") }.getOrDefault(JSONObject())
    private var clearing = false

    private class SessionExpired : IOException()
    private fun emit(event: String, data: JSONObject = JSONObject()) {
        host.emit("lumeShelf", JSONObject().put("event",event).put("data",data).toString())
    }
    fun close() { scope.cancel() }

    @SuppressLint("SetJavaScriptEnabled")
    private suspend fun memberRead(path: String): JSONObject {
        val address = "https://music.163.com/api/$path"
        val view = WebView(host)
        val raw = try {
            withTimeout(16000L) {
                suspendCancellableCoroutine<String> { wait ->
                    fun fail() { if (wait.isActive) wait.resumeWithException(IOException()) }
                    view.settings.apply {
                        javaScriptEnabled = true
                        allowFileAccess = false
                        allowContentAccess = false
                        blockNetworkImage = true
                        cacheMode = WebSettings.LOAD_NO_CACHE
                        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    }
                    view.webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                            if (req.isForMainFrame) fail()
                            return true
                        }
                        override fun shouldInterceptRequest(v: WebView, req: WebResourceRequest): WebResourceResponse? {
                            if (req.isForMainFrame && req.url.toString() == address) return null
                            return WebResourceResponse("text/plain","UTF-8",ByteArrayInputStream(byteArrayOf()))
                        }
                        override fun onReceivedError(v: WebView, req: WebResourceRequest, err: WebResourceError) {
                            if (req.isForMainFrame) fail()
                        }
                        override fun onPageFinished(v: WebView, url: String) {
                            if (!wait.isActive) return
                            if (url != address || v.url != address) { fail(); return }
                            // Return only the two permitted account fields, even if the profile has extra data.
                            val js = if (path == "nuser/account/get") """
                                (function(){
                                  const a=JSON.parse((document.querySelector('pre')||document.body).textContent)
                                  const p=a.profile
                                  return JSON.stringify({code:a.code,profile:p?{userId:p.userId,nickname:p.nickname}:null})
                                })()
                            """ else "(document.querySelector('pre')||document.body).textContent"
                            v.evaluateJavascript(js) { result ->
                                if (wait.isActive) {
                                    if (result == null || result == "null" || result.length > 24000000) fail()
                                    else wait.resume(result)
                                }
                            }
                        }
                    }
                    view.loadUrl(address)
                }
            }
        } finally {
            view.stopLoading()
            view.destroy()
        }
        return withContext(Dispatchers.Default) {
            val data = JSONObject(JSONTokener(raw).nextValue() as String)
            when (data.optInt("code")) {
                200 -> data
                301, 401 -> throw SessionExpired()
                else -> throw IOException()
            }
        }
    }
    private suspend fun read(path: String, member: Boolean): JSONObject =
        if (member) memberRead(path)
        else withContext(Dispatchers.IO) { Catalog.netease(path, 16 * 1024 * 1024) }

    private suspend fun identity() = ShelfData.identity(memberRead("nuser/account/get")) ?: throw SessionExpired()

    private suspend fun detail(id: String, member: Boolean): JSONObject {
        require(ShelfData.valid(id))
        val source = read("playlist/detail?id=$id", member).getJSONObject("result")
        require(source.optString("id") == id)
        return withContext(Dispatchers.Default) {
            val rows = ShelfData.songs(source.getJSONArray("tracks"))
            if (rows.length() == 0 && source.optInt("trackCount") > 0) throw IOException()
            ShelfData.listInfo(source, "").put("songs",rows)
        }
    }
    private fun save(snapshot: JSONObject) {
        current = snapshot
        prefs.edit().putString("snapshot",snapshot.toString()).apply()
        emit("snapshot", snapshot)
    }
    private suspend fun sync(mode: String, id: String) {
        val member = mode == "member"
        val profile = if (member) identity() else null
        val uid = profile?.first ?: id
        require(ShelfData.valid(uid))
        if (current.has("id") && (current.optString("mode") != mode || current.optString("id") != uid))
            clearSnapshot()
        val data = if (mode == "playlist") {
            val list = detail(uid,false)
            list.remove("songs")
            JSONObject().put("name", "公开歌单").put("lists", JSONArray().put(list))
        } else ShelfData.playlists(uid) { offset ->
            read("user/playlist?uid=$uid&limit=100&offset=$offset",member)
        }
        if (profile != null) {
            data.put("name", profile.second)
            val daily = try {
                val result = memberRead("v1/discovery/recommend/songs")
                ShelfData.songs(result.getJSONArray("recommend"))
            } catch (e: SessionExpired) { throw e }
              catch (_: Exception) { currentCoroutineContext().ensureActive(); JSONArray() }
            data.put("daily",daily)
        }
        currentCoroutineContext().ensureActive()
        save(data.put("id",uid).put("mode",mode).put("updated",System.currentTimeMillis()))
    }
    private fun clearSnapshot() {
        prefs.edit().clear().apply()
        current = JSONObject()
        emit("clear")
    }
    companion object {
        fun clearWebSession(done: () -> Unit) {
            // Leave the offline player's separate lume.invalid origin and local favorites intact.
            for (origin in listOf("music.163.com","y.music.163.com","reg.163.com","dl.reg.163.com","passport.163.com"))
                WebStorage.getInstance().deleteOrigin("https://$origin")
            CookieManager.getInstance().removeAllCookies {
                CookieManager.getInstance().flush()
                done()
            }
        }
    }
    private fun forget() {
        active?.cancel()
        clearSnapshot()
        clearing = true
        clearWebSession {
            clearing = false
            if (scope.isActive) emit("forgot")
        }
    }
    fun command(action: String, id: String) {
        if (!scope.isActive || clearing) return
        when (action) {
            "restore" -> { if (current.has("id")) emit("snapshot",current); return }
            "connect" -> {
                if (!current.has("id")) host.startActivityForResult(Intent(host, AccountActivity::class.java),44)
                return
            }
            "logout" -> { forget(); return }
            "cancel" -> { active?.cancel(); return }
            "refresh" -> if (!current.has("id")) return
            "detail" -> {
                val lists = current.optJSONArray("lists") ?: return
                if (!ShelfData.valid(id) || (0 until lists.length()).none { lists.getJSONObject(it).optString("id") == id }) return
            }
            "public", "playlist" -> if (!ShelfData.valid(id)) return
            "member" -> Unit
            else -> return
        }
        active?.cancel()
        emit("busy",JSONObject().put("detail",action == "detail"))
        active = scope.launch {
            try {
                when (action) {
                    "refresh" -> sync(current.getString("mode"),current.getString("id"))
                    "detail" -> {
                        val member = current.optString("mode") == "member"
                        if (member && identity().first != current.optString("id")) throw SessionExpired()
                        val list = detail(id,member)
                        ensureActive()
                        emit("detail", list)
                    }
                    else -> sync(action,id)
                }
            } catch (_: SessionExpired) {
                clearSnapshot()
                emit("expired")
            } catch (_: Exception) {
                ensureActive()
                emit(if (action == "detail") "detailError" else "error")
            }
        }
    }
}
