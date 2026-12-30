package app.bandeut.highlighter;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;

/** 형광펜 페이지를 앱 안에서 띄운다. 파일은 전부 앱에 들어 있고 인터넷에 접속하지 않는다. */
public class MainActivity extends Activity {
    private static final String HOST = "bandeut.local", HOME = "https://" + HOST + "/index.html";
    private static final int PICK = 1, STORAGE = 2;

    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private volatile Uri shared;
    private boolean loaded;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state == null) takeShare(getIntent());
        if (Build.VERSION.SDK_INT < 29
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORAGE);
        openPage();
    }

    private void openPage() {
        loaded = false;
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.tray));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "BandeutApp");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = done;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                try {
                    startActivityForResult(pick, PICK);
                } catch (ActivityNotFoundException e) {
                    chooser = null;
                    return false;
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK || chooser == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        chooser.onReceiveValue(uri == null ? null : new Uri[] {uri});
        chooser = null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeShare(intent);
        if (shared != null && loaded) web.evaluateJavascript("bandeutShared()", null);
    }

    @SuppressWarnings("deprecation")
    private void takeShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        // 다른 앱이 이 앱의 내부 파일을 가리키는 주소를 넘기지 못하게 content 주소만 받는다.
        if (uri != null && "content".equals(uri.getScheme())) shared = uri;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.bandeutBack ? bandeutBack() : false", used -> {
            if (!"true".equals(used)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** https://bandeut.local/ 요청을 앱 안의 파일로 답한다. 그 밖의 주소는 모두 빈 응답이다. */
    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (HOST.equals(url.getHost()) && path != null) try {
                if (path.equals("/shared")) {
                    Uri uri = shared;
                    shared = null;
                    InputStream in = uri == null ? null : getContentResolver().openInputStream(uri);
                    if (in != null) {
                        String type = getContentResolver().getType(uri);
                        return new WebResourceResponse(type == null ? "image/png" : type, null, in);
                    }
                } else if (path.equals("/index.html")) {
                    return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                } else if (path.equals("/detect.js")) {
                    return new WebResourceResponse("text/javascript", "utf-8", getAssets().open("detect.js"));
                }
            } catch (IOException | SecurityException e) {
                // 아래의 빈 응답으로 넘어간다.
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost());
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            loaded = true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
            v.destroy();
            openPage();
            return true;
        }
    }

    /** 페이지가 부르는 함수들. 웹뷰의 별도 스레드에서 실행된다. */
    private class Bridge {
        private File temp;
        private OutputStream out;
        private String name;

        @JavascriptInterface
        public String takeShared() {
            return shared == null ? "" : "/shared";
        }

        @JavascriptInterface
        public void saveStart(String filename) {
            name = filename.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            temp = new File(getCacheDir(), "save.png");
            try {
                if (out != null) out.close();
                out = new FileOutputStream(temp);
            } catch (IOException e) {
                out = null;
            }
        }

        @JavascriptInterface
        public void saveChunk(String base64) {
            if (out != null) try {
                out.write(Base64.decode(base64, Base64.DEFAULT));
            } catch (IOException e) {
                out = null;
            }
        }

        @JavascriptInterface
        public boolean saveEnd() {
            if (out == null) return false;
            try {
                out.close();
                if (Build.VERSION.SDK_INT >= 29) toGallery(); else toPictures();
                return true;
            } catch (IOException | RuntimeException e) {
                return false;
            } finally {
                out = null;
                temp.delete();
            }
        }

        private void toGallery() throws IOException {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + getString(R.string.app_name));
            v.put(MediaStore.Images.Media.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new IOException("insert");
            try (OutputStream to = getContentResolver().openOutputStream(uri)) {
                copy(to);
            } catch (IOException | RuntimeException e) {
                getContentResolver().delete(uri, null, null);
                throw e;
            }
            v.clear();
            v.put(MediaStore.Images.Media.IS_PENDING, 0);
            getContentResolver().update(uri, v, null, null);
        }

        @SuppressWarnings("deprecation")
        private void toPictures() throws IOException {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), getString(R.string.app_name));
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("mkdir");
            String base = name.replaceAll("\\.png$", "");
            File file = new File(dir, base + ".png");
            for (int i = 1; file.exists(); i++) file = new File(dir, base + " (" + i + ").png");
            try (OutputStream to = new FileOutputStream(file)) {
                copy(to);
            }
            MediaScannerConnection.scanFile(MainActivity.this, new String[] {file.getPath()}, null, null);
        }

        private void copy(OutputStream to) throws IOException {
            if (to == null) throw new IOException("open");
            try (InputStream in = new FileInputStream(temp)) {
                byte[] buffer = new byte[65536];
                for (int n; (n = in.read(buffer)) > 0; ) to.write(buffer, 0, n);
            }
        }
    }
}
