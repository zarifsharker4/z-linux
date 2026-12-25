package app.zlinux.browser;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/**
 * Foreground service that keeps the Z Linux WebView (and the emulated machine inside it)
 * alive while the app is in the background. Android may still stop the page, but with this
 * service the process stays in the foreground state, so the app is not frozen at once.
 */
public class ZKeepAliveService extends Service {
  private static final String CHANNEL_ID = "zlinux_run";
  private static final int NOTIFICATION_ID = 42;

  @Override
  public void onCreate() {
    super.onCreate();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationManager nm = getSystemService(NotificationManager.class);
      if (nm != null) {
        NotificationChannel channel =
            new NotificationChannel(CHANNEL_ID, "Z Linux machine", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Shows that the Linux machine is still running.");
        nm.createNotificationChannel(channel);
        Notification n =
            new Notification.Builder(this, CHANNEL_ID)
                .setContentTitle("Z Linux is running")
                .setContentText("The Linux machine keeps running in the background.")
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setOngoing(true)
                .build();
        startForeground(NOTIFICATION_ID, n);
      }
    } else {
      Notification n =
          new Notification.Builder(this)
              .setContentTitle("Z Linux is running")
              .setSmallIcon(android.R.drawable.stat_sys_download_done)
              .setOngoing(true)
              .build();
      startForeground(NOTIFICATION_ID, n);
    }
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    return START_STICKY;
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
