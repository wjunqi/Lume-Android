package app.lume.player;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// Fixed, read-only text endpoints. No user-supplied URLs, cookies, playback links
// or account credentials are accepted by this bridge.
final class Catalog {
    private static final String API="https://music.163.com/api/";
    private final MainActivity host;
    private final ExecutorService pool=Executors.newFixedThreadPool(3);
    private final Map<String,Integer> latest=new ConcurrentHashMap<>();
    private volatile boolean closed;
    private static final String DIRECTORY="lyricDirectory";

    Catalog(MainActivity host){this.host=host;}
    void close(){closed=true;latest.clear();pool.shutdownNow();}
    boolean hasFolder(){return Library.prefs(host).contains(DIRECTORY);}
    void folder(Uri uri){
        SharedPreferences p=Library.prefs(host);
        String before=p.getString(DIRECTORY,"");
        try{
            if(uri!=null){
                if(!"content".equals(uri.getScheme())||!DocumentsContract.isTreeUri(uri))throw new IllegalArgumentException();
                host.getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                p.edit().putString(DIRECTORY,uri.toString()).apply();
            }else p.edit().remove(DIRECTORY).apply();
            if(!before.isEmpty()&&(uri==null||!uri.toString().equals(before))){
                try{host.getContentResolver().releasePersistableUriPermission(Uri.parse(before),Intent.FLAG_GRANT_READ_URI_PERMISSION);}
                catch(RuntimeException ignored){}
            }
            host.emit("lumeFolder",Boolean.toString(uri!=null));
        }catch(RuntimeException e){host.toast("此目录无法持续读取，请选择本机歌词文件夹");}
    }
    private static String normalize(String s){
        return Normalizer.normalize(s,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).replaceAll("[\\p{Z}\\s._·–—-]","");
    }
    private JSONObject local(String title,String artist) throws Exception {
        String path=Library.prefs(host).getString(DIRECTORY,null);
        if(path==null)return new JSONObject();
        Uri tree=Uri.parse(path);
        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
        String t=normalize(title),a=normalize(artist);
        if(t.isEmpty())return new JSONObject();
        Uri chosen=null;
        int best=0;
        try(Cursor cursor=host.getContentResolver().query(children,new String[]{Document.COLUMN_DISPLAY_NAME,Document.COLUMN_DOCUMENT_ID},null,null,null)){
            if(cursor==null)throw new IOException();
            while(cursor.moveToNext()&&!closed){
                String file=cursor.getString(0);
                if(file==null||!file.toLowerCase(Locale.ROOT).endsWith(".lrc"))continue;
                String n=normalize(file.substring(0,file.length()-4));
                int score=n.equals(t)?1:n.equals(a+t)||n.equals(t+a)?2:0;
                if(score==0||score<best)continue;
                chosen=score==best?null:DocumentsContract.buildDocumentUriUsingTree(tree,cursor.getString(1));
                best=score;
            }
        }
        if(chosen==null)return new JSONObject();
        return new JSONObject().put("text",Library.readLyrics(host,chosen));
    }
    private static String read(String url,int limit) throws IOException {
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        try{
            c.setConnectTimeout(5500);c.setReadTimeout(7000);c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("User-Agent","Lume/0.3.0 (https://github.com/wjunqi/Lume-Android)");
            if(c.getResponseCode()!=200)throw new IOException();
            try(InputStream in=c.getInputStream();ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                byte[] block=new byte[8192];
                int n;
                while((n=in.read(block))!=-1){
                    if(buf.size()+n>limit||Thread.currentThread().isInterrupted())throw new IOException();
                    buf.write(block,0,n);
                }
                return new String(buf.toByteArray(),StandardCharsets.UTF_8);
            }
        }finally{c.disconnect();}
    }
    private static JSONObject netease(String path,int limit) throws Exception{
        JSONObject response=new JSONObject(read(API+path,limit));
        if(response.optInt("code")!=200)throw new IOException();
        return response;
    }
    private static JSONArray tracks(JSONArray data) throws JSONException {
        JSONArray list=new JSONArray();
        if(data==null)return list;
        for(int i=0;i<Math.min(data.length(),120);i++){
            JSONObject row=data.optJSONObject(i);
            if(row==null||row.optLong("id")<=0||row.optString("name").isEmpty())continue;
            JSONArray artists=row.optJSONArray("artists");
            StringBuilder names=new StringBuilder();
            if(artists!=null)for(int j=0;j<artists.length();j++){
                JSONObject artist=artists.optJSONObject(j);
                if(artist==null)continue;
                if(names.length()!=0)names.append(" / ");
                names.append(artist.optString("name"));
            }
            JSONObject album=row.optJSONObject("album");
            list.put(new JSONObject().put("id",row.getString("id"))
                .put("title",Library.clip(row.optString("name"),"未知歌曲"))
                .put("artist",Library.clip(names.toString(),"未知歌手"))
                .put("album",album==null?"":Library.clip(album.optString("name"),""))
                .put("duration",Math.max(row.optLong("duration"),0)));
        }
        return list;
    }
    private Object request(String kind,JSONObject params)throws Exception{
        String q=Library.clip(params.optString("title"),""),artist=Library.clip(params.optString("artist"),"");
        switch(kind){
            case "search":case "match":
                if(q.isEmpty())return new JSONArray();
                JSONObject search=netease("search/get/web?s="+Uri.encode(q)+"&type=1&limit=25&offset=0",1048576);
                return tracks(search.getJSONObject("result").optJSONArray("songs"));
            case "chart":
                return tracks(netease("playlist/detail?id=19723756",3145728).getJSONObject("result").getJSONArray("tracks"));
            case "folder":return local(q,artist);
            case "words":
                String id=params.optString("id");
                if(!id.matches("[1-9][0-9]{0,17}"))throw new IOException();
                JSONObject r=netease("song/lyric?id="+id+"&lv=1",1048576);
                JSONObject lrc=r.optJSONObject("lrc");
                String text=lrc==null?"":lrc.optString("lyric","");
                if(text.length()>131072)throw new IOException();
                return new JSONObject().put("text",text).put("instrumental",r.optBoolean("nolyric"));
            case "lrclib":
                if(q.isEmpty()||artist.isEmpty())return new JSONArray();
                String url="https://lrclib.net/api/search?track_name="+Uri.encode(q)+"&artist_name="+Uri.encode(artist);
                JSONArray rows=new JSONArray(read(url,2097152)),out=new JSONArray();
                int total=0;
                for(int i=0;i<Math.min(20,rows.length());i++){
                    JSONObject item=rows.getJSONObject(i);
                    String sync=item.isNull("syncedLyrics")?"":item.optString("syncedLyrics");
                    String plain=item.isNull("plainLyrics")?"":item.optString("plainLyrics");
                    String value=sync.isEmpty()?plain:sync;
                    if(value.isEmpty()||value.length()>131072||total+value.length()>262144)continue;
                    total+=value.length();
                    out.put(new JSONObject().put("title",item.optString("trackName")).put("artist",item.optString("artistName"))
                        .put("duration",Math.round(item.optDouble("duration",0)*1000)).put("album",item.optString("albumName"))
                        .put("text",value).put("timed",!sync.isEmpty()));
                }
                return out;
            default:throw new IOException();
        }
    }
    void query(int nonce,String kind,String payload){
        if(closed||kind==null||payload==null||payload.length()>2048||!kind.matches("search|chart|match|words|lrclib|folder"))return;
        latest.put(kind,nonce);
        pool.execute(()->{
            if(!Objects.equals(latest.get(kind),nonce))return;
            Object response;
            try{response=request(kind,new JSONObject(payload));}
            catch(Exception ignored){response=JSONObject.NULL;}
            final String result=nonce+","+response;
            host.runOnUiThread(()->{
                if(!closed&&Objects.equals(latest.get(kind),nonce))host.emit("lumeResult",result);
            });
        });
    }
}
