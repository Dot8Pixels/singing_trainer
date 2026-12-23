package app.vocaline;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;
import java.lang.ref.WeakReference;

public final class PracticeService extends Service {
    static WeakReference<MainActivity> owner=new WeakReference<>(null);
    static final String CHANNEL="practice";
    private final Handler handler=new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wake;
    private NotificationManager manager;
    private boolean running, microphone;
    private final Runnable poll=new Runnable(){
        public void run(){
            MainActivity activity=owner.get();
            if(activity==null){stopSelf();return;}
            activity.command("tick");
            handler.postDelayed(this,1000);
        }
    };

    @Override public void onCreate(){
        super.onCreate();
        manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"ซ้อมเบื้องหลัง",NotificationManager.IMPORTANCE_LOW));
        wake=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Vocaline:practice");
        wake.setReferenceCounted(false);
    }
    private Notification.Action button(String action,String label,int icon){
        Intent i=new Intent(this,PracticeService.class).setAction(action);
        return new Notification.Action.Builder(icon,label,PendingIntent.getService(this,0,i,PendingIntent.FLAG_IMMUTABLE)).build();
    }
    private String time(int s){return java.lang.String.format(java.util.Locale.ROOT,"%d:%02d",s/60,s%60);}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        MainActivity activity=owner.get();
        if(activity==null || intent==null){stopSelf();return START_NOT_STICKY;}
        String action=intent.getAction();
        if(!"update".equals(action)){
            if("toggle".equals(action)||"end".equals(action)||"prev".equals(action)||"next".equals(action))
                activity.command(action);
            return START_NOT_STICKY;
        }
        boolean paused=intent.getBooleanExtra("pause",false);
        boolean record=intent.getBooleanExtra("record",false);
        boolean mic=intent.getBooleanExtra("mic",false);
        int pos=intent.getIntExtra("pos",0), duration=intent.getIntExtra("duration",0);
        String info=time(pos)+" / "+time(duration)+(paused?" · พัก":record?" · กำลังอัด":" · กำลังเล่น")+
            (mic?(paused?" · พักไมค์":" · เปิดไมค์"):"");
        Intent open=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification.Builder n=new Notification.Builder(this,CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Vocaline · "+intent.getStringExtra("title"))
            .setContentText(info).setProgress(duration,pos,false).setOngoing(true).setOnlyAlertOnce(true)
            .setShowWhen(false).setContentIntent(PendingIntent.getActivity(this,0,open,PendingIntent.FLAG_IMMUTABLE));
        if(!record)n.addAction(button("prev","−5 วิ",android.R.drawable.ic_media_rew));
        n.addAction(button("toggle",paused?"เล่นต่อ":"พัก",paused?android.R.drawable.ic_media_play:android.R.drawable.ic_media_pause));
        if(!record)n.addAction(button("next","+5 วิ",android.R.drawable.ic_media_ff));
        n.addAction(button("end",record?"หยุดและบันทึก":"หยุด",android.R.drawable.ic_delete));
        int count=record?2:4;
        Notification.MediaStyle style=new Notification.MediaStyle();
        style.setShowActionsInCompactView(count==2?new int[]{0,1}:new int[]{0,1,3});
        Notification notification=n.setStyle(style).build();
        try{
            if(!running || mic!=microphone){
                if(Build.VERSION.SDK_INT>=30)startForeground(41,notification,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK|
                    (mic?ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE:0));
                else startForeground(41,notification);
                if(!running)handler.postDelayed(poll,1000);
                running=true;
                microphone=mic;
            }else manager.notify(41,notification);
            if(paused && wake.isHeld())wake.release();
            if(!paused && !wake.isHeld())wake.acquire();
        }catch(RuntimeException error){activity.command("failed");stopSelf();}
        return START_NOT_STICKY;
    }
    @Override public void onTaskRemoved(Intent root){stopSelf();}
    @Override public void onDestroy(){
        handler.removeCallbacks(poll);
        if(wake.isHeld())wake.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent){return null;}
}
