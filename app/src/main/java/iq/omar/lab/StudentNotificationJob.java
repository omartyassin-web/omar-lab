package iq.omar.lab;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

/** Opt-in local reminders. No server key, no admin token, no grades in notifications. */
public class StudentNotificationJob extends JobService {
    private static final int JOB=39129, ALERT=39130;
    private static final String KEY="omar_lab_student_alerts_key_v1", CH="lab_edu_updates";
    private static final String API="AIzaSyDqu4oUpKBge6zonolM-vgeZHw29nZ4rNk";
    private static final String ROOT="https://firestore.googleapis.com/v1/projects/omar-edu/databases/(default)/documents/";
    private volatile boolean stopped;
    static android.content.SharedPreferences prefs(Context c){return c.getSharedPreferences("lab_edu_alert_private",MODE_PRIVATE);}
    static void enable(Context c,String scope,String uid,String refresh) throws Exception{
        if(Build.VERSION.SDK_INT<23||scope==null||!scope.matches("[a-f0-9]{64}")||!validId(uid)||refresh==null||refresh.length()<10||refresh.length()>16384)throw new IllegalArgumentException();
        String encrypted=seal(refresh);
        prefs(c).edit().clear().putString("role","student").putString("scope",scope).putString("uid",uid).putString("secret",encrypted).apply();
        JobInfo job=new JobInfo.Builder(JOB,new ComponentName(c,StudentNotificationJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(60*60*1000L).setPersisted(true).build();
        if(((JobScheduler)c.getSystemService(JOB_SCHEDULER_SERVICE)).schedule(job)!=JobScheduler.RESULT_SUCCESS){disable(c);throw new IOException("schedule");}
    }
    static void disable(Context c){((JobScheduler)c.getSystemService(JOB_SCHEDULER_SERVICE)).cancel(JOB);prefs(c).edit().clear().apply();((NotificationManager)c.getSystemService(NOTIFICATION_SERVICE)).cancel(ALERT);}
    static void sync(Context c,String scope){String current=prefs(c).getString("scope","");if(!current.isEmpty()&&!current.equals(scope))disable(c);}
    private static boolean validId(String x){return x!=null&&x.matches("[a-zA-Z0-9_-]{1,160}");}
    private static javax.crypto.SecretKey key() throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(KEY))return (javax.crypto.SecretKey)ks.getKey(KEY,null);
        KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());return kg.generateKey();
    }
    private static String seal(String s)throws Exception{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());return Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(c.doFinal(s.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);}
    private static String open(String s)throws Exception{String[] p=s.split(":",2);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p[0],Base64.DEFAULT)));return new String(c.doFinal(Base64.decode(p[1],Base64.DEFAULT)),StandardCharsets.UTF_8);}
    @Override public boolean onStartJob(JobParameters p){stopped=false;new Thread(()->{try{runCheck();}catch(Exception ignored){}finally{if(!stopped)jobFinished(p,false);}},"edu-notification").start();return true;}
    @Override public boolean onStopJob(JobParameters p){stopped=true;return true;}
    private void alert(String body){if(stopped)return;NotificationManager n=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);if(Build.VERSION.SDK_INT>=24&&!n.areNotificationsEnabled())return;
        if(Build.VERSION.SDK_INT>=26)n.createNotificationChannel(new NotificationChannel(CH,"تنبيهات الملف الدراسي",NotificationManager.IMPORTANCE_DEFAULT));
        Intent i=new Intent(this,MainActivity.class);i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi=PendingIntent.getActivity(this,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CH):new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("مختبر الأستاذ عمر").setContentText(body).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(pi);
        n.notify(ALERT,b.build());
    }
    private static class HttpFailure extends Exception{final int status;HttpFailure(int code){status=code;}}
    private static JSONObject request(String address,String token,String body)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(12000);
        try{
            if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
            if(body!=null){c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");try(OutputStream out=c.getOutputStream()){out.write(body.getBytes(StandardCharsets.UTF_8));}}
            int status=c.getResponseCode();if(status!=200)throw new HttpFailure(status);
            ByteArrayOutputStream b=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){b.write(buf,0,n);if(b.size()>2_000_000)throw new IOException("size");}}
            return new JSONObject(b.toString("UTF-8"));
        }finally{c.disconnect();}
    }
    // Derived task alerts use server-verified submission status, never a failed lookup.
    private boolean taskAlerts(String sid,String token,JSONObject seen,JSONObject next)throws Exception{
        final long now=System.currentTimeMillis();String mark="task_"+sid;
        JSONArray old=seen.optJSONArray(mark);Set<String> known=new HashSet<>();if(old!=null)for(int i=0;i<old.length();i++)known.add(old.optString(i));
        ArrayList<JSONObject> grants=new ArrayList<>();String page="";
        do {JSONObject response=request(ROOT+"eduTaskGrantsV1/"+sid+"/tasks?pageSize=300"+(page.isEmpty()?"":"&pageToken="+URLEncoder.encode(page,"UTF-8")),token,null);
            JSONArray docs=response.optJSONArray("documents");if(docs!=null)for(int i=0;i<docs.length();i++){JSONObject doc=docs.getJSONObject(i),f=doc.getJSONObject("fields"),g=new JSONObject(f.getJSONObject("payload").getString("stringValue"));
                long opens=g.optLong("opens"),closes=g.optLong("closes");if(opens<=now&&closes>=now-30L*86400000&&closes>opens){g.put("id",doc.getString("name").replaceAll("^.*/",""));grants.add(g);}}
            page=response.optString("nextPageToken","");if(grants.size()>5000)throw new IOException("task limit");
        }while(!page.isEmpty());
        grants.sort((a,b)->Long.compare(b.optLong("closes"),a.optLong("closes")));
        boolean changed=false;JSONArray current=new JSONArray();for(int i=0;i<Math.min(grants.size(),60);i++){JSONObject g=grants.get(i);String id=g.optString("id");if(!validId(id))continue;String type="";
            try{request(ROOT+"eduTaskSubmissionsV1/"+sid+"/tasks/"+id+"?mask.fieldPaths=created",token,null);type="submitted";}
            catch(HttpFailure failure){if(failure.status!=404)throw failure;if(now>g.optLong("closes"))type="missed";else if(now>=g.optLong("closes")-86400000)type="due";}
            if(!type.isEmpty()){String key=id+":"+type;current.put(key);if(old!=null&&!known.contains(key))changed=true;}}
        next.put(mark,current);return changed;
    }
    private boolean same(String role,String uid,String secret){return !stopped&&role.equals(prefs(this).getString("role",""))&&uid.equals(prefs(this).getString("uid",""))&&secret.equals(prefs(this).getString("secret",""));}
    private void runCheck()throws Exception{
        android.content.SharedPreferences p=prefs(this);String role=p.getString("role",""),uid=p.getString("uid",""),secret=p.getString("secret","");
        if(!"student".equals(role)||!validId(uid)||secret.isEmpty())return;
        try{
            JSONObject auth=request("https://securetoken.googleapis.com/v1/token?key="+API,null,"grant_type=refresh_token&refresh_token="+URLEncoder.encode(open(secret),"UTF-8"));
            if(!uid.equals(auth.optString("user_id"))||!same(role,uid,secret))return;
            String token=auth.getString("id_token"),rt=auth.optString("refresh_token","");
            if(!rt.isEmpty()&&!rt.equals(open(secret))){String next=seal(rt);if(!same(role,uid,secret))return;p.edit().putString("secret",next).apply();secret=next;}
            JSONObject access=request(ROOT+"eduAccessV1/"+uid,token,null).getJSONObject("fields");
            if(!"student".equals(access.getJSONObject("role").getString("stringValue"))||!access.getJSONObject("active").getBoolean("booleanValue")){if(same(role,uid,secret))disable(this);return;}
            JSONArray ids=access.getJSONObject("studentIds").getJSONObject("arrayValue").optJSONArray("values");if(ids==null||ids.length()!=1){if(same(role,uid,secret))disable(this);return;}
            boolean changed=false;JSONObject seen=new JSONObject(p.getString("seen","{}")),next=new JSONObject();
            for(int i=0;i<Math.min(ids.length(),30)&&same(role,uid,secret);i++){
                String sid=ids.getJSONObject(i).getString("stringValue");if(!validId(sid))continue;
                try{JSONObject body=new JSONObject(request(ROOT+"eduStudentV1/"+sid,token,null).getJSONObject("fields").getJSONObject("payload").getString("stringValue"));
                    JSONArray notifications=body.optJSONArray("notifications");String latest="";
                    if(notifications!=null)for(int k=0;k<notifications.length();k++){String ts=notifications.getJSONObject(k).optString("created","");if(ts.compareTo(latest)>0)latest=ts;}
                    if(seen.has(sid)&&latest.compareTo(seen.optString(sid,""))>0)changed=true;next.put(sid,latest);
                    try{if(taskAlerts(sid,token,seen,next))changed=true;}catch(Exception e){if(seen.has("task_"+sid))next.put("task_"+sid,seen.get("task_"+sid));}
                    // Optional message collection; old rules deny it safely until upgraded.
                    try{JSONArray messages=request(ROOT+"eduChatV1/"+uid+"/students/"+sid+"/messages?pageSize=1&orderBy=created%20desc",token,null).optJSONArray("documents");
                        String mark="";boolean inbound=false;if(messages!=null&&messages.length()>0){JSONObject f=messages.getJSONObject(0).getJSONObject("fields");mark=f.getJSONObject("created").getString("timestampValue");inbound="admin".equals(f.getJSONObject("sender").getString("stringValue"));}
                        String mk="chat_"+sid;if(seen.has(mk)&&inbound&&mark.compareTo(seen.optString(mk,""))>0)changed=true;next.put(mk,mark);
                    }catch(HttpFailure e){if(e.status!=403&&e.status!=404)throw e;}
 
                }catch(HttpFailure e){if(e.status==403||e.status==404){if(same(role,uid,secret))disable(this);return;}throw e;}
            }
            if(same(role,uid,secret)){p.edit().putString("seen",next.toString()).apply();if(changed)alert("لديك تحديث جديد في ملفك الدراسي. افتح المختبر للاطلاع.");}
        }catch(HttpFailure e){if((e.status==400||e.status==401||e.status==403||e.status==404)&&same(role,uid,secret))disable(this);}
    }
}
