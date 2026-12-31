package app.lume.player;

import android.content.*;
import android.net.Uri;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.media.MediaMetadataRetriever;
import android.graphics.*;
import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class Library {
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("library-v1", Context.MODE_PRIVATE);
    }
    static JSONArray songs(Context c) {
        try {return new JSONArray(prefs(c).getString("tracks","[]"));}
        catch (JSONException e) {return new JSONArray();}
    }
    static String display(Context c) {
        JSONArray tracks=songs(c);
        for(int i=0;i<tracks.length();i++)tracks.optJSONObject(i).remove("uri");
        return tracks.toString();
    }
    static String clip(String text, String empty) {
        if(text==null || text.trim().isEmpty())return empty;
        text=text.replaceAll("[\\p{Cntrl}]"," ").trim();
        return text.substring(0,Math.min(text.length(),160));
    }
    static String name(Context c, Uri uri) {
        try (Cursor r=c.getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(r!=null&&r.moveToFirst())return clip(r.getString(0),"本地歌曲");
        } catch(Exception ignored) {}
        return "本地歌曲";
    }
    static File artwork(Context c,int id) {return new File(c.getFilesDir(),"album"+id+".jpg");}
    private static boolean cover(Context c,MediaMetadataRetriever reader,int id) {
        try {
            byte[] image=reader.getEmbeddedPicture();
            if(image==null||image.length>20*1024*1024)return false;
            BitmapFactory.Options o=new BitmapFactory.Options();
            o.inJustDecodeBounds=true; BitmapFactory.decodeByteArray(image,0,image.length,o);
            o.inJustDecodeBounds=false;o.inSampleSize=1;
            while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>1200)o.inSampleSize*=2;
            Bitmap b=BitmapFactory.decodeByteArray(image,0,image.length,o);
            if(b==null)return false;
            try(FileOutputStream out=new FileOutputStream(artwork(c,id))){
                return b.compress(Bitmap.CompressFormat.JPEG,88,out);
            }finally{b.recycle();}
        }catch(Exception | OutOfMemoryError ignored){return false;}
    }
    static int add(Context c, ArrayList<Uri> list) {
        JSONArray tracks=songs(c);
        Set<String> seen=new HashSet<>();
        for(int i=0;i<tracks.length();i++)seen.add(tracks.optJSONObject(i).optString("uri"));
        int old=tracks.length();
        ContentResolver resolver=c.getContentResolver();
        for(Uri uri:list) {
            if(uri==null || !"content".equals(uri.getScheme()) || seen.contains(uri.toString()))continue;
            MediaMetadataRetriever reader=new MediaMetadataRetriever();
            try {
                reader.setDataSource(c,uri);
                String duration=reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                if(duration==null||Long.parseLong(duration)<1||!"yes".equals(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO)))continue;
                resolver.takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                JSONObject row=new JSONObject();
                row.put("uri",uri.toString());
                row.put("title",clip(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE),name(c,uri).replaceFirst("\\.[^.]+$","")));
                row.put("artist",clip(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST),"未知歌手"));
                row.put("album",clip(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM),"本地音乐"));
                row.put("duration",Long.parseLong(duration));
                row.put("cover",cover(c,reader,tracks.length()));
                tracks.put(row);seen.add(uri.toString());
            }catch(Exception ignored){}finally{try{reader.release();}catch(Exception ignored){}}
        }
        if(tracks.length()!=old)prefs(c).edit().putString("tracks",tracks.toString()).commit();
        return tracks.length()-old;
    }
    static String readLyrics(Context c,Uri u) throws IOException {
        if(u==null||!"content".equals(u.getScheme()))throw new IOException();
        try(InputStream stream=c.getContentResolver().openInputStream(u);
            ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] bytes=new byte[4096];int count;
            if(stream==null)throw new IOException();
            while((count=stream.read(bytes))!=-1){
                if(out.size()+count>262144)throw new IOException("Too large");
                out.write(bytes,0,count);
            }
            String text=new String(out.toByteArray(),StandardCharsets.UTF_8);
            if(text.indexOf('\ufffd')!=-1)text=new String(out.toByteArray(),"GB18030");
            return text;
        }
    }
}
