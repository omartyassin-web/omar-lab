/* Firebase Spark path: deploy only after strict Firestore rules are reviewed and installed. */
(function(global){
'use strict';
const cfg=global.OMAR_MANAGEMENT_FIREBASE;
if(!cfg?.enabled)return;
if(!/^[a-z][a-z0-9-]{4,29}$/.test(cfg.projectId)||typeof cfg.apiKey!=='string')throw Error('Invalid Firebase configuration');
const core=global.OmarManagementCore, root='projects/'+cfg.projectId+'/databases/(default)/documents',base='https://firestore.googleapis.com/v1/'+root,authBase='https://identitytoolkit.googleapis.com/v1/accounts:',key='?key='+encodeURIComponent(cfg.apiKey);
let auth=null,role='',snapshot=null,revision=null,access=null,labAttempt=false,remembered=false,restoreAttempt=false,refreshJob=null,epoch=0;
const REMEMBER_KEY='omar_management_admin_v1:'+cfg.projectId;
const err=m=>{throw Error(m)},enc=encodeURIComponent,now=()=>new Date().toISOString(),normalize=v=>String(v??'').trim().toUpperCase().replaceAll('-',''),parentEmail=v=>'parent.'+normalize(v).toLowerCase()+'@omar-lab.invalid';
function val(v){if(typeof v==='string')return {stringValue:v};if(typeof v==='boolean')return {booleanValue:v};if(typeof v==='number')return Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v};if(v==null)return {nullValue:null};if(Array.isArray(v))return {arrayValue:{values:v.map(val)}};return {mapValue:{fields:fields(v)}}}
function fields(o){return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,val(v)]))}
function unval(v){if('stringValue'in v)return v.stringValue;if('booleanValue'in v)return v.booleanValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;if('arrayValue'in v)return (v.arrayValue.values||[]).map(unval);if('mapValue'in v)return unfields(v.mapValue.fields||{});if('timestampValue'in v)return v.timestampValue;return null}
function unfields(x){return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,unval(v)]))}
function fromDoc(d){return d?{id:d.name.split('/').pop(),updated:d.updateTime,...unfields(d.fields||{})}:null}
async function jsonFetch(url,opts){const r=await fetch(url,opts);let b;try{b=await r.json()}catch{b={}}if(!r.ok){const e=Error(r.status===403?'لا توجد صلاحية للوصول':r.status===429?'تم بلوغ حد الخدمة المجانية؛ حاول لاحقاً':r.status===401?'انتهت جلسة الدخول':'تعذّر إتمام الطلب السحابي');e.status=r.status;e.firebaseStatus=b.error?.status||b.error?.message;throw e}return b}
async function signIn(email,password){const r=await jsonFetch(authBase+'signInWithPassword'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});return {uid:r.localId,tok:r.idToken,rt:r.refreshToken,exp:Date.now()+Number(r.expiresIn)*1000}}
async function anonymous(){const r=await jsonFetch(authBase+'signUp'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"returnSecureToken":true}'});return {uid:r.localId,tok:r.idToken,rt:r.refreshToken,exp:Date.now()+Number(r.expiresIn)*1000}}
function validSaved(x){return !!(x&&typeof x.uid==='string'&&x.uid.length>0&&x.uid.length<200&&typeof x.email==='string'&&x.email.includes('@')&&x.email.length<320&&typeof x.rt==='string'&&x.rt.length>0&&x.rt.length<=16384)}
async function savedSession(action,value){
 if(cfg.entry==='parent'||cfg.entry==='student')return {ok:false};
 if(cfg.entry==='admin'&&typeof window!=='undefined'&&window.parent!==window){
  return new Promise(resolve=>{
   const c=new MessageChannel();let done=false;const finish=x=>{if(done)return;done=true;clearTimeout(timer);c.port1.close();resolve(x||{ok:false})};
   const timer=setTimeout(()=>finish({ok:false}),4000);
   c.port1.onmessage=e=>finish(e.data);
   try{window.parent.postMessage({type:'omar-management-remember',nonce:cfg.nonce,action,...(action==='write'?{value}: {})},'*',[c.port2])}catch(_){finish({ok:false})}
  });
 }
 try{
  if(action==='read'){const x=JSON.parse(localStorage.getItem(REMEMBER_KEY)||'null');return {ok:true,value:validSaved(x)?x:null}}
  if(action==='write'&&validSaved(value)){localStorage.setItem(REMEMBER_KEY,JSON.stringify(value));return {ok:true}}
  if(action==='clear'){localStorage.removeItem(REMEMBER_KEY);return {ok:true}}
 }catch(_){}return {ok:false};
}
async function rememberAuth(){if(!auth?.email||role!=='admin'||!validSaved(auth))return false;
 const r=await savedSession('write',{uid:auth.uid,email:auth.email,rt:auth.rt});return !!r.ok}
function clearAuth(){epoch++;auth=null;role='';snapshot=revision=access=null;refreshJob=null;remembered=false;}
async function fresh(){
 if(!auth)err('سجل الدخول');if(auth.exp>Date.now()+60000)return auth.tok;if(!auth.rt)err('انتهت الجلسة');
 if(refreshJob)return refreshJob;const original=auth,version=epoch;
 const job=(async()=>{try{
  const r=await jsonFetch('https://securetoken.googleapis.com/v1/token'+key,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+enc(original.rt)});
  if(epoch!==version||!auth||r.user_id!==original.uid)err('الجلسة غير مطابقة');
  auth={...original,tok:r.id_token,rt:r.refresh_token||original.rt,exp:Date.now()+Number(r.expires_in)*1000};
  if(remembered&&role==='admin')await rememberAuth();return auth.tok;
 }catch(e){if(epoch===version&&[400,401,403].includes(e.status)){if(remembered)await savedSession('clear');clearAuth();}throw e}})();
 refreshJob=job;try{return await job}finally{if(refreshJob===job)refreshJob=null}
}
async function restoreRemembered(){
 if(restoreAttempt||cfg.entry==='student'||cfg.entry==='parent')return false;restoreAttempt=true;
 const s=await savedSession('read');if(!s.ok||!validSaved(s.value))return false;
 auth={...s.value,tok:'',exp:0};remembered=true;
 try{const who=await identity();if(who.role!=='admin'){await savedSession('clear');clearAuth();return false}
  remembered=await rememberAuth();return true;
 }catch(e){if([400,401,403].includes(e.status)||/الحساب غير مرتبط/.test(e.message)){await savedSession('clear');clearAuth();return false}
  clearAuth();throw Error('تعذّر استعادة الدخول المحفوظ؛ تحقق من الاتصال وأعد فتح البوابة.');}
}

