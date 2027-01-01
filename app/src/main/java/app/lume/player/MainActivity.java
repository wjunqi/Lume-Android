package app.lume.player;

import android.app.Activity;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    static final String START="https://lume.invalid/index.html";
    private WebView web;
    private FrameLayout frame;
    private boolean importing,ready;
    private DisplayMode display;
    private CloudPlayer cloud;
    private Catalog catalog;
    private CloudShelf shelf;
    private int lyricId;
    private String lyricKey;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(state!=null){lyricId=state.getInt("lyricId",0);lyricKey=state.getString("lyricKey");}
        frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(244,249,253));
        web=new WebView(this);
        frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        display=new DisplayMode(this,frame);
        cloud=new CloudPlayer(this);
        catalog=new Catalog(this);
        shelf=new CloudShelf(this);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        // Serve only this package's assets and cover thumbnails. No network fallback.
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                String path=u.getPath();
                if("https".equals(u.getScheme())&&"lume.invalid".equals(u.getAuthority())&&path!=null){
                    try{
                        if(path.equals("/googlesansflex.ttf")||path.equals("/notosanssc.ttf")||path.equals("/chillround.ttf")){
                            int font=path.equals("/googlesansflex.ttf")?R.font.googlesansflex:
                                path.equals("/chillround.ttf")?R.font.chillround:R.font.notosanssc;
                            return new WebResourceResponse("font/ttf",null,getResources().openRawResource(font));
                        }
                        if(path.matches("/[a-z]+\\.(html|js|css|png)")){
                            String mime=path.endsWith(".png")?"image/png":path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":"text/html";
                            return new WebResourceResponse(mime,mime.startsWith("image")?null:"UTF-8",getAssets().open(path.substring(1)));
                        }
                        if(path.matches("/cloud/[0-9]+")){
                            byte[] jpeg=cloud.image(path);
                            if(jpeg!=null)return new WebResourceResponse("image/jpeg",null,200,"OK",
                                Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(jpeg));
                        }
                        if(path.matches("/cover/[0-9]{1,7}")){
                            int id=Integer.parseInt(path.substring(7));
                            return new WebResourceResponse("image/jpeg",null,new FileInputStream(Library.artwork(MainActivity.this,id)));
                        }
                    }catch(Exception ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v,String url){
                if(!START.equals(url)||web==null)return;
                ready=true;
                emit("lumeViewport",display.viewport);
                cloud.publish();
            }
        });
        web.addJavascriptInterface(new Bridge(),"LumeNative");
        web.loadUrl(START);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::goBack);
    }
    @Override protected void onSaveInstanceState(Bundle b){
        b.putInt("lyricId",lyricId);b.putString("lyricKey",lyricKey);super.onSaveInstanceState(b);
    }
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        display.update(frame.getRootWindowInsets());
        frame.requestApplyInsets();
    }
    void emit(String fn,String json){
        if(web!=null&&ready)web.evaluateJavascript("window."+fn+" && window."+fn+"("+
            json.replace("\u2028","\\u2028").replace("\u2029","\\u2029")+")",null);
    }
    private void goBack(){
        if(!ready){moveTaskToBack(true);return;}
        web.evaluateJavascript("window.lumeBack ? window.lumeBack() : false",value->{if(!"true".equals(value))moveTaskToBack(true);});
    }
    @Override public void onBackPressed(){goBack();}
    @Override protected void onResume(){super.onResume();web.onResume();display.resume(true);cloud.resume();}
    @Override protected void onPause(){cloud.pause();display.resume(false);web.onPause();super.onPause();}
    @Override protected void onDestroy(){
        worker.shutdown();cloud.destroy();catalog.close();shelf.close();
        if(web!=null){frame.removeView(web);web.removeJavascriptInterface("LumeNative");web.destroy();web=null;}
        super.onDestroy();
    }
    void toast(String message){Toast.makeText(this,message,Toast.LENGTH_SHORT).show();}
    void pickFiles(boolean lrc,int id){
        if(importing){toast("正在读取音乐，请稍等");return;}
        lyricId=id;lyricKey=id==-2?cloud.trackKey():null;
        if(id==-2&&lyricKey==null){toast("请先在网易云播放一首歌");return;}
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(lrc?"*/*":"audio/*")
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        if(!lrc)i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        try{startActivityForResult(i,lrc?42:41);}catch(ActivityNotFoundException e){toast("没有可用的文件选择器");}
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(code!=RESULT_OK||data==null)return;
        if(request==44){
            String mode=data.getStringExtra("mode");
            if("member".equals(mode)||"playlist".equals(mode)||"public".equals(mode))
                shelf.command(mode,data.getStringExtra("id"));
        }else if(request==43){
            if(data.getData()!=null)catalog.folder(data.getData());
        }else if(request==42){
            final int target=lyricId;
            final String key=lyricKey;
            worker.execute(()->{
                try{
                    String text=Library.readLyrics(this,data.getData());
                    String arg=JSONObject.quote(text).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
                    runOnUiThread(()->emit("addLyrics",target+","+arg+","+(key==null?"null":JSONObject.quote(key))));
                }catch(Exception e){runOnUiThread(()->toast("请选择小于 256 KB 的 LRC 文件"));}
            });
        }else if(request==41){
            ArrayList<Uri> items=new ArrayList<>();
            if(data.getClipData()!=null){
                ClipData clips=data.getClipData();
                for(int n=0;n<clips.getItemCount();n++)items.add(clips.getItemAt(n).getUri());
            }else if(data.getData()!=null)items.add(data.getData());
            importing=true;
            toast("正在读取歌曲与封面…");
            worker.execute(()->{
                int n=Library.add(this,items);
                runOnUiThread(()->{
                    importing=false;
                    if(web==null)return;
                    if(n>0){
                        toast("已添加 "+n+" 首歌曲");
                        ready=false;web.reload();
                    }else toast("没有新增歌曲，请检查文件格式、访问权限或是否已导入");
                });
            });
        }
    }
    final class Bridge {
        @JavascriptInterface public boolean animations(){return android.animation.ValueAnimator.areAnimatorsEnabled();}
        @JavascriptInterface public void shelf(String action,String id){
            if(action==null||id==null||id.length()>18||!action.matches("restore|refresh|connect|detail|logout|cancel"))return;
            runOnUiThread(()->{if(web!=null){ready=true;shelf.command(action,id);}});
        }
        @JavascriptInterface public String library(){return Library.display(MainActivity.this);}
        @JavascriptInterface public void pick(int id){runOnUiThread(()->pickFiles(id!=-1,id));}
        @JavascriptInterface public String viewport(){return display.viewport;}
        @JavascriptInterface public void screen(boolean value){runOnUiThread(()->display.turn(value));}
        @JavascriptInterface public void scene(int mode){runOnUiThread(()->display.scene(mode));}
        @JavascriptInterface public void cloud(String act,String value){
            if(act==null||value==null||value.length()>2048)return;
            runOnUiThread(()->cloud.action(act,value));
        }
        @JavascriptInterface public void query(int nonce,String kind,String payload){
            runOnUiThread(()->{
                if(web==null)return;
                // The page may be waiting for its hero image when scripts are already running.
                ready=true;
                catalog.query(nonce,kind,payload);
            });
        }
        @JavascriptInterface public boolean hasFolder(){return catalog.hasFolder();}
        @JavascriptInterface public void folder(boolean pick){runOnUiThread(()->{
            if(!pick){catalog.folder(null);return;}
            try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION),43);}
            catch(ActivityNotFoundException e){toast("无法选择文件夹");}
        });}
        @JavascriptInterface public String state(){return Playback.snapshot;}
        @JavascriptInterface public String resumeState(){return Library.prefs(MainActivity.this).getString("resume","{}");}
        @JavascriptInterface public void control(String data){
            if(data==null||data.length()>256000)return;
            runOnUiThread(()->{
                try{
                    JSONObject command=new JSONObject(data);
                    Intent i=new Intent(MainActivity.this,Playback.class).setAction("player").putExtra("command",data);
                    if("play".equals(command.optString("act")))startForegroundService(i);else if(Playback.live)startService(i);
                }catch(Exception e){toast("暂时无法启动播放");}
            });
        }
    }
}
