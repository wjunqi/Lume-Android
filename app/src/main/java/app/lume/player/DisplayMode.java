package app.lume.player;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.*;
import android.view.WindowManager.LayoutParams;
import android.widget.FrameLayout;

// Keep the artwork edge-to-edge. Only interactive content needs to avoid the system bars.
final class DisplayMode {
    private final MainActivity host;
    private final Window window;
    private final FrameLayout frame;
    private final OrientationEventListener sensor;
    private int mode, forced=-1;
    private boolean resumed;
    volatile String viewport="null";

    DisplayMode(MainActivity activity,FrameLayout root){
        host=activity;frame=root;window=host.getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if(Build.VERSION.SDK_INT>=29){
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        LayoutParams params=window.getAttributes();
        params.rotationAnimation=LayoutParams.ROTATION_ANIMATION_CROSSFADE;
        if(Build.VERSION.SDK_INT>=28)params.layoutInDisplayCutoutMode=LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        window.setAttributes(params);
        if(Build.VERSION.SDK_INT>=30)window.setDecorFitsSystemWindows(false);
        frame.setOnApplyWindowInsetsListener((v,bars)->{
            update(bars);
            // The WebView must not apply the same insets a second time.
            return Build.VERSION.SDK_INT>=30?WindowInsets.CONSUMED:bars.consumeSystemWindowInsets();
        });
        sensor=new OrientationEventListener(activity){
            @Override public void onOrientationChanged(int degrees){
                if(degrees==ORIENTATION_UNKNOWN||forced<0)return;
                int angle=degrees%180;
                // A button can force a turn before the user actually rotates the phone.
                // Resume following the sensor once the physical orientation catches up.
                if((forced==1&&Math.abs(angle-90)<28)||(forced==0&&(degrees<28||degrees>332))){
                    forced=-1;
                    applyOrientation();
                }
            }
        };
        applyBars();
        update(frame.getRootWindowInsets());
    }

    void update(WindowInsets insets){
        int top=0,bottom=0,left=0,right=0,ime=0;
        if(insets!=null){
            if(Build.VERSION.SDK_INT>=30){
                int types=WindowInsets.Type.displayCutout();
                if(mode!=2)types|=WindowInsets.Type.systemBars();
                android.graphics.Insets safe=insets.getInsetsIgnoringVisibility(types);
                top=safe.top;bottom=safe.bottom;left=safe.left;right=safe.right;
                if(insets.isVisible(WindowInsets.Type.ime()))ime=insets.getInsets(WindowInsets.Type.ime()).bottom;
            }else{
                if(mode!=2){
                    top=insets.getStableInsetTop();bottom=insets.getStableInsetBottom();
                    left=insets.getStableInsetLeft();right=insets.getStableInsetRight();
                }
                if(insets.getSystemWindowInsetBottom()>insets.getStableInsetBottom())ime=insets.getSystemWindowInsetBottom();
                if(Build.VERSION.SDK_INT>=28&&insets.getDisplayCutout()!=null){
                    DisplayCutout c=insets.getDisplayCutout();
                    top=Math.max(top,c.getSafeInsetTop());bottom=Math.max(bottom,c.getSafeInsetBottom());
                    left=Math.max(left,c.getSafeInsetLeft());right=Math.max(right,c.getSafeInsetRight());
                }
            }
        }
        if(ime>0)bottom=0;
        if(frame.getPaddingBottom()!=ime)frame.setPadding(0,0,0,ime);
        float density=host.getResources().getDisplayMetrics().density;
        boolean horizontal=host.getResources().getConfiguration().orientation==Configuration.ORIENTATION_LANDSCAPE;
        String next="{\"landscape\":"+horizontal+",\"top\":"+top/density+",\"bottom\":"+bottom/density+
            ",\"left\":"+left/density+",\"right\":"+right/density+"}";
        if(!viewport.equals(next)){
            viewport=next;
            host.emit("lumeViewport",next);
        }
    }

    void resume(boolean active){
        resumed=active;
        if(active){applyBars();applyOrientation();}
        else sensor.disable();
    }
    void scene(int next){
        if(next<0||next>2||next==mode)return;
        mode=next;
        if(mode==0&&forced==1)forced=-1;
        applyBars();
        applyOrientation();
    }
    void turn(boolean horizontal){
        forced=horizontal?1:0;
        applyOrientation();
    }
    private void applyOrientation(){
        int request=forced==1?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:
            forced==0?ActivityInfo.SCREEN_ORIENTATION_PORTRAIT:
            mode==0?ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED:ActivityInfo.SCREEN_ORIENTATION_SENSOR;
        if(host.getRequestedOrientation()!=request)host.setRequestedOrientation(request);
        if(resumed&&forced>=0&&sensor.canDetectOrientation())sensor.enable();
        else sensor.disable();
    }
    private void applyBars(){
        boolean full=mode==2;
        if(full)window.addFlags(LayoutParams.FLAG_KEEP_SCREEN_ON);
        else window.clearFlags(LayoutParams.FLAG_KEEP_SCREEN_ON);
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController w=window.getInsetsController();
            if(w!=null){
                int light=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                w.setSystemBarsAppearance(mode==0?light:0,light);
                w.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if(full)w.hide(WindowInsets.Type.systemBars());
                else w.show(WindowInsets.Type.systemBars());
            }
        }else{
            int flags=View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            if(full)flags|=View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            if(mode==0)flags|=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            window.getDecorView().setSystemUiVisibility(flags);
        }
        frame.requestApplyInsets();
    }
}