async function rest(url,method='GET',body){return jsonFetch(url,{method,headers:{Authorization:'Bearer '+await fresh(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})}
async function get(col,id,hide403=false){try{return fromDoc(await rest(base+'/'+col+'/'+enc(id)))}catch(e){if(e.status===404||(hide403&&e.status===403))return null;throw e}}
async function list(col){let pageToken='',out=[];do{const r=await rest(base+'/'+col+'?pageSize=300'+(pageToken?'&pageToken='+enc(pageToken):''));out.push(...(r.documents||[]).map(fromDoc));pageToken=r.nextPageToken||'';if(out.length>5000)err('البيانات كبيرة؛ يلزم توسيع طبقة الأرشفة')}while(pageToken);return out}
const write=(col,id,data,pre)=>({update:{name:root+'/'+col+'/'+id,fields:fields(data)},...(pre?{currentDocument:pre}:{})});
const remove=(col,id)=>({delete:root+'/'+col+'/'+id});
async function commit(writes){if(writes.length>450)err('قسّم العملية إلى دفعات أصغر');const body={writes};if(new TextEncoder().encode(JSON.stringify(body)).length>8000000)err('العملية كبيرة جداً');return rest(base+':commit','POST',body)}
const PRIVATE='managementPrivateV1',ACCESS='managementAccessV1',STUDENT='managementStudentV1',REQUEST='managementRequestsV1',APPLICATION='managementApplicationsV1';
async function loadState(){const rev=await get(PRIVATE,'revision');if(snapshot&&revision?.updated===rev?.updated)return snapshot;for(let tries=0;tries<3;tries++){const before=await get(PRIVATE,'revision'),docs=await list(PRIVATE),after=await get(PRIVATE,'revision');if(before?.updated!==after?.updated)continue;const payloads=Object.fromEntries(docs.filter(d=>d.id!=='revision'&&typeof d.payload==='string').map(d=>[d.id,d.payload]));snapshot=core.unshard(payloads);revision=after;return snapshot}err('تغيرت البيانات أثناء التحميل؛ حاول مجدداً')}
function payload(value){const text=JSON.stringify(value);if(new TextEncoder().encode(text).length>600000)err('هذا السجل بلغ حد حجم النسخة؛ أرشف البيانات قبل المتابعة');return {payload:text}}
async function saveState(old,result){const before=core.shards(old),next=core.shards(result.state),writes=[];for(const [id,s] of Object.entries(next)){if(before[id]===s)continue;if(new TextEncoder().encode(s).length>600000)err('بلغ أحد أقسام الأرشيف الحد التجريبي');writes.push(write(PRIVATE,id,{payload:s}))}for(const id of Object.keys(before))if(!(id in next))writes.push(remove(PRIVATE,id));for(const sid of new Set(result.affected))writes.push(write(STUDENT,sid,payload(core.profile(result.state,sid))));writes.push(write(PRIVATE,'revision',{nonce:crypto.randomUUID()},revision?{updateTime:revision.updated}:{exists:false}));try{await commit(writes)}catch(e){snapshot=revision=null;throw e}snapshot=revision=null;return {ok:true,id:result.id}}
async function identity(){
 if(!auth)err('سجل الدخول');
 // The existing password-authenticated administrator is authorized by Rules,
 // including before an optional managementControlV1/owner or revision document exists.
 if(auth.email){
   let permitted=false;
   try{await get(PRIVATE,'revision');permitted=true}catch(e){if(e.status!==403)throw e}
   if(permitted){role='admin';return {role,login:auth.email,students:[]}}
 }
 access=await get(ACCESS,auth.uid,true);
 if(!access?.active||!['student','parent'].includes(access.role)){role='';err('الحساب غير مرتبط؛ راجع الإدارة')}
 role=access.role;const profiles=await Promise.all(access.studentIds.map(id=>get(STUDENT,id)));
 return {role,login:access.login||'',students:profiles.filter(Boolean).map(x=>{const p=JSON.parse(x.payload);return {id:p.student.id,name:p.student.name}})}
}
async function embeddedSession(){
 if(!cfg.entry||cfg.entry!=='student'||window.parent===window)return null;
 return new Promise(resolve=>{
  const channel=new MessageChannel();let settled=false;
  const done=value=>{if(settled)return;settled=true;clearTimeout(timer);channel.port1.close();resolve(value)};
  const timer=setTimeout(()=>done(null),20000);
  channel.port1.onmessage=e=>done(e.data?.ok?e.data:null);
  try{window.parent.postMessage({type:'omar-management-session',nonce:cfg.nonce},'*',[channel.port2])}catch(_){done(null)}
 });
}
async function labLogin(){if(labAttempt)return;labAttempt=true;let a,s;
 if(cfg.entry==='parent'||cfg.entry==='admin')return;
 if(cfg.entry==='student'){const result=await embeddedSession();if(!result)err('تعذّر التحقق من كود المختبر؛ تأكد من الإنترنت وأعد المحاولة');a=result.auth;s=result.session;}
 else{try{a=JSON.parse(localStorage.getItem('omar_auth')||'null');s=JSON.parse(localStorage.getItem('omar_sess')||'null')}catch{}}
if(!a?.uid||!a.tok||!s?.code||s.trial||a.uid!==s.uid||s.groups?.includes('wb'))return;auth={uid:a.uid,tok:a.tok,rt:a.rt,exp:a.exp};
 try{await identity()}catch{
  const existing=await get(REQUEST,auth.uid,true);
  if(existing?.status==='approved')err('الربط موجود، لكن الكود موقوف أو منتهي أو الحساب معطل؛ راجع الإدارة.');
  if(existing?.status==='rejected'||existing?.status==='revoked')err('طلب ربط كود المختبر مرفوض أو ملغى؛ راجع الإدارة.');
  if(!existing){try{await commit([write(REQUEST,auth.uid,{code:normalize(s.code),status:'pending',created:now()},{exists:false})])}catch{err('تعذر ربط كود المختبر؛ تأكد من صلاحية الكود وراجع الإدارة.')}}
  err('طلب ربط كود المختبر قيد مراجعة الإدارة. بعد الموافقة أعد فتح الملف.');
 }}
async function getProfile(id){if(!access?.studentIds?.includes(id))err('غير مصرح');const d=await get(STUDENT,id);if(!d)err('الطالب غير موجود');return JSON.parse(d.payload)}
async function managedAccounts(){const docs=await list(ACCESS);return docs.flatMap(d=>d.studentIds.map(student_id=>({id:d.id,login:d.login,role:d.role,disabled:!d.active,student_id})))}
async function accountCreate(b){const d=await loadState(),s=d.students.find(v=>v.id===b.student_id);if(!s)err('الطالب غير موجود');if(b.role!=='parent')err('حساب الطالب يربط من كود المختبر بعد موافقة الإدارة');const login=normalize(b.login);if(!/^[A-Z0-9]{6,24}$/.test(login)||typeof b.password!=='string'||b.password.length<12)err('كود ولي الأمر أو كلمة المرور غير صالح');const r=await jsonFetch(authBase+'signUp'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:parentEmail(login),password:b.password,returnSecureToken:true})});await commit([write(ACCESS,r.localId,{role:'parent',login,studentIds:[s.id],active:true},{exists:false})]);return {ok:true}}
async function accountChange(p,b){const a=await get(ACCESS,b.id);if(!a)err('الحساب غير موجود');let studentIds=a.studentIds,active=a.active;
 if(p==='accounts/link'||p==='accounts/unlink'){if(a.role!=='parent')err('خاص بحساب ولي الأمر');const d=await loadState();if(!d.students.some(s=>s.id===b.student_id))err('طالب غير موجود');studentIds=p.endsWith('/link')?[...new Set([...studentIds,b.student_id])]:studentIds.filter(x=>x!==b.student_id)}
 else if(p==='accounts/disable'||p==='accounts/enable'){if(a.role==='student'&&p.endsWith('/enable')){const binding=await get(PRIVATE,'binding_'+a.studentIds[0]);if(binding?.device!==a.id)err('أعد ربط جهاز الطالب أولاً')}active=p.endsWith('/enable')}
 else err('تغيير كلمة المرور من Firebase Console في المسار المجاني');
 await commit([write(ACCESS,b.id,{role:a.role,login:a.login,studentIds,active},{updateTime:a.updated})]);return {ok:true}}
