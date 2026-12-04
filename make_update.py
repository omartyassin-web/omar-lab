# الاستعمال: python make_update.py الملف_الجديد.html
# ينسخ الملف إلى update/index.html ويرفع رقم الإصدار (تاريخ ووقت) تلقائياً
import sys,shutil,datetime,os
src=sys.argv[1]
d=os.path.join(os.path.dirname(os.path.abspath(__file__)),'update')
os.makedirs(d,exist_ok=True)
shutil.copy(src,os.path.join(d,'index.html'))
v=datetime.datetime.utcnow().strftime('%Y%m%d%H%M')
open(os.path.join(d,'version.json'),'w').write('{"version": %s}\n'%v)
print('تم. الإصدار',v,'- ارفع مجلد update إلى GitHub')
