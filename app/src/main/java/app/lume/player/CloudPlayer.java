package app.lume.player;

import android.app.*;
import android.content.*;
import android.graphics.Bitmap;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.session.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import java.io.ByteArrayOutputStream;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// App-linked playback stays separate from the optional read-only library session.
final class CloudPlayer {
    private static final String PACKAGE="com.netease.cloudmusic";
    private final MainActivity host;
    private final ComponentName access;
    private final MediaSessionManager manager;
    private final DirectMedia direct;
    private MediaController primary,legacy;
    private String service="idle",route="none";
    private String sharedWords;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService encoder=Executors.newSingleThreadExecutor();
    private final Runnable changed=this::reconnect;
    private final MediaSessionManager.OnActiveSessionsChangedListener sessions=this::choose;
    private final MediaController.Callback callback=new MediaController.Callback(){
        @Override public void onMetadataChanged(MediaMetadata value){metadata(value);publish();}
        @Override public void onPlaybackStateChanged(PlaybackState value){state=value;publish();}
        @Override public void onQueueChanged(List<MediaSession.QueueItem> items){host.emit("lumeQueueChanged","");}
        @Override public void onSessionDestroyed(){
            if(controller==null)return;
            if(primary!=null&&controller.getSessionToken().equals(primary.getSessionToken())){
                primary=null;service="disconnected";direct.close();
            }
            if(legacy!=null&&controller.getSessionToken().equals(legacy.getSessionToken()))legacy=null;
            select();
        }
    };
    private MediaController controller;
    private PlaybackState state;
    private MediaMetadata meta;
    private volatile int generation;
    private volatile Picture picture;
    private boolean subscribed,visible,enabled,granted,installed;
    private String key;
    private static final class Picture{
        final String path;
        final byte[] bytes;
        Picture(int serial,byte[] data){path="/cloud/"+serial;bytes=data;}
    }

