package app.lume.player

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import kotlinx.coroutines.runBlocking

class ShelfTest {
    @Test fun idsAndLinks() {
        assertEquals("public" to "128", ShelfData.target(" 128 "))
        assertEquals("public" to "2", ShelfData.target("https://music.163.com/#/user/home?id=2"))
        assertEquals("playlist" to "19000000001", ShelfData.target("分享 https://y.music.163.com/m/playlist?id=19000000001&user=1"))
        for (s in listOf("0","", "1&token=3", "https://music.163.com.attacker.test/playlist?id=1",
                          "https://music.163.com/song?id=1", "javascript:alert(1)")) assertNull(ShelfData.target(s))
    }
    @Test fun loginRequiresProfile() {
        assertNull(ShelfData.identity(JSONObject("""{"code":200,"account":null,"profile":null}""")))
        assertEquals("3" to "Test",ShelfData.identity(JSONObject("""{"code":200,"profile":{"userId":3,"nickname":"Test"}}""")))
    }
    @Test fun offsetAndOwnership() = runBlocking {
        val offsets = mutableListOf<Int>()
        val result = ShelfData.playlists("1") { offset ->
            offsets += offset
            if (offset == 0) JSONObject("""{"more":true,"playlist":[{"id":13,"userId":2,"specialType":5},{"id":15,"userId":1}]}""")
            else JSONObject("""{"more":false,"playlist":[{"id":15,"userId":1},{"id":20000000001,"userId":1,"specialType":5}]}""")
        }
        assertEquals(listOf(0,2), offsets)
        val rows = result.getJSONArray("lists")
        assertEquals(3,rows.length())
        assertEquals("saved",rows.getJSONObject(0).getString("group"))
        assertEquals("created",rows.getJSONObject(1).getString("group"))
        assertEquals("liked",rows.getJSONObject(2).getString("group"))
        assertEquals("20000000001",rows.getJSONObject(2).getString("id"))
    }
    @Test fun neverLoopOnRepeatedPage() = runBlocking {
        var calls=0
        val result=ShelfData.playlists("3") {
            require(++calls<=2)
            JSONObject("""{"more":true,"playlist":[{"id":1,"userId":3}]}""")
        }
        assertTrue(result.getBoolean("partial"))
        assertEquals(2,calls)
    }
    @Test fun retainOrderAndProjectMetadataOnly() {
        val row=JSONObject("""{"id":105,"name":"A","duration":10001,"artists":[{"name":"V"}],"album":{"name":"B"},"url":"discard"}""")
        val alt=JSONObject("""{"id":106,"name":"C","dt":12345,"ar":[{"name":"W"}],"al":{"name":"D"}}""")
        val result=ShelfData.songs(JSONArray().apply { repeat(155) { put(if(it==2) alt else row) } })
        assertEquals(155,result.length())
        assertFalse(result.getJSONObject(0).has("url"))
        assertEquals("W",result.getJSONObject(2).getString("artist"))
        assertEquals("D",result.getJSONObject(2).getString("album"))
        assertEquals(12345L,result.getJSONObject(2).getLong("duration"))
    }
    // Optional smoke test, limited to public playlist metadata. Never signs in or requests audio.
    @Test fun publicCatalog() = runBlocking {
        org.junit.Assume.assumeTrue(System.getenv("LUME_CATALOG_CHECK") == "1")
        val batch = Catalog.netease("user/playlist?uid=1&limit=6&offset=0",1048576)
        val compact = ShelfData.playlists("1") { batch.put("more",false) }
        assertTrue(compact.getJSONArray("lists").length()>0)
        val raw = Catalog.netease("playlist/detail?id=3778678",8*1024*1024).getJSONObject("result")
        val songs = ShelfData.songs(raw.getJSONArray("tracks"))
        assertTrue(songs.length()>120)
        assertFalse(songs.toString().contains("http"))
    }
}
