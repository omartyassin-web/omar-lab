package iq.omar.lab;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.widget.Toast;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    // ===== غيّر هذا الرابط مرة واحدة فقط إلى رابط مجلد update في مستودعك =====
    // مثال: https://raw.githubusercontent.com/omartyassin-web/omar-lab/main/update/
    private static final String UPDATE_BASE = "https://raw.githubusercontent.com/omartyassin-web/omar-lab/main/update/";
    private WebView web;
    private SharedPreferences sp;

    private static long jsonVersion(String t) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"version\"\\s*:\\s*(\\d+)").matcher(t);
        return m.find() ? Long.parseLong(m.group(1)) : 0;
    }
    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384]; int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        return o.toString("UTF-8");
    }
    private long bundledVersion() {
        try { return jsonVersion(readAll(getAssets().open("version.json"))); } catch (Exception e) { return 0; }
    }
    private File localFile() { return new File(getFilesDir(), "index.html"); }

    /** يختار النسخة المحدّثة المحفوظة إن كانت أحدث من المدمجة، وإلا يستعمل المدمجة */
    private String pageUrl() {
        long local = sp.getLong("ver", 0);
        File f = localFile();
        if (f.exists() && local > bundledVersion()) return "file://" + f.getAbsolutePath();
        if (f.exists()) f.delete();
        return "file:///android_asset/index.html";
    }

    private boolean busy = false;
    private long lastCheck = 0;

    /** 1) يفحص وجود نسخة أحدث ويعرض إشعاراً فقط (بدون تنزيل). */
    private void checkUpdate() {
        if (busy || System.currentTimeMillis() - lastCheck < 120000) return;
        lastCheck = System.currentTimeMillis();
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(UPDATE_BASE + "version.json?t=" + System.currentTimeMillis()).openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                if (c.getResponseCode() != 200) return;
                final long remote = jsonVersion(readAll(c.getInputStream()));
                long have = Math.max(bundledVersion(), localFile().exists() ? sp.getLong("ver", 0) : 0);
                if (remote <= have) return;
                busy = true;
                runOnUiThread(() -> new AlertDialog.Builder(MainActivity.this)
                    .setTitle("🔔 تحديث جديد متاح")
                    .setMessage("توجد نسخة أحدث من المختبر الإلكتروني فيها محاكيات وتعديلات جديدة. اضغط «تحديث» لتنزيلها وتشغيلها الآن.")
                    .setPositiveButton("تحديث", (x, y) -> downloadUpdate(remote))
                    .setNegativeButton("لاحقاً", (x, y) -> busy = false)
                    .setOnCancelListener(x -> busy = false)
                    .show());
            } catch (Exception e) { /* لا إنترنت: يستمر التطبيق بالنسخة الحالية بصمت */ }
        }).start();
    }

    /** 2) عند ضغط زر «تحديث»: ينزّل الملف ويتحقق منه ثم يعيد تحميل الصفحة. */
    private void downloadUpdate(final long remote) {
        final AlertDialog wait = new AlertDialog.Builder(this).setTitle("جارٍ التحديث…")
            .setMessage("يرجى الانتظار حتى اكتمال التنزيل").setCancelable(false).show();
        new Thread(() -> {
            String err = null;
            try {
                HttpURLConnection d = (HttpURLConnection) new URL(UPDATE_BASE + "index.html?t=" + remote).openConnection();
                d.setConnectTimeout(10000); d.setReadTimeout(60000);
                if (d.getResponseCode() != 200) throw new IOException("http " + d.getResponseCode());
                File tmp = new File(getFilesDir(), "index.tmp");
                long total = 0;
                try (InputStream in = d.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] b = new byte[16384]; int n;
                    while ((n = in.read(b)) > 0) { out.write(b, 0, n); total += n; if (total > 60L * 1024 * 1024) throw new IOException("too big"); }
                }
                String head = "";
                try (FileInputStream fi = new FileInputStream(tmp)) { byte[] h = new byte[600]; int k = fi.read(h); head = new String(h, 0, Math.max(k, 0), StandardCharsets.UTF_8).toLowerCase(); }
                boolean tailOk = false;
                try (RandomAccessFile r = new RandomAccessFile(tmp, "r")) { long len = r.length(); byte[] t = new byte[(int) Math.min(len, 400)]; r.seek(len - t.length); r.readFully(t); tailOk = new String(t, StandardCharsets.UTF_8).toLowerCase().contains("</html>"); }
                if (total < 100000 || !head.contains("<!doctype html") || !tailOk) { tmp.delete(); throw new IOException("bad file"); }
                File dst = localFile();
                if (dst.exists()) dst.delete();
                if (!tmp.renameTo(dst)) throw new IOException("rename");
                sp.edit().putLong("ver", remote).apply();
            } catch (Exception e) { err = "تعذّر التحديث، تأكد من الإنترنت وحاول مرة أخرى"; }
            final String er = err;
            runOnUiThread(() -> {
                wait.dismiss(); busy = false;
                if (er == null) { web.loadUrl(pageUrl()); Toast.makeText(MainActivity.this, "✅ تم التحديث", Toast.LENGTH_LONG).show(); }
                else { lastCheck = 0; Toast.makeText(MainActivity.this, er, Toast.LENGTH_LONG).show(); }
            });
        }).start();
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        sp = getSharedPreferences("omarlab", MODE_PRIVATE);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070b16"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        web.setWebViewClient(new WebViewClient());
        setContentView(web);
        web.loadUrl(pageUrl());
        checkUpdate();
    }

    @Override
    public void onBackPressed() {
        // زر الرجوع: يرجع من المحاكاة إلى قائمة الفصول، وإلا يخرج من التطبيق
        web.evaluateJavascript("(function(){var v=document.getElementById('view');if(v&&v.classList.contains('on')){document.getElementById('back').click();return 1}return 0})()",
            r -> { if (!"1".equals(r)) finish(); });
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); checkUpdate(); }
}