async function requestList(){const d=await loadState();return (await list(REQUEST)).map(r=>{const s=d.students.find(x=>x.code===r.code);return {id:r.id,firebase_uid:r.id,student_id:s?.id,name:s?.name||'طالب غير مسجل',code:r.code,status:r.status,created:r.created}})}
async function requestChange(p,b){const r=await get(REQUEST,b.id);if(!r)err('الطلب غير موجود');const d=await loadState(),s=d.students.find(x=>x.code===r.code&&!x.archived);let status='',writes=[];
 if(p==='lab/approve'){if(r.status!=='pending'||!s)err('أضف الطالب بالكود نفسه قبل الموافقة');const a=await get(ACCESS,b.id);if(a?.active)err('الجهاز مرتبط مسبقاً');if((await list(ACCESS)).some(x=>x.active&&x.role==='student'&&x.studentIds.includes(s.id)))err('الطالب مرتبط بجهاز آخر؛ ألغ الربط السابق');status='approved';writes.push(write(PRIVATE,'binding_'+s.id,{device:b.id},{exists:false}));writes.push(write(ACCESS,b.id,{role:'student',login:s.code,studentIds:[s.id],active:true},a?{updateTime:a.updated}:{exists:false}))}
 else if(p==='lab/reject'&&r.status==='pending')status='rejected';
 else if(p==='lab/revoke'&&r.status==='approved'){status='revoked';const a=await get(ACCESS,b.id);if(a){writes.push(write(ACCESS,b.id,{role:a.role,login:a.login,studentIds:a.studentIds,active:false},{updateTime:a.updated}));for(const sid of a.studentIds){const binding=await get(PRIVATE,'binding_'+sid);if(binding?.device===b.id)writes.push({delete:root+'/'+PRIVATE+'/binding_'+sid,currentDocument:{updateTime:binding.updated}})}}}
 else if(p==='lab/reopen'&&['rejected','revoked'].includes(r.status))status='pending';else err('حالة الطلب غير مناسبة');
 writes.push(write(REQUEST,b.id,{code:r.code,status,created:r.created},{updateTime:r.updated}));await commit(writes);return {ok:true}}
