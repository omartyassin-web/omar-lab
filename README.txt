تطبيق المختبر الإلكتروني - الأستاذ عمر طاهر القاضي
الطريقة 1 (Android Studio): File > Open > اختر مجلد OmarLab ثم Build > Build APK(s). الملف يظهر في app/build/outputs/apk/debug/
الطريقة 2 (GitHub): ارفع محتويات المجلد إلى مستودع، ثم Actions > Build APK > حمّل OmarLab-APK.


===== التحديث الداخلي =====
1) افتح app/src/main/java/iq/omar/lab/MainActivity.java وغيّر السطر UPDATE_BASE إلى:
   https://raw.githubusercontent.com/omartyassin-web/omar-lab/main/update/ (تم ضبطه مسبقاً)
   (المستودع لازم يكون Public)
2) ارفع المشروع كله إلى GitHub ودع Actions يبني الـ APK ثم ثبّته (مرة واحدة فقط).
3) كل إضافة جديدة: ضع ملف المختبر الجديد (omar-lab-all.html الجديد) وشغّل
   python make_update.py omar-lab-all.html
   أو يدويا: انسخه باسم index.html داخل مجلد update وغيّر الرقم في update/version.json إلى رقم أكبر.
   ثم ارفع مجلد update إلى GitHub (Add file > Upload files). التطبيق عند فتحه ومع وجود إنترنت يحمّله ويعرض «تحديث جديد».


طريقة عمل التحديث: عند فتح التطبيق (أو الرجوع له) مع وجود إنترنت يفحص التطبيق ملف update/version.json فقط. إذا وُجد رقم أحدث يظهر إشعار «تحديث جديد متاح»، وعند الضغط على «تحديث» ينزّل التطبيق النسخة الجديدة ويشغّلها فوراً. وبدون إنترنت يستمر بالنسخة الحالية.
