package app.lume.player;

import android.app.Activity;
import android.content.*;
import android.content.pm.ActivityInfo;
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
    private boolean wide,importing,ready;
    private int lyricId;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(state!=null)lyricId=state.getInt("lyricId",0);
        frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(244,249,253));
        web=new WebView(this);
        frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        if(Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets b=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
                if(!wide)v.setPadding(b.left,b.top,b.right,b.bottom);
                return insets;
            });
            frame.requestApplyInsets();
        }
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
                        if(path.matches("/[a-z]+\\.(html|js|css|png)")){
                            String mime=path.endsWith(".png")?"image/png":path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":"text/html";
                            return new WebResourceResponse(mime,mime.startsWith("image")?null:"UTF-8",getAssets().open(path.substring(1)));
                        }
                        if(path.matches("/cover/[0-9]{1,7}")){
                            int id=Integer.parseInt(path.substring(7));
                            return new WebResourceResponse("image/jpeg",null,new FileInputStream(Library.artwork(MainActivity.this,id)));
                        }
                    }catch(Exception ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v,String url){if(START.equals(url))ready=true;}
        });
        web.addJavascriptInterface(new Bridge(),"LumeNative");
        web.loadUrl(START);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::goBack);
    }
    @Override protected void onSaveInstanceState(Bundle b){b.putInt("lyricId",lyricId);super.onSaveInstanceState(b);}
    private void goBack(){
        if(!ready){moveTaskToBack(true);return;}
        web.evaluateJavascript("window.lumeBack ? window.lumeBack() : false",value->{if(!"true".equals(value))moveTaskToBack(true);});
    }
    @Override public void onBackPressed(){goBack();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();if(wide)orientation(true);}
    @Override protected void onPause(){if(web!=null)web.onPause();super.onPause();}
    @Override protected void onDestroy(){
        worker.shutdown();
        if(web!=null){frame.removeView(web);web.removeJavascriptInterface("LumeNative");web.destroy();web=null;}
        super.onDestroy();
    }
    void orientation(boolean landscape){
        wide=landscape;
        setRequestedOrientation(landscape?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if(landscape){
            frame.setPadding(0,0,0,0);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController w=getWindow().getInsetsController();
            if(w!=null){
                w.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if(landscape)w.hide(WindowInsets.Type.systemBars());else w.show(WindowInsets.Type.systemBars());
            }
            frame.requestApplyInsets();
        }else getWindow().getDecorView().setSystemUiVisibility(landscape?
            View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    }
    void toast(String message){Toast.makeText(this,message,Toast.LENGTH_SHORT).show();}
    void pickFiles(boolean lrc,int id){
        if(importing){toast("正在读取音乐，请稍等");return;}
        lyricId=id;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(lrc?"*/*":"audio/*")
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        if(!lrc)i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        try{startActivityForResult(i,lrc?42:41);}catch(ActivityNotFoundException e){toast("没有可用的文件选择器");}
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(code!=RESULT_OK||data==null)return;
        if(request==42){
            final int target=lyricId;
            worker.execute(()->{
                try{
                    String text=Library.readLyrics(this,data.getData());
                    String arg=JSONObject.quote(text).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
                    runOnUiThread(()->{if(web!=null)web.evaluateJavascript("window.addLyrics("+target+","+arg+")",null);});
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
        @JavascriptInterface public String library(){return Library.display(MainActivity.this);}
        @JavascriptInterface public void pick(int id){runOnUiThread(()->pickFiles(id>=0,id));}
        @JavascriptInterface public void screen(boolean value){runOnUiThread(()->orientation(value));}
        @JavascriptInterface public String state(){return Playback.snapshot;}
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
