package app.lume.player

import org.json.JSONArray
import org.json.JSONObject
import java.net.URI

/** Reduces remote metadata to a small, text-only library. No remote URLs reach the UI. */
internal object ShelfData {
    private val number = Regex("[1-9][0-9]{0,17}")
    fun valid(id: String) = number.matches(id)
    fun target(input: String): Pair<String,String>? {
        val text = input.trim()
        if (valid(text)) return "public" to text
        val link = Regex("""https?://[^\s，。]+""").find(text)?.value ?: return null
        val uri = runCatching { URI(link) }.getOrNull() ?: return null
        if (uri.host !in setOf("music.163.com", "y.music.163.com") || uri.userInfo != null) return null
        val path = if (uri.rawFragment?.startsWith("/") == true) uri.rawFragment
            else uri.path + "?" + uri.rawQuery.orEmpty()
        val mode = when (path.substringBefore('?').removePrefix("/m").trimEnd('/')) {
            "/user/home" -> "public"
            "/playlist" -> "playlist"
            else -> return null
        }
        val id = path.substringAfter('?',"").split('&').firstOrNull { it.startsWith("id=") }
            ?.substringAfter('=') ?: return null
        return if (valid(id)) mode to id else null
    }
    fun clean(value: String, fallback: String) = value.take(160).replace(Regex("\\p{Cntrl}"), " ")
        .trim().takeUnless { it.isEmpty() || it == "null" } ?: fallback

    fun listInfo(row: JSONObject, uid: String): JSONObject {
        val own = uid == row.optString("userId", "") && uid.isNotBlank()
        val group = when {
            own && row.optInt("specialType") == 5 -> "liked"
            own -> "created"
            else -> "saved"
        }
        val id = row.optString("id")
        require(valid(id))
        return JSONObject().put("id",id).put("name",clean(row.optString("name"), "未命名歌单"))
            .put("count",row.optInt("trackCount").coerceAtLeast(0)).put("group",group)
    }
    fun identity(data: JSONObject): Pair<String,String>? {
        val profile = data.optJSONObject("profile") ?: return null
        val uid = profile.optString("userId")
        if (!valid(uid)) return null
        return uid to clean(profile.optString("nickname"), "网易云用户")
    }
    fun songs(data: JSONArray): JSONArray {
        val result = JSONArray()
        for (i in 0 until minOf(data.length(), 5000)) {
            val item = data.optJSONObject(i) ?: continue
            val id = item.optString("id")
            val title = clean(item.optString("name"), "")
            if (!valid(id) || title.isEmpty()) continue
            val ar = item.optJSONArray("artists") ?: item.optJSONArray("ar")
            val names = (0 until minOf(ar?.length() ?: 0, 12)).mapNotNull {
                ar?.optJSONObject(it)?.optString("name")
            }.joinToString(" / ")
            val album = item.optJSONObject("album") ?: item.optJSONObject("al")
            result.put(JSONObject().put("id", id).put("title",title).put("artist",clean(names,"未知歌手"))
                .put("album",clean(album?.optString("name").orEmpty(),""))
                .put("duration",item.optLong("duration",item.optLong("dt")).coerceIn(0,86400000)))
        }
        return result
    }
    suspend fun playlists(uid: String, page: suspend (Int) -> JSONObject): JSONObject {
        require(valid(uid))
        val entries = JSONArray()
        val seen = hashSetOf<String>()
        var name = ""
        var offset = 0
        var more = true
        while (more && offset < 3000) {
            val batch = page(offset)
            val rows = batch.getJSONArray("playlist")
            if (rows.length() == 0) { more = false; break }
            val before = entries.length()
            for (i in 0 until rows.length()) {
                val source = rows.optJSONObject(i) ?: continue
                val id = source.optString("id")
                if (!valid(id) || !seen.add(id)) continue
                val row = listInfo(source, uid)
                if (row.getString("group") != "saved" && name.isEmpty())
                    name = clean(source.optJSONObject("creator")?.optString("nickname").orEmpty(),"")
                entries.put(row)
            }
            more = batch.optBoolean("more")
            if (before == entries.length()) break
            offset += rows.length()
        }
        return JSONObject().put("name",name.ifEmpty { "用户 $uid" }).put("lists", entries).put("partial",more)
    }
}