global.omarCloudApi=async function(route,b){
 const u=new URL(route,'https://local.invalid/'),p=u.pathname.slice(1),q=Object.fromEntries(u.searchParams);
 if(p==='login'){
  if(typeof b.login!=='string'||cfg.entry==='student')err('هذا المدخل مخصص لصاحب الحساب');
  const isEmail=b.login.includes('@');
  if(cfg.entry==='admin'&&!isEmail)err('أدخل البريد الإداري');
  if(cfg.entry==='parent'&&isEmail)err('أدخل كود ولي الأمر');
  const login=isEmail?b.login.trim():parentEmail(b.login);clearAuth();auth={...await signIn(login,b.password),email:login};restoreAttempt=true;
  try{const who=await identity();if(cfg.entry&&who.role!==cfg.entry)err('الحساب لا يملك صلاحية هذا المدخل');
   if(who.role==='admin'){if(b.remember===true||b.remember==='on')remembered=await rememberAuth();else await savedSession('clear')}
   return {...who,remembered};
  }catch(e){clearAuth();throw e}
 }
 if(p==='retry-student'&&cfg.entry==='student'){auth=null;access=null;role='';labAttempt=false;await labLogin();return identity()}

 if(p==='logout'){const clear=role==='admin'||remembered||cfg.entry==='admin';const result=clear?await savedSession('clear'):{ok:true};clearAuth();labAttempt=true;restoreAttempt=true;return {ok:true,cleared:result.ok}}
 if(p==='me'){if(!auth){if(!await restoreRemembered())await labLogin()}return {...await identity(),remembered}}
 if(p==='apply'){if(cfg.pilot)err('التسجيل العام مغلق أثناء الاختبار');if(!auth)auth=await anonymous();const n=String(b.name||'').trim(),c=String(b.contact||'').trim();if(!n||n.length>200||!c||c.length>160)err('بيانات غير صالحة');await commit([write(APPLICATION,auth.uid,{name:n,contact:c,status:'pending',created:now()},{exists:false})]);return {ok:true}}
 if(!auth)err('سجل الدخول');
 if(role!=='admin'){access=await get(ACCESS,auth.uid);if(!access?.active)err('انتهت صلاحية الحساب');if(p==='student'&&b===undefined)return getProfile(q.id);err('غير مصرح')}
 if(p==='accounts'&&b===undefined)return managedAccounts();
 if(p==='accounts')return accountCreate(b);
 if(p.startsWith('accounts/'))return accountChange(p,b);
 if(p==='lab/requests')return requestList();
 if(p.startsWith('lab/'))return requestChange(p,b);
 if(p==='applications'&&b===undefined)return list(APPLICATION);
 if(p==='applications/status'&&b){const a=await get(APPLICATION,b.id);if(!a||a.status!=='pending'||!['approved','rejected'].includes(b.status))err('الطلب غير متاح');await commit([write(APPLICATION,b.id,{name:a.name,contact:a.contact,created:a.created,status:b.status},{updateTime:a.updated})]);return {ok:true}}
 const state=await loadState();if(b===undefined)return core.read(state,p,q);return saveState(state,core.mutate(state,p,b));
};
})(globalThis);
