package app.lume.player;

import android.service.notification.NotificationListenerService;

// Solely identifies the user-approved listener to MediaSessionManager. No
// notification callbacks, notification reads, storage or forwarding.
public final class SessionAccess extends NotificationListenerService {
    static Runnable changed;
    @Override public void onListenerConnected(){if(changed!=null)changed.run();}
    @Override public void onListenerDisconnected(){if(changed!=null)changed.run();}
}
