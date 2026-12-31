package iq.omar.lab;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.AtomicFile;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public class MainActivity extends Activity {
    private static final String[] SOURCES = {
        "https://raw.githubusercontent.com/omartyassin-web/omar-lab/main/update/",
        "https://omartyassin-web.github.io/omar-lab/app-update/"
    };
    private static final long MAX_BYTES = 60L * 1024 * 1024;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private SharedPreferences sp;
    private long bundled, active, lastCheck;
    private boolean busy, applying, foreground, destroyed, localPage;
    private String message = "";
    // On-device only: no fallback to a remote recognizer or stored audio.
    private static final int LOCAL_VOICE_PERMISSION = 7312;
    private android.speech.SpeechRecognizer localRecognizer;
    private String localVoiceId, localVoiceLang;
    private boolean waitingVoicePermission;
    private static final int EDU_ALERT_PERMISSION=7313;
    private String[] pendingEduAlerts;
    private String eduAlertScope="";


    private File currentFile() { return new File(getFilesDir(), "index.html"); }
    private File pendingFile() { return new File(getFilesDir(), "index.pending"); }
    private static String readText(InputStream in) throws IOException {
        try (InputStream src = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[4096]; int n;
            while ((n = src.read(b)) != -1) {
                out.write(b, 0, n);
                if (out.size() > 65536) throw new IOException("manifest too large");
            }
            return out.toString("UTF-8");
        }
    }
    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[32768]; int n;
        while ((n = in.read(b)) != -1) out.write(b, 0, n);
    }
    private static void atomicCopy(InputStream in, File dst) throws IOException {
        AtomicFile file = new AtomicFile(dst); FileOutputStream out = null;
        try (InputStream src = in) {
            out = file.startWrite(); copy(src, out); file.finishWrite(out);
        } catch (IOException | RuntimeException e) {
            if (out != null) file.failWrite(out);
            throw e;
        }
    }
    private static String hex(byte[] a) {
        StringBuilder b = new StringBuilder();
        for (byte x : a) b.append(String.format(java.util.Locale.ROOT, "%02x", x & 0xff));
        return b.toString();
    }
    private static boolean valid(File f, long ver, long bytes, String hash) {
        if (!f.isFile() || f.length() != bytes || bytes < 100000 || bytes > MAX_BYTES || !hash.matches("[a-f0-9]{64}")) return false;
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            byte[] head = new byte[(int)Math.min(8192, bytes)];
            r.readFully(head);
            if (!new String(head, StandardCharsets.UTF_8).contains("<meta name=\"omar-lab-version\" content=\"" + ver + "\"")) return false;
            byte[] tail = new byte[(int)Math.min(1024, bytes)];
            r.seek(bytes - tail.length); r.readFully(tail);
            if (!new String(tail, StandardCharsets.UTF_8).trim().toLowerCase(java.util.Locale.ROOT).endsWith("</html>")) return false;
            MessageDigest md = MessageDigest.getInstance("SHA-256"); r.seek(0);
            byte[] b = new byte[32768]; int n;
            while ((n = r.read(b)) != -1) md.update(b, 0, n);
            return hex(md.digest()).equals(hash);
        } catch (Exception e) { return false; }
    }
    private long pendingVersion() { return sp.getLong("pendingVer", 0); }
    private boolean pendingValid() {
        return pendingVersion() > active && valid(pendingFile(), pendingVersion(),
            sp.getLong("pendingBytes", 0), sp.getString("pendingHash", ""));
    }
    private void clearPending() {
        pendingFile().delete();
        sp.edit().remove("pendingVer").remove("pendingBytes").remove("pendingHash").apply();
    }
    private boolean applyPending() {
        try {
            if (!pendingValid()) return false;
            long ver = pendingVersion();
            atomicCopy(new FileInputStream(pendingFile()), currentFile());
            sp.edit().putLong("ver", ver).commit();
            active = ver; localPage = true; clearPending(); return true;
        } catch (Exception e) { return false; }
    }
    private void prepare() {
        try { bundled = new JSONObject(readText(getAssets().open("version.json"))).getLong("version"); }
        catch (Exception e) { bundled = 0; }
        long local = sp.getLong("ver", 0);
        // Keep the existing file location when possible, and never clear WebView storage.
        if (currentFile().isFile() && local >= bundled && local > 0) {
            active = local; localPage = true;
        } else {
            active = bundled; localPage = false;
            if (currentFile().exists()) {
                try {
                    atomicCopy(getAssets().open("index.html"), currentFile());
                    sp.edit().putLong("ver", bundled).commit(); localPage = true;
                } catch (Exception ignored) {}
            }
        }
        if (pendingVersion() > active) {
            if (pendingValid()) applyPending(); else clearPending();
        } else if (pendingVersion() != 0) clearPending();
    }
    private String pageUrl() {
        return (localPage ? "file://" + currentFile().getAbsolutePath() : "file:///android_asset/index.html") + "?v=" + active;
    }
    private boolean insideLab() {
        String u = web.getUrl();
        return u != null && (u.startsWith("file:///android_asset/index.html") ||
            u.startsWith("file://" + currentFile().getAbsolutePath()));
    }
    private void status(String text) {
        message = text;
        if (web != null && insideLab())
            web.evaluateJavascript("window.__omarUpdateStatus&&window.__omarUpdateStatus(" +
                JSONObject.quote(text) + "," + (busy || applying) + ")", null);
    }
    private static HttpURLConnection connection(String url, int readTimeout) throws IOException {
        HttpURLConnection c = (HttpURLConnection)new URL(url).openConnection();
        c.setUseCaches(false); c.setConnectTimeout(8000); c.setReadTimeout(readTimeout);
        c.setRequestProperty("Cache-Control", "no-cache"); c.setRequestProperty("Accept-Encoding", "identity");
        return c;
    }
    private JSONObject manifest(String base) throws Exception {
        HttpURLConnection c = connection(base + "version.json?t=" + System.currentTimeMillis(), 10000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("manifest HTTP");
            return new JSONObject(readText(c.getInputStream()));
        } finally { c.disconnect(); }
    }
    private void download(String base, JSONObject j) throws Exception {
        long version = j.getLong("version"), bytes = j.getLong("bytes");
        String hash = j.getString("sha256");
        if (bytes < 100000 || bytes > MAX_BYTES || !hash.matches("[a-f0-9]{64}")) throw new IOException("manifest");
        HttpURLConnection c = connection(base + "index.html?release=" + version + "&t=" + System.currentTimeMillis(), 60000);
        File tmp = new File(getFilesDir(), "index.download");
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTML HTTP");
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] b = new byte[32768]; int n; long total = 0;
                while ((n = in.read(b)) != -1) {
                    total += n; if (total > bytes) throw new IOException("length");
                    out.write(b, 0, n);
                }
            }
            if (!valid(tmp, version, bytes, hash)) throw new IOException("integrity");
            atomicCopy(new FileInputStream(tmp), pendingFile());
            if (!sp.edit().putLong("pendingVer", version).putLong("pendingBytes", bytes).putString("pendingHash", hash).commit())
                throw new IOException("preferences");
        } finally { c.disconnect(); tmp.delete(); }
    }
    private void checkUpdate(boolean manual) {
        if (destroyed || !foreground || busy || applying) return;
        if (pendingVersion() > active) { status("التحديث جاهز؛ سيُطبّق عند الرجوع إلى الرئيسية."); tryApply(); return; }
        if (!manual && System.currentTimeMillis() - lastCheck < 120000) return;
        lastCheck = System.currentTimeMillis(); busy = true;
        if (manual) status("جارٍ التحقق من التحديث…");
        final long have = active;
        new Thread(() -> {
            String result = "تعذّر التحقق الآن؛ النسخة الحالية محفوظة.";
            boolean found = false, sawNew = false;
            for (String source : SOURCES) {
                try {
                    JSONObject j = manifest(source);
                    long remote = j.getLong("version");
                    if (remote <= 0) continue;
                    found = true;
                    if (remote > have) {
                        sawNew = true; download(source, j);
                        result = "تم تنزيل التحديث؛ سيُطبّق عند الرجوع إلى الرئيسية."; break;
                    }
                } catch (Exception ignored) {}
            }
            if (pendingVersion() <= have && found && !sawNew) result = "تستخدم أحدث إصدار.";
            final String response = result;
            handler.post(() -> {
                busy = false;
                if (destroyed) return;
                if (manual || pendingVersion() > active) status(response);
                tryApply();
            });
        }, "omar-update").start();
    }
    private void tryApply() {
        if (destroyed || !foreground || busy || applying || pendingVersion() <= active || !insideLab()) return;
        applying = true;
        web.evaluateJavascript("Boolean(window.__omarSafeToUpdate&&window.__omarSafeToUpdate())", r -> {
            applying = false;
            if (destroyed || !foreground || !"true".equals(r) || busy || !insideLab()) return;
            if (applyPending()) {
                message = "تم تشغيل التحديث الجديد.";
                web.loadUrl(pageUrl());
            } else { clearPending(); status("تعذّر تطبيق التحديث؛ النسخة الحالية محفوظة."); }
        });
    }
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (destroyed) return;
            if (foreground) { tryApply(); checkUpdate(false); }
            handler.postDelayed(this, 6500);
        }
    };
    private void reportVoice(String id, String text, String error) {
        if (web != null && insideLab())
            web.evaluateJavascript("window.__omarNativeVoiceResult&&window.__omarNativeVoiceResult(" +
                JSONObject.quote(id) + "," + JSONObject.quote(text) + "," + JSONObject.quote(error) + ")", null);
    }
    private void finishVoice(String text, String error) {
        String id = localVoiceId;
        localVoiceId = null; localVoiceLang = null; waitingVoicePermission = false;
        if (localRecognizer != null) {
            try { localRecognizer.cancel(); localRecognizer.destroy(); } catch (RuntimeException ignored) {}
            localRecognizer = null;
        }
        if (id != null) reportVoice(id, text, error);
    }
    private void verifyVoice(String id, Runnable next) {
        if (destroyed || !insideLab() || !id.equals(localVoiceId)) { finishVoice("", "تم إلغاء الاستماع."); return; }
        web.evaluateJavascript("Boolean(window.__omarAllowNativeVoice&&window.__omarAllowNativeVoice(" +
            JSONObject.quote(id) + "))", r -> {
            if (id.equals(localVoiceId) && "true".equals(r)) next.run();
            else if (id.equals(localVoiceId)) finishVoice("", "تم إلغاء الاستماع.");
        });
    }
    private void requestLocalVoice(String id, String lang) {
        if (destroyed || !foreground || !insideLab() || localVoiceId != null ||
            id == null || !id.matches("[a-f0-9-]{8,100}") ||
            !("ar-IQ".equals(lang) || "ar-SA".equals(lang) || "ar".equals(lang))) return;
        localVoiceId = id; localVoiceLang = lang;
        verifyVoice(id, () -> {
            if (android.os.Build.VERSION.SDK_INT < 31 ||
                !android.speech.SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
                finishVoice("", "هذا الجهاز لا يدعم التعرّف المحلي. استخدم الكتابة."); return;
            }
            if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                waitingVoicePermission = true;
                requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, LOCAL_VOICE_PERMISSION);
            } else startLocalVoice(id);
        });
    }
    private void startLocalVoice(String id) {
        if (!id.equals(localVoiceId) || android.os.Build.VERSION.SDK_INT < 31) return;
        waitingVoicePermission = false;
        try {
            localRecognizer = android.speech.SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
            localRecognizer.setRecognitionListener(new android.speech.RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle b) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rms) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onPartialResults(Bundle b) {}
                @Override public void onEvent(int eventType, Bundle b) {}
                @Override public void onError(int error) {
                    if (!id.equals(localVoiceId)) return;
                    String msg = error == android.speech.SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED ||
                        error == android.speech.SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE
                        ? "اللغة المحلية غير متاحة على الجهاز. جرّب لغة أخرى أو اكتب الأمر."
                        : "لم يتم التعرّف محلياً. جرّب مرة أخرى أو اكتب الأمر.";
                    finishVoice("", msg);
                }
                @Override public void onResults(Bundle b) {
                    if (!id.equals(localVoiceId)) return;
                    java.util.ArrayList<String> list = b.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
                    String text = list == null || list.isEmpty() ? "" : list.get(0);
                    finishVoice(text, text.isEmpty() ? "لم يُلتقط كلام واضح." : "");
                }
            });
            android.content.Intent intent = new android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, localVoiceLang);
            intent.putExtra(android.speech.RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            intent.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            localRecognizer.startListening(intent);
            handler.postDelayed(() -> { if (id.equals(localVoiceId)) finishVoice("", "انتهت مهلة الاستماع."); }, 30000);
        } catch (RuntimeException e) { finishVoice("", "التعرّف المحلي غير متاح على الجهاز."); }
    }
    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if(requestCode==EDU_ALERT_PERMISSION){String[] args=pendingEduAlerts;pendingEduAlerts=null;if(args!=null&&results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED&&insideLab()&&args[0].equals(eduAlertScope))activateStudentAlerts(args[0],args[1],args[2]);return;}
        if (requestCode != LOCAL_VOICE_PERMISSION || localVoiceId == null) return;
        String id = localVoiceId; waitingVoicePermission = false;
        if (results.length == 0 || results[0] != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            finishVoice("", "لم يتم السماح بالميكروفون."); return;
        }
        verifyVoice(id, () -> startLocalVoice(id));
    }
    private void activateStudentAlerts(String scope,String uid,String rt){
        if(!insideLab()||!scope.equals(eduAlertScope))return;
        try{StudentNotificationJob.enable(this,scope,uid,rt);android.widget.Toast.makeText(this,"تم تفعيل تنبيهات الملف الدراسي",android.widget.Toast.LENGTH_SHORT).show();}
        catch(Exception ex){android.widget.Toast.makeText(this,"تعذّر تفعيل التنبيهات على هذا الجهاز",android.widget.Toast.LENGTH_LONG).show();}
    }
    public final class UpdateBridge {
        @JavascriptInterface public void openEdu(String entry,boolean voice) {
            handler.post(()->{if(!insideLab()||!("admin".equals(entry)||"parent".equals(entry)))return;
                android.net.Uri uri=android.net.Uri.parse("https://omartyassin-web.github.io/omar-edu/?entry="+entry+("admin".equals(entry)&&voice?"&voice=1":""));
                try{android.content.Intent app=new android.content.Intent(android.content.Intent.ACTION_VIEW,uri);app.setClassName("iq.omar.edu","iq.omar.edu.MainActivity");startActivity(app);}
                catch(Exception absent){try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,uri));}catch(Exception ignored){}}
            });
        }
        @JavascriptInterface public void syncStudentAlerts(String scope) {handler.post(()->{if(insideLab()&&scope!=null&&scope.matches("[a-f0-9]{64}")){eduAlertScope=scope;if(android.os.Build.VERSION.SDK_INT>=23)StudentNotificationJob.sync(MainActivity.this,scope);}});}
        @JavascriptInterface public void disableStudentAlerts(){handler.post(()->{if(insideLab()){pendingEduAlerts=null;eduAlertScope="";if(android.os.Build.VERSION.SDK_INT>=23)StudentNotificationJob.disable(MainActivity.this);}});}
        @JavascriptInterface public void enableStudentAlerts(String scope,String uid,String rt){
            handler.post(()->{if(!insideLab()||scope==null||!scope.matches("[a-f0-9]{64}")||(!eduAlertScope.isEmpty()&&!scope.equals(eduAlertScope))||uid==null||rt==null)return;eduAlertScope=scope;
                if(android.os.Build.VERSION.SDK_INT<23){android.widget.Toast.makeText(MainActivity.this,"التنبيهات تحتاج Android 6 أو أحدث",android.widget.Toast.LENGTH_LONG).show();return;}
                if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){pendingEduAlerts=new String[]{scope,uid,rt};requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},EDU_ALERT_PERMISSION);return;}
                activateStudentAlerts(scope,uid,rt);
            });
        }
        @JavascriptInterface public void startManagementVoice(String id, String language) {
            handler.post(() -> requestLocalVoice(id, language));
        }
        @JavascriptInterface public void stopManagementVoice(String id) {
            handler.post(() -> { if (id != null && id.equals(localVoiceId)) finishVoice("", "تم إلغاء الاستماع."); });
        }

        @JavascriptInterface public void openLocation(boolean directions) {
            handler.post(() -> {
                if (!insideLab()) return;
                String url = directions ? "https://www.google.com/maps/dir/?api=1&destination=35.439599%2C44.380164" : "https://maps.app.goo.gl/aafs7yK5pcj8RrJN9?g_st=ac";
                try {
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)));
                } catch (android.content.ActivityNotFoundException ex) {
                    android.widget.Toast.makeText(MainActivity.this, "تعذّر فتح خرائط Google", android.widget.Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public void checkNow() {
            handler.post(() -> { if (insideLab()) checkUpdate(true); });
        }
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        sp = getSharedPreferences("omarlab", MODE_PRIVATE);
        prepare();
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070b16"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        web.addJavascriptInterface(new UpdateBridge(), "OmarLabNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (insideLab() && !message.isEmpty()) status(message);
            }
        });
        setContentView(web);
        web.loadUrl(pageUrl());
        handler.postDelayed(tick, 6500);
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){if(window.__omarCloseManagement&&window.__omarCloseManagement())return 1;var v=document.getElementById('view');if(v&&v.classList.contains('on')){document.getElementById('back').click();return 1}return 0})()",
            r -> { if (!"1".equals(r)) finish(); });
    }
    @Override protected void onPause() { foreground = false; if (localRecognizer != null) finishVoice("", "تم إيقاف الاستماع عند مغادرة التطبيق."); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); foreground = true; web.onResume(); checkUpdate(false); }
    @Override protected void onDestroy() { destroyed = true; if(localVoiceId != null) finishVoice("", ""); handler.removeCallbacks(tick); super.onDestroy(); }
}
