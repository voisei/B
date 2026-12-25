package com.paljajonyang.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** 앱 안에 들어 있는 index.html 한 장을 웹뷰로 띄운다. 인터넷 권한 없이 동작한다. */
public class MainActivity extends Activity {
    static final String PAGE = "file:///android_asset/index.html";
    WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportZoom(false);
        web.setBackgroundColor(0xFFFFFFFF);
        web.setWebViewClient(new Links(this));
        web.addJavascriptInterface(new Bridge(this), "AndroidBridge");
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(PAGE);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** 페이지의 "복사" 버튼이 부르는 다리 */
    static final class Bridge {
        private final Context context;
        Bridge(Context context) { this.context = context.getApplicationContext(); }

        @JavascriptInterface
        public void copy(String text) {
            ClipboardManager cm = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("팔자좋냥 프롬프트", text));
        }
    }

    /** 앱 안의 페이지만 웹뷰에 두고, 바깥 링크(ChatGPT 등)는 기기의 브라우저·앱으로 넘긴다 */
    static final class Links extends WebViewClient {
        private final Activity activity;
        Links(Activity activity) { this.activity = activity; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            if (url.startsWith("file:///android_asset/")) return false;
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception e) {
                // 열 수 있는 앱이 없으면 아무 일도 하지 않는다
            }
            return true;
        }
    }
}
