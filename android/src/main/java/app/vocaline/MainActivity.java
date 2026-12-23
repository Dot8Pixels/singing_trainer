package app.vocaline;

import android.Manifest;
import android.app.Activity;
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

    private boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getAuthority());
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web=new WebView(this);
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
        if(code!=1 || pending==null)return;
        PermissionRequest req=pending;
        pending=null;
        if(results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED)req.grant(req.getResources());
        else req.deny();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');if(d){d.close();return true}return false})()",handled->{
            if(!"true".equals(handled)){
                if(web.canGoBack())web.goBack();
                else finish();
            }
        });
    }
    @Override protected void onStop(){
        web.evaluateJavascript("window.pauseSession && pauseSession()",null);
        web.onPause();
        super.onStop();
    }
    @Override protected void onStart(){super.onStart();web.onResume();}
    @Override protected void onDestroy(){
        if(pending!=null)pending.deny();
        web.destroy();
        super.onDestroy();
    }
}