    CloudPlayer(MainActivity activity){
        host=activity;
        access=new ComponentName(activity,SessionAccess.class);
        manager=host.getSystemService(MediaSessionManager.class);
        direct=new DirectMedia(host,PACKAGE,(value,status)->{
            if(!visible||!enabled)return;
            primary=value;service=status;select();
        });
        enabled=Library.prefs(host).getBoolean("followCloud",false);
    }
    void resume(){
        visible=true;
        SessionAccess.changed=changed;
        reconnect();
    }
    void pause(){
        visible=false;
        if(SessionAccess.changed==changed)SessionAccess.changed=null;
        unsubscribe();
    }
    void destroy(){pause();encoder.shutdownNow();}
    private boolean allowed(){
        try{
            if(Build.VERSION.SDK_INT>=27)
                return host.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(access);
            String list=Settings.Secure.getString(host.getContentResolver(),"enabled_notification_listeners");
            if(list!=null)for(String name:list.split(":"))
                if(access.equals(ComponentName.unflattenFromString(name)))return true;
        }catch(RuntimeException ignored){}
        return false;
    }
    private void unsubscribe(){
        if(subscribed)try{manager.removeOnActiveSessionsChangedListener(sessions);}catch(RuntimeException ignored){}
        direct.close();
        primary=null;legacy=null;service="idle";route="none";
        subscribed=false;attach(null);
    }
    private void reconnect(){
        if(!visible)return;
        unsubscribe();
        installed=host.getPackageManager().getLaunchIntentForPackage(PACKAGE)!=null;
        granted=allowed();
        if(enabled)service="trying";
        if(enabled&&granted&&manager!=null){
            try{
                manager.addOnActiveSessionsChangedListener(sessions,access,main);
                subscribed=true;
                choose(manager.getActiveSessions(access));
            }catch(RuntimeException ignored){unsubscribe();granted=false;}
        }
        if(enabled)direct.connect();
        publish();
    }
    private void choose(List<MediaController> active){
        if(!visible||!subscribed)return;
        MediaController found=null;
        if(active!=null)for(MediaController candidate:active){
            if(!PACKAGE.equals(candidate.getPackageName()))continue;
            if(found==null)found=candidate;
            PlaybackState s=candidate.getPlaybackState();
            if(s!=null&&s.getState()==PlaybackState.STATE_PLAYING){found=candidate;break;}
        }
        legacy=found;
        select();
    }
    private void select(){
        MediaController use=primary;
        if(legacy!=null){
            PlaybackState alt=legacy.getPlaybackState(),current=use==null?null:use.getPlaybackState();
            if(current==null||use.getMetadata()==null||
               (alt!=null&&alt.getState()==PlaybackState.STATE_PLAYING&&current.getState()!=PlaybackState.STATE_PLAYING))use=legacy;
        }
        route=use==null?"none":use==primary?"direct":"notification";
        if(controller!=use)attach(use);
        publish();
    }
    private void attach(MediaController value){
        if(controller!=null)try{controller.unregisterCallback(callback);}catch(RuntimeException ignored){}
        controller=value;
        if(value==null){
            state=null;meta=null;key=null;picture=null;sharedWords=null;generation++;
            return;
        }
        value.registerCallback(callback,main);
        state=value.getPlaybackState();
        metadata(value.getMetadata());
    }
    private String text(String name,String fallback){
        return Library.clip(meta.getString(name),fallback);
    }
    String trackKey(){return key;}
    byte[] image(String path){
        Picture p=picture;
        return p!=null&&p.path.equals(path)?p.bytes:null;
    }
    private void metadata(MediaMetadata next){
        meta=next;
        sharedWords=null;
        final int serial=++generation;
        if(next==null){key=null;picture=null;return;}
        String name=text(MediaMetadata.METADATA_KEY_TITLE,text(MediaMetadata.METADATA_KEY_DISPLAY_TITLE,""));
        if(name.isEmpty()){key=null;picture=null;return;}
        String newKey=new JSONArray().put(name).put(text(MediaMetadata.METADATA_KEY_ARTIST,""))
            .put(text(MediaMetadata.METADATA_KEY_ALBUM,"")).toString();
        if(!newKey.equals(key))picture=null;
        key=newKey;
        // Only explicit text fields supplied by the owner of this track.
        for(String field:next.keySet()){
            if(!field.toLowerCase(Locale.ROOT).matches("(.+[._/])?(synced_?)?(lrc|lyrics?)"))continue;
            try{
                CharSequence words=next.getText(field);
                if(words!=null&&words.length()>0&&words.length()<=131072){
                    sharedWords=words.toString();
                    if(sharedWords.contains("["))break;
                }
            }catch(RuntimeException ignored){}
        }
        Bitmap art=next.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if(art==null)art=next.getBitmap(MediaMetadata.METADATA_KEY_ART);
        if(art==null)art=next.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
        if(art==null||encoder.isShutdown())return;
        final Bitmap bitmap=art;
        encoder.execute(()->{
            if(serial!=generation)return;
            try{
                int w=bitmap.getWidth(),h=bitmap.getHeight();
                float f=Math.min(1f,768f/Math.max(w,h));
                Bitmap scaled=Bitmap.createScaledBitmap(bitmap,Math.max(1,Math.round(f*w)),Math.max(1,Math.round(f*h)),true);
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                if(!scaled.compress(Bitmap.CompressFormat.JPEG,88,out))return;
                Picture ready=new Picture(serial,out.toByteArray());
                main.post(()->{if(serial==generation&&visible){picture=ready;publish();}});
            }catch(RuntimeException|OutOfMemoryError ignored){}
        });
    }
    void publish(){
        if(!visible)return;
        try{
            JSONObject result=new JSONObject().put("enabled",enabled).put("granted",granted).put("installed",installed)
                .put("service",service).put("route",route);
            if(controller!=null&&meta!=null&&state!=null&&key!=null){
                long duration=meta.getLong(MediaMetadata.METADATA_KEY_DURATION);
                boolean playing=state.getState()==PlaybackState.STATE_PLAYING;
                float speed=playing?state.getPlaybackSpeed():0;
                long ms=state.getPosition(),updated=state.getLastPositionUpdateTime();
                if(ms>=0&&updated>0&&playing)ms+=Math.round(Math.max(0,SystemClock.elapsedRealtime()-updated)*speed);
                JSONObject item=new JSONObject().put("key",key)
                    .put("title",text(MediaMetadata.METADATA_KEY_TITLE,text(MediaMetadata.METADATA_KEY_DISPLAY_TITLE,"网易云音乐")))
                    .put("artist",text(MediaMetadata.METADATA_KEY_ARTIST,text(MediaMetadata.METADATA_KEY_ALBUM_ARTIST,"网易云音乐")))
                    .put("album",text(MediaMetadata.METADATA_KEY_ALBUM,"网易云音乐"))
                    .put("duration",Math.max(0,duration)).put("ms",Math.max(0,ms))
                    .put("playing",playing).put("speed",ms<0?0:speed)
                    .put("seekable",duration>0&&(state.getActions()&PlaybackState.ACTION_SEEK_TO)!=0);
                if(picture!=null)item.put("cover",picture.path);
                if(sharedWords!=null)item.put("shared",sharedWords);
                result.put("track",item);
            }
            host.emit("lumeCloud",result.toString());
        }catch(JSONException ignored){}
    }
    // Queue access is optional. Fetch on demand rather than on every playback update.
    private void queue(String jump){
        List<MediaSession.QueueItem> items=controller.getQueue();
        boolean selectable=state!=null&&(state.getActions()&PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM)!=0;
        JSONArray list=new JSONArray();
        try{
            if(items!=null)for(MediaSession.QueueItem item:items){
                if(item==null||item.getQueueId()==MediaSession.QueueItem.UNKNOWN_ID)continue;
                String id=Long.toString(item.getQueueId());
                if(jump!=null){
                    if(selectable&&jump.equals(id)){
                        controller.getTransportControls().skipToQueueItem(item.getQueueId());
                        return;
                    }
                    continue;
                }
                MediaDescription m=item.getDescription();
                if(m==null)continue;
                list.put(new JSONObject().put("id",id)
                    .put("title",Library.clip(Objects.toString(m.getTitle(),""),"未知歌曲"))
                    .put("artist",Library.clip(Objects.toString(m.getSubtitle(),""),"网易云音乐")));
                if(list.length()>=200)break;
            }
            if(jump!=null){host.toast("队列已变化，请重新打开");return;}
            host.emit("lumeQueue",new JSONObject().put("items",list).put("selectable",selectable)
                .put("active",state==null?"":Long.toString(state.getActiveQueueItemId())).toString());
        }catch(JSONException ignored){}
    }
    private void settings(){
        if(Build.VERSION.SDK_INT>=30)try{
            host.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,access.flattenToString()));
            return;
        }catch(RuntimeException ignored){}
        host.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }
    private void official(){
        Intent app=host.getPackageManager().getLaunchIntentForPackage(PACKAGE);
        if(app==null){host.toast("请先安装网易云音乐 App");return;}
        host.startActivity(app);
    }
    private boolean canControl(){return controller!=null&&enabled&&("direct".equals(route)||allowed());}
    private void playChoice(String json,boolean open){
        try{
            JSONObject row=new JSONObject(json);
            String id=row.getString("id");
            if(!id.matches("[1-9][0-9]{0,17}"))return;
            Uri page=Uri.parse("https://music.163.com/song?id="+id);
            if(!open&&canControl()&&state!=null){
                long flags=state.getActions();
                MediaController.TransportControls controls=controller.getTransportControls();
                if((flags&PlaybackState.ACTION_PLAY_FROM_URI)!=0){controls.playFromUri(page,null);return;}
                if((flags&PlaybackState.ACTION_PLAY_FROM_SEARCH)!=0){
                    controls.playFromSearch(Library.clip(row.optString("title"),"")+" "+Library.clip(row.optString("artist"),""),null);
                    return;
                }
            }
            for(Uri uri:new Uri[]{Uri.parse("orpheus://song/"+id),page}){
                try{host.startActivity(new Intent(Intent.ACTION_VIEW,uri).setPackage(PACKAGE));return;}
                catch(ActivityNotFoundException|SecurityException ignored){}
            }
            host.toast("网易云 App 无法打开此歌曲，请检查是否已安装");
        }catch(JSONException ignored){}
    }
    void action(String action,String value){
        if(!visible)return;
        try{
            switch(action){
                case "link":case "unlink":
                    enabled=action.equals("link");
                    Library.prefs(host).edit().putBoolean("followCloud",enabled).apply();
                    reconnect();
                    return;
                case "permissions":settings();return;
                case "official":official();return;
                case "choice":case "openSong":playChoice(value,action.equals("openSong"));return;
                case "daily":direct.sendDaily();return;
                case "serviceSong":
                    if(enabled&&primary!=null&&direct.contains(value))primary.getTransportControls().playFromMediaId(value,null);
                    else host.toast("媒体服务已断开，请重新连接");
                    return;
            }
            if(!canControl()){reconnect();return;}
            MediaController.TransportControls controls=controller.getTransportControls();
            switch(action){
                case "queue":
                    try{queue(null);}catch(RuntimeException e){host.emit("lumeQueue","{\"items\":[]}");}
                    break;
                case "jump":queue(value);break;
                case "play":controls.play();break;
                case "pause":controls.pause();break;
                case "prev":controls.skipToPrevious();break;
                case "next":controls.skipToNext();break;
                case "seek":
                    if(state!=null&&(state.getActions()&PlaybackState.ACTION_SEEK_TO)!=0)
                        controls.seekTo(Math.max(0,Long.parseLong(value)));
                    else host.toast("当前网易云会话不支持拖动进度");
                    break;
            }
        }catch(RuntimeException e){host.toast("暂时无法完成，请在网易云音乐中操作");}
    }
}
