package app.vocaline;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.graphics.drawable.Icon;
import android.util.Rational;
import android.content.Intent;
import android.util.Base64;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import java.io.*;
import java.util.Arrays;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net";
    private WebView web;
    private PermissionRequest pending;
    private boolean session, paused;
    private int seconds=5, mode=-1;
    private RemoteAction control(String action,String label,int icon){
        Intent intent=new Intent(this,PracticeService.class).setAction(action);
        return new RemoteAction(Icon.createWithResource(this,icon),label,label,
            PendingIntent.getService(this,0,intent,PendingIntent.FLAG_IMMUTABLE));
    }
    private PictureInPictureParams floatingParams(){
        RemoteAction toggle=paused?control("toggle","เล่นต่อ",android.R.drawable.ic_media_play)
            :control("toggle","พัก",android.R.drawable.ic_media_pause);
        java.util.List<RemoteAction> actions=new java.util.ArrayList<>();
        actions.add(control("prev","ย้อน "+seconds+" วิ",android.R.drawable.ic_media_rew));
        if(mode>=0)actions.add(control("backing",mode==1?"เปิดเสียงร้องต้นฉบับ":"ใช้ดนตรีล้วน",
            mode==1?R.drawable.vocals:R.drawable.instrumental));
        actions.add(control("next","ข้าม "+seconds+" วิ",android.R.drawable.ic_media_ff));
        int limit=getMaxNumPictureInPictureActions();
        if(actions.size()<limit)actions.add(1,toggle);
        if(actions.size()<limit)actions.add(control("end","จบการซ้อม",android.R.drawable.ic_delete));
        return new PictureInPictureParams.Builder().setAspectRatio(new Rational(16,9))
            .setActions(actions).build();
    }
    @Override public void onPictureInPictureModeChanged(boolean floating,android.content.res.Configuration config){
        super.onPictureInPictureModeChanged(floating,config);
        command(floating?"compact":"full");
    }
    void command(String action){
        if(!isDestroyed())web.evaluateJavascript("window.practiceCommand?.('"+action+"')",null);
    }
    private void endSession(){
        if(!session)return;
        session=false;
        PracticeService.owner.clear();
        stopService(new Intent(this,PracticeService.class));
        if(isInPictureInPictureMode())moveTaskToBack(true);
    }
    private final class Background {
        @JavascriptInterface public boolean supportsFloating(){
            return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
        }
        @JavascriptInterface public void enterFloating(){
            runOnUiThread(()->{
                if(isDestroyed())return;
                try{
                    if(session && enterPictureInPictureMode(floatingParams()))return;
                }catch(IllegalStateException | SecurityException ignored){}
                command("floatingFailed");
            });
        }
        @JavascriptInterface public void enable(){
            runOnUiThread(()->{
                if(android.os.Build.VERSION.SDK_INT>=33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},42);
                else command("enable");
            });
        }
        @JavascriptInterface public void end(){runOnUiThread(()->endSession());}
        @JavascriptInterface public void update(String title,int pos,int duration,boolean pause,boolean mic,boolean record,int step,int backing){
            runOnUiThread(()->{
                if(isDestroyed())return;
                if(!getSystemService(android.app.NotificationManager.class).areNotificationsEnabled()){
                    command("failed");return;
                }
                Intent intent=new Intent(MainActivity.this,PracticeService.class).setAction("update")
                    .putExtra("title",title).putExtra("pos",pos).putExtra("duration",duration)
                    .putExtra("seconds",step).putExtra("mode",backing)
                    .putExtra("pause",pause).putExtra("mic",mic).putExtra("record",record);
                try{
                    PracticeService.owner=new java.lang.ref.WeakReference<>(MainActivity.this);
                    if(session)startService(intent);
                    else startForegroundService(intent);
                    session=true;
                    if(paused!=pause || seconds!=step || mode!=backing){
                        seconds=step;
                        mode=backing;
                        paused=pause;
                        if(isInPictureInPictureMode())setPictureInPictureParams(floatingParams());
                    }
                }catch(RuntimeException e){command("failed");}
            });
        }
    }
    private final ExportFiles files=new ExportFiles();

    // Only the local app is served. File destinations are chosen by Android's picker.
    private final class ExportFiles {
        private File temp;
        private OutputStream output;
        private Intent picker;
        private boolean waiting;
        private final String pendingFile="pending-export.tmp";
        synchronized void restore(){
            File file=new File(getFilesDir(),pendingFile);
            if(file.isFile()){temp=file;waiting=true;}
        }
        @JavascriptInterface public synchronized boolean begin(String name,String type){
            if(waiting || !name.matches("Vocaline-[a-zA-Z0-9.\\-]+") ||
               !Arrays.asList("image/png","application/pdf","audio/wav").contains(type))return false;
            discard();
            try{
                temp=new File(getFilesDir(),pendingFile);
                output=new BufferedOutputStream(new FileOutputStream(temp));
                picker=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(type).putExtra(Intent.EXTRA_TITLE,name);
                return true;
            }catch(IOException e){discard();return false;}
        }
        @JavascriptInterface public synchronized boolean append(String chunk){
            if(output==null || chunk.length()>262144)return false;
            try{output.write(Base64.decode(chunk,Base64.NO_WRAP));return true;}
            catch(IOException|IllegalArgumentException e){discard();return false;}
        }
        @JavascriptInterface public synchronized void finish(){
            if(output==null)return;
            try{output.close();output=null;waiting=true;}
            catch(IOException e){discard();report(false);return;}
            runOnUiThread(()->{
                try{startActivityForResult(picker,22);}
                catch(RuntimeException e){discard();report(false);}
            });
        }
        synchronized void discard(){
            if(output!=null)try{output.close();}catch(IOException ignored){}
            if(temp!=null)temp.delete();
            output=null;temp=null;waiting=false;
        }
        synchronized void destroy(){
            if(!waiting || isFinishing())discard();
        }
        void report(boolean ok){
            runOnUiThread(()->{
                if(!isDestroyed())web.evaluateJavascript("window.exportResult?.('"+
                    (ok?"บันทึกไฟล์แล้ว":"ไม่ได้บันทึกไฟล์")+"')",null);
            });
        }
        synchronized void copy(Uri uri){
            boolean ok=false;
            if(uri!=null && temp!=null && "content".equals(uri.getScheme())){
                try(InputStream in=new FileInputStream(temp);
                    OutputStream out=getContentResolver().openOutputStream(uri)){
                    if(out!=null){
                        byte[] buffer=new byte[65536];
                        int n;
                        while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
                        ok=true;
                    }
                }catch(IOException|RuntimeException e){ok=false;}
            }
            discard();
            report(ok);
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==22)new Thread(()->files.copy(result==RESULT_OK && data!=null?data.getData():null)).start();
    }

    private boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getAuthority());
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        files.restore();
        if(state==null)files.discard();
        web=new WebView(this);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT,false);
        web.addJavascriptInterface(new Background(),"PracticeBackground");
        web.addJavascriptInterface(files,"VocalineFiles");
        setContentView(web);
        web.setKeepScreenOn(true);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                return !local(req.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();
                if ("blob".equals(uri.getScheme()) || "data".equals(uri.getScheme())) return null;
                String path=uri.getPath();
                if(local(uri) && path!=null && path.startsWith("/") && !path.contains("..")){
                    String type=path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":"text/html";
                    try{
                        return new WebResourceResponse(type,"utf-8",getAssets().open(path.substring(1)));
                    }catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","utf-8",404,"Not found",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest req){
                if(!local(req.getOrigin()) || pending!=null ||
                   !Arrays.equals(req.getResources(),new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE})){
                    req.deny();
                }else if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){
                    req.grant(req.getResources());
                }else{
                    pending=req;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},1);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req){
                if(pending==req) pending=null;
            }
        });
        web.loadUrl(ORIGIN+"/index.html");
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==42){command(results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED?"enable":"failed");return;}
        if(code!=1 || pending==null)return;
        PermissionRequest req=pending;
        pending=null;
        if(results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED)req.grant(req.getResources());
        else req.deny();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');if(d){if(!window.exportBusy)d.close();return true}return false})()",handled->{
            if(!"true".equals(handled)){
                if(session)moveTaskToBack(true);
                else if(web.canGoBack())web.goBack();
                else finish();
            }
        });
    }
    @Override protected void onStop(){
        if(!session){
            web.evaluateJavascript("window.pauseSession && pauseSession()",null);
            web.onPause();
        }
        super.onStop();
    }
    @Override protected void onStart(){super.onStart();web.onResume();}
    @Override protected void onDestroy(){
        endSession();
        if(pending!=null)pending.deny();
        files.destroy();
        web.destroy();
        super.onDestroy();
    }
}
