package app.lume.player;

import android.app.*;
import android.content.*;
import android.media.*;
import android.media.session.*;
import android.net.Uri;
import android.os.*;
import android.widget.Toast;
import java.util.*;
import org.json.*;

public final class Playback extends Service {
    static volatile String snapshot="{}";
    static volatile boolean live=false;
    final Handler timer=new Handler(Looper.getMainLooper());
    final ArrayList<Integer> queue=new ArrayList<>();
    int id=-1,repeat,priority=-1;
    long pending;
    boolean random,playing,ready,resume;
    JSONObject track;
    MediaPlayer player;
    MediaSession session;
    AudioManager manager;
    AudioFocusRequest focus;
    final AudioAttributes audio=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    final BroadcastReceiver unplug=new BroadcastReceiver(){
        public void onReceive(Context c,Intent i){pause();}
    };
    final Runnable tick=new Runnable(){
        public void run(){publish(false);if(playing)timer.postDelayed(this,220);}
    };
    public IBinder onBind(Intent i){return null;}
    public void onCreate(){
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel("play","音乐播放",NotificationManager.IMPORTANCE_LOW));
        manager=getSystemService(AudioManager.class);
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(audio)
            .setOnAudioFocusChangeListener(change->{
                if(change==AudioManager.AUDIOFOCUS_GAIN && resume){resume=false;play();}
                else if(change==AudioManager.AUDIOFOCUS_LOSS_TRANSIENT && playing){pauseInternal();resume=true;}
                else if(change==AudioManager.AUDIOFOCUS_LOSS)pause();
            },timer).build();
        session=new MediaSession(this,"Lume");
        session.setCallback(new MediaSession.Callback(){
            public void onPlay(){play();}
            public void onPause(){pause();}
            public void onStop(){stopSelf();}
            public void onSeekTo(long time){seek(time);}
            public void onSkipToNext(){skip(1,false);}
            public void onSkipToPrevious(){skip(-1,false);}
        });
        session.setSessionActivity(open());session.setActive(true);
        IntentFilter f=new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(unplug,f,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(unplug,f);
        live=true;
    }
    PendingIntent open(){
        return PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
    }
    Notification.Action button(String cmd,int icon){
        PendingIntent p=PendingIntent.getService(this,0,new Intent(this,Playback.class).setAction(cmd),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this,icon),cmd,p).build();
    }
    Notification notification(){
        return new Notification.Builder(this,"play")
            .setSmallIcon(R.drawable.note).setContentIntent(open()).setOnlyAlertOnce(true)
            .setContentTitle(track==null?"Lume":track.optString("title"))
            .setContentText(track==null?"":track.optString("artist"))
            .setOngoing(playing).setShowWhen(false).setCategory(Notification.CATEGORY_TRANSPORT)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
            .addAction(button("prev",android.R.drawable.ic_media_previous))
            .addAction(button(playing?"pause":"resume",playing?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play))
            .addAction(button("next",android.R.drawable.ic_media_next)).build();
    }
    public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null){stopSelf();return START_NOT_STICKY;}
        try{
            String action=intent.getAction();
            if("player".equals(action)){
                JSONObject cmd=new JSONObject(intent.getStringExtra("command"));
                String act=cmd.optString("act");
                JSONArray q=cmd.optJSONArray("queue");
                if(q!=null){
                    queue.clear();
                    for(int k=0;k<q.length();k++)if(q.optInt(k,-1)>=0)queue.add(q.getInt(k));
                    random=cmd.optBoolean("random");repeat=cmd.optInt("repeat");priority=cmd.optInt("priority",-1);
                }
                if("play".equals(act)){
                    int next=cmd.getInt("id");
                    startForeground(101,notification());
                    if(next!=id||player==null||cmd.optBoolean("restart"))load(next,cmd.optLong("ms",0));
                    else {if(cmd.has("ms"))seek(cmd.optLong("ms"));play();}
                }else if("pause".equals(act))pause();
                else if("seek".equals(act))seek(cmd.optLong("ms"));
                else if("stop".equals(act))stopSelf();
            }else if("pause".equals(action))pause();
            else if("resume".equals(action))play();
            else if("prev".equals(action))skip(-1,false);
            else if("next".equals(action))skip(1,false);
        }catch(Exception e){fail();}
        return START_NOT_STICKY;
    }
    void load(int next,long time){
        try{
            dropPlayer();
            id=next;pending=Math.max(0,time);
            track=Library.songs(this).getJSONObject(id);
            playing=true;resume=false;
            session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE,track.optString("title"))
                .putString(MediaMetadata.METADATA_KEY_ARTIST,track.optString("artist"))
                .putString(MediaMetadata.METADATA_KEY_ALBUM,track.optString("album"))
                .putLong(MediaMetadata.METADATA_KEY_DURATION,track.optLong("duration")).build());
            player=new MediaPlayer();
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            player.setAudioAttributes(audio);
            player.setDataSource(this,Uri.parse(track.getString("uri")));
            player.setOnPreparedListener(p->{
                if(p!=player)return;
                ready=true;
                if(pending>0)seek(pending);
                if(playing)play();else publish(true);
            });
            player.setOnErrorListener((p,w,e)->{if(p==player)fail();return true;});
            player.setOnSeekCompleteListener(p->{if(p==player&&ready)publish(true);});
            player.setOnCompletionListener(p->{if(p==player)skip(1,true);});
            publish(true);
            player.prepareAsync();
        }catch(Exception e){fail();}
    }
    void skip(int delta,boolean auto){
        if(queue.isEmpty()||id<0){pause();return;}
        int slot=queue.indexOf(id);
        if(auto&&repeat==2){load(id,0);return;}
        if(delta>0&&priority>=0&&queue.contains(priority)){int n=priority;priority=-1;load(n,0);return;}
        if(random&&queue.size()>1)delta=1+new Random().nextInt(queue.size()-1);
        else if(auto&&repeat==0&&!random&&slot==queue.size()-1){pause();seek(0);return;}
        load(queue.get(Math.floorMod(slot+delta,queue.size())),0);
    }
    void play(){
        if(player==null)return;
        try{
            startForeground(101,notification());
            if(manager.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){pause();return;}
            playing=true;resume=false;
            if(ready)player.start();
            timer.removeCallbacks(tick);timer.post(tick);publish(true);
        }catch(Exception e){fail();}
    }
    void seek(long ms){
        pending=Math.max(0,ms);
        if(ready&&player!=null)player.seekTo(pending,MediaPlayer.SEEK_CLOSEST);
        publish(true);
    }
    void pauseInternal(){
        if(ready&&player!=null&&player.isPlaying())player.pause();
        playing=false;timer.removeCallbacks(tick);publish(true);
        stopForeground(STOP_FOREGROUND_DETACH);
    }
    void pause(){resume=false;pauseInternal();manager.abandonAudioFocusRequest(focus);}
    void publish(boolean update){
        if(id<0||track==null)return;
        long time=ready&&player!=null?player.getCurrentPosition():pending;
        snapshot="{\"id\":"+id+",\"ms\":"+time+",\"playing\":"+playing+"}";
        if(!update)return;
        long flags=PlaybackState.ACTION_SEEK_TO|PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_PREVIOUS|
            PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_STOP|PlaybackState.ACTION_PLAY_PAUSE;
        session.setPlaybackState(new PlaybackState.Builder().setActions(flags)
          .setState(!ready?PlaybackState.STATE_BUFFERING:playing?PlaybackState.STATE_PLAYING:PlaybackState.STATE_PAUSED,time,playing?1f:0f).build());
        Notification n=notification();
        if(playing)startForeground(101,n);else getSystemService(NotificationManager.class).notify(101,n);
    }
    void fail(){
        playing=false;dropPlayer();
        Toast.makeText(this,"无法播放，请检查文件权限或音频格式",Toast.LENGTH_SHORT).show();
        stopSelf();
    }
    void dropPlayer(){
        timer.removeCallbacks(tick);ready=false;
        if(player!=null){player.release();player=null;}
    }
    public void onDestroy(){
        live=false;snapshot="{}";dropPlayer();unregisterReceiver(unplug);
        manager.abandonAudioFocusRequest(focus);session.release();
        getSystemService(NotificationManager.class).cancel(101);super.onDestroy();
    }
}
