package app.lume.player;

import android.content.*;
import android.content.pm.*;
import android.media.browse.MediaBrowser;
import android.media.MediaDescription;
import android.media.session.*;
import android.os.*;
import android.service.media.MediaBrowserService;
import java.util.*;
import org.json.*;

// Stay within the official package and let every service decide whether to
// accept this application as a client. A token never leaves the Android side.
final class DirectMedia {
    interface Result { void changed(MediaController value,String status); }
    private final MainActivity host;
    private final Result listener;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ArrayDeque<ComponentName> choices=new ArrayDeque<>();
    private MediaBrowser browser;
    private JSONArray daily=new JSONArray();
    private final Set<String> playable=new HashSet<>(),visited=new HashSet<>();
    private int generation;
    private Runnable deadline;
    private final String name;
    DirectMedia(MainActivity host,String name,Result listener){
        this.host=host;this.name=name;this.listener=listener;
    }
    void close(){
        ++generation;
        choices.clear();
        daily=new JSONArray();playable.clear();visited.clear();
        release();
    }
    private void release(){
        if(deadline!=null)main.removeCallbacks(deadline);
        deadline=null;
        MediaBrowser old=browser;browser=null;
        if(old!=null)try{old.disconnect();}catch(RuntimeException ignored){}
    }
    void connect(){
        close();
        boolean restricted=false;
        try{
            Intent i=new Intent(MediaBrowserService.SERVICE_INTERFACE).setPackage(name);
            for(ResolveInfo match:host.getPackageManager().queryIntentServices(i,0)){
                ServiceInfo s=match.serviceInfo;
                if(s==null||!name.equals(s.packageName)||!s.enabled||!s.exported)continue;
                if(s.permission!=null&&!s.permission.isEmpty()&&host.checkSelfPermission(s.permission)!=PackageManager.PERMISSION_GRANTED){
                    restricted=true;continue;
                }
                ComponentName target=new ComponentName(name,s.name);
                if(!choices.contains(target))choices.add(target);
            }
        }catch(RuntimeException ignored){restricted=true;}
        next(restricted?"denied":"unavailable");
    }
    boolean contains(String id){return playable.contains(id);}
    void sendDaily(){host.emit("lumeServiceDaily",daily.toString());}
    private void browse(String parent,int depth,boolean recommendation,int attempt){
        if(attempt!=generation||parent==null||!visited.add(parent)||visited.size()>8)return;
        try{
            browser.subscribe(parent,new MediaBrowser.SubscriptionCallback(){
                @Override public void onChildrenLoaded(String id,List<MediaBrowser.MediaItem> items){
                    if(attempt!=generation||items==null)return;
                    JSONArray rows=new JSONArray();
                    Set<String> ids=new HashSet<>();
                    for(MediaBrowser.MediaItem entry:items){
                        if(entry==null||entry.getMediaId()==null)continue;
                        MediaDescription m=entry.getDescription();
                        String title=Library.clip(Objects.toString(m.getTitle(),""),"");
                        String key=entry.getMediaId();
                        if(entry.isBrowsable()&&depth<3){
                            boolean match=title.matches(".*(每日推荐|每日歌曲推荐|每日推荐歌曲|今日推荐|每日30首|Daily Recommendations).*");
                            if(match||depth<2&&title.matches(".*(我的音乐|发现|个性推荐|推荐|首页|音乐馆).*"))
                                browse(key,depth+1,match,attempt);
                        }
                        if(!recommendation||!entry.isPlayable()||title.isEmpty()||key.length()>512||!ids.add(key))continue;
                        try{
                            rows.put(new JSONObject().put("id",key).put("service",true).put("title",title)
                                .put("artist",Library.clip(Objects.toString(m.getSubtitle(),""),"网易云音乐")));
                        }catch(JSONException ignored){}
                        if(rows.length()>=100)break;
                    }
                    if(recommendation){
                        daily=rows;playable.clear();playable.addAll(ids);sendDaily();
                    }
                }
            });
        }catch(RuntimeException ignored){}
    }
    private void next(String error){
        final int attempt=++generation;
        release();
        ComponentName to=choices.poll();
        if(to==null){listener.changed(null,error);return;}
        try{
            browser=new MediaBrowser(host,to,new MediaBrowser.ConnectionCallback(){
                @Override public void onConnected(){
                    if(attempt!=generation||browser==null)return;
                    if(deadline!=null)main.removeCallbacks(deadline);
                    deadline=null;
                    try{
                        MediaController control=new MediaController(host,browser.getSessionToken());
                        if(!name.equals(control.getPackageName())){next("denied");return;}
                        listener.changed(control,"connected");
                        browse(browser.getRoot(),0,false,attempt);
                    }catch(RuntimeException e){next("denied");}
                }
                @Override public void onConnectionFailed(){if(attempt==generation)next("denied");}
                @Override public void onConnectionSuspended(){if(attempt==generation)next("disconnected");}
            },null);
            deadline=()->{if(attempt==generation)next("timeout");};
            main.postDelayed(deadline,3500);
            browser.connect();
        }catch(RuntimeException e){next("denied");}
    }
}
