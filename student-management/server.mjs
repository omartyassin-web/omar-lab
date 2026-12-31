import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {readXlsx} from './xlsx.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
const uid=()=>randomUUID(), now=()=>new Date().toISOString();
const hash=s=>createHash('sha256').update(s).digest('hex');
const secret=s=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(s,salt,64).toString('hex')};
const check=(s,encoded)=>{const [salt,h]=encoded.split(':');if(!salt||!h)return false;return timingSafeEqual(Buffer.from(h,'hex'),scryptSync(s,salt,64))};
const str=(v,max=200)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,'تحقق من النص المطلوب');return v.trim()};
const empty=(v,max=500)=>v==null||v===''?'':str(v,max);
const num=(v,min=0,max=1e9,integer=false)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isSafeInteger(v)))fail(400,'قيمة رقمية غير صالحة');return v};
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail(400,'تاريخ غير صالح');return v};
const code=v=>str(v,64).toUpperCase();
const json=(r,status,body,cookie)=>{r.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})});r.end(JSON.stringify(body))};
async function body(req,limit=500000){let data='';for await(const chunk of req){data+=chunk;if(data.length>limit)fail(413,'الملف أكبر من الحد المسموح')}try{return JSON.parse(data||'{}')}catch{fail(400,'بيانات غير صالحة')}}
export function createApp({dbPath=':memory:',adminLogin='teacher',adminSecret,secure=false,origin,labPreviewPath,labOrigin,verifyLabToken}={}){
 if(secure&&(!origin||!origin.startsWith('https://')||labPreviewPath))throw Error('HTTPS origin required; staging preview not permitted in secure mode');
 const db=new DatabaseSync(dbPath);db.exec('PRAGMA busy_timeout=5000;');db.exec(readFileSync(path.join(here,'schema.sql'),'utf8'));
 const all=(q,...v)=>db.prepare(q).all(...v), get=(q,...v)=>db.prepare(q).get(...v), run=(q,...v)=>db.prepare(q).run(...v);
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const x=f();db.exec('COMMIT');return x}catch(e){db.exec('ROLLBACK');throw e}};
 if(!get("SELECT id FROM accounts WHERE role='admin'")){
   if(typeof adminSecret!=='string'||adminSecret.length<12)throw Error('Set ADMIN_SECRET (at least 12 characters) to initialize the local test administrator');
   run('INSERT INTO accounts(id,login,secret,role) VALUES(?,?,?,?)',uid(),code(adminLogin),secret(adminSecret),'admin');
 }
 const audit=(a,action,subject)=>run('INSERT INTO audit(actor,action,subject,created) VALUES(?,?,?,?)',a.id,action,subject,now());
 const student=id=>{const x=get('SELECT * FROM students WHERE id=?',id);if(!x)fail(404,'الطالب غير موجود');return x};
 const group=id=>{const x=get('SELECT * FROM groups WHERE id=?',id);if(!x||x.archived)fail(400,'المجموعة غير موجودة أو مؤرشفة');return x};
 const can=(a,id)=>a.role==='admin'||!!get('SELECT 1 FROM links WHERE account_id=? AND student_id=?',a.id,id);
 const allowed=(a,id)=>{if(!can(a,id))fail(403,'غير مصرح');return student(id)};
 const admin=a=>{if(a.role!=='admin')fail(403,'صلاحية المدرس مطلوبة')};
 const notify=(id,title,body)=>run('INSERT INTO notifications VALUES(?,?,?,?,?)',uid(),id,title,body,now());
 const totals=id=>{const s=student(id),r=get("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN amount ELSE 0 END),0) paid, COALESCE(SUM(CASE WHEN kind='discount' THEN amount ELSE 0 END),0) discount FROM ledger WHERE student_id=? AND NOT EXISTS(SELECT 1 FROM ledger_reversals v WHERE v.ledger_id=ledger.id)",id);return {total:s.total,paid:r.paid,discount:r.discount,remaining:s.total-r.paid-r.discount}};
 const detail=(a,id)=>{const s=allowed(a,id);return {student:{id:s.id,name:s.name,code:a.role==='admin'?s.code:undefined,group_id:s.group_id,group:s.group_id?get('SELECT name FROM groups WHERE id=?',s.group_id)?.name:'',archived:s.archived},balance:totals(id),
 grades:all('SELECT e.title,e.kind,e.day,e.max,g.score FROM grades g JOIN exams e ON e.id=g.exam_id WHERE g.student_id=? AND e.published=1 ORDER BY e.day DESC',id),
 absences:all('SELECT day,note FROM absences WHERE student_id=? ORDER BY day DESC',id),
 events: s.group_id?all("SELECT * FROM events WHERE group_id=? AND kind!='personal' ORDER BY start",s.group_id):[],
 payments:all("SELECT l.id,l.kind,l.amount,l.day,CASE WHEN v.ledger_id IS NULL THEN 0 ELSE 1 END reversed FROM ledger l LEFT JOIN ledger_reversals v ON v.ledger_id=l.id WHERE l.student_id=? ORDER BY l.day DESC",id),
 notifications:all('SELECT title,body,created FROM notifications WHERE student_id=? ORDER BY created DESC LIMIT 100',id),
 reports:all("SELECT id,week_start,week_end,snapshot,comment FROM reports WHERE student_id=? AND status='sent' ORDER BY week_end DESC",id)}};
 const attempts=new Map();const rate=(key,max=12)=>{const t=Date.now(),x=attempts.get(key);if(!x||x.until<t){if(attempts.size>10000)for(const [k,v] of attempts)if(v.until<t)attempts.delete(k); if(attempts.size>20000)fail(429,'حاول لاحقاً');attempts.set(key,{count:1,until:t+600000})}else if(++x.count>max)fail(429,'حاول لاحقاً')};
 const cookie=(v,age)=>'omar_admin_session='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
 const auth=req=>{const token=(req.headers.cookie||'').match(/(?:^|;\s*)omar_admin_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!token)fail(401,'سجّل الدخول');const a=get('SELECT a.id,a.login,a.role FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.hash=? AND s.expires>? AND a.disabled=0',hash(token),Date.now());if(!a)fail(401,'انتهت الجلسة');return {...a,token}};
 const session=(res,a,age=28800)=>{const token=randomBytes(32).toString('hex');run('DELETE FROM sessions WHERE expires<?',Date.now());run('INSERT INTO sessions VALUES(?,?,?)',hash(token),a.id,Date.now()+age*1000);return json(res,200,{role:a.role},cookie(token,age))};
 const revokeAccount=id=>{run('DELETE FROM sessions WHERE account_id=?',id);run('DELETE FROM lab_tickets WHERE account_id=?',id)};
 const labOff=()=>{if(!verifyLabToken||!labOrigin)fail(503,'الربط بكود المختبر غير مفعل في هذه البيئة')};
 const escapeCSV=v=>{const x=String(v??'');return '"'+(/^[=+@\-]/.test(x)?"'"+x:x).replaceAll('"','""')+'"';};
 const summary=()=>{const r=get("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN kind='expense' THEN amount ELSE 0 END),0) expenses FROM ledger WHERE NOT EXISTS(SELECT 1 FROM ledger_reversals v WHERE v.ledger_id=ledger.id)");return {...r,net:r.income-r.expenses,remaining:all('SELECT id FROM students').reduce((n,s)=>n+totals(s.id).remaining,0),students:get('SELECT COUNT(*) n FROM students WHERE archived=0').n,groups:get('SELECT COUNT(*) n FROM groups WHERE archived=0').n}};
 const routes=async(req,res,u)=>{
  const p=u.pathname,m=req.method;
  const expected=origin||((secure?'https':'http')+'://'+req.headers.host);
  if(p==='/api/lab/exchange'){
    labOff();if(req.headers.origin!==labOrigin)fail(403,'مصدر الربط غير مصرح');
    res.setHeader('Access-Control-Allow-Origin',labOrigin);res.setHeader('Vary','Origin');
    if(m==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'});return res.end()}
    if(m!=='POST'||!String(req.headers['content-type']).startsWith('application/json'))fail(403,'طلب غير موثوق');
    const b=await body(req);rate('lab:'+req.socket.remoteAddress,30);
    const c=code(b.code).replace(/-/g,'');if(!/^[A-Z0-9]{8,24}$/.test(c))fail(401,'تعذّر التحقق من الكود');
    const verified=await verifyLabToken(str(b.idToken,16384),c);
    if(!verified||typeof verified.uid!=='string'||verified.uid.length>128)fail(401,'تعذّر التحقق من جلسة المختبر');
    const studentRow=get('SELECT id FROM students WHERE code=? AND archived=0',c);
    if(!studentRow)fail(403,'تواصل مع الإدارة لتفعيل ملفك الدراسي');
    const result=tx(()=>{
      const link=get("SELECT l.*,a.role,a.disabled FROM lab_links l JOIN accounts a ON a.id=l.account_id WHERE l.firebase_uid=? AND l.student_id=?",verified.uid,studentRow.id);
      if(link&&link.role==='student'&&!link.disabled){
        run('DELETE FROM lab_tickets WHERE expires<? OR account_id=?',Date.now(),link.account_id);
        const ticket=randomBytes(32).toString('hex');run('INSERT INTO lab_tickets VALUES(?,?,?,?)',hash(ticket),link.account_id,verified.uid,Date.now()+60000);
        return {ticket};
      }
      const existing=get('SELECT status FROM lab_requests WHERE student_id=? AND firebase_uid=?',studentRow.id,verified.uid);
      if(!existing)run('INSERT INTO lab_requests(id,student_id,firebase_uid,created) VALUES(?,?,?,?)',uid(),studentRow.id,verified.uid,now());
      return {pending:true};
    });
    return json(res,result.pending?202:200,result);
  }
  if(m==='POST'&&(req.headers.origin!==expected||!String(req.headers['content-type']).startsWith('application/json')))fail(403,'طلب غير موثوق');
  if(p==='/api/lab/consume'&&m==='POST'){
    labOff();rate('consume:'+req.socket.remoteAddress,40);const b=await body(req);const ticket=str(b.ticket,64);if(!/^[a-f0-9]{64}$/.test(ticket))fail(401,'انتهى رابط الدخول');
    const a=tx(()=>{const x=get("SELECT a.id,a.role FROM lab_tickets t JOIN lab_links l ON l.firebase_uid=t.firebase_uid AND l.account_id=t.account_id JOIN accounts a ON a.id=t.account_id WHERE t.hash=? AND t.expires>? AND a.disabled=0 AND a.role='student'",hash(ticket),Date.now());if(!x)fail(401,'انتهى رابط الدخول أو تم استعماله');run('DELETE FROM lab_tickets WHERE hash=?',hash(ticket));return x});
    return session(res,a,1800);
  }
  if(p==='/api/login'&&m==='POST'){const b=await body(req);rate('login:'+req.socket.remoteAddress);const login=code(b.login).replace(/-/g,''),pw=str(b.password,256); const a=get('SELECT * FROM accounts WHERE login=? AND disabled=0',login);if(!a||!check(pw,a.secret))fail(401,'بيانات الدخول غير صحيحة'); return session(res,a)}
  if(p==='/api/apply'&&m==='POST'){rate('apply:'+req.socket.remoteAddress,5);const b=await body(req);run('INSERT INTO applications(id,name,contact,created) VALUES(?,?,?,?)',uid(),str(b.name),str(b.contact,160),now());return json(res,201,{ok:true})}
  const a=auth(req);
  if(p==='/api/logout'&&m==='POST'){run('DELETE FROM sessions WHERE hash=?',hash(a.token));return json(res,200,{ok:true},cookie('',0))}
  if(p==='/api/me'&&m==='GET')return json(res,200,{role:a.role,login:a.login,students:a.role==='admin'?[]:all('SELECT s.id,s.name FROM links l JOIN students s ON s.id=l.student_id WHERE l.account_id=?',a.id)});
  if(p==='/api/student'&&m==='GET')return json(res,200,detail(a,u.searchParams.get('id')));
  if(p==='/api/messages'&&m==='GET'){const id=u.searchParams.get('id');allowed(a,id);return json(res,200,a.role==='admin'?all('SELECT m.*,a.login FROM messages m JOIN accounts a ON a.id=m.account_id WHERE student_id=? ORDER BY created',id):all('SELECT from_role,body,created FROM messages WHERE student_id=? AND account_id=? ORDER BY created',id,a.id))}
  if(p==='/api/messages'&&m==='POST'){const b=await body(req);const id=str(b.student_id);allowed(a,id);let target=a.id;if(a.role==='admin'){target=str(b.account_id);if(!get('SELECT 1 FROM links WHERE account_id=? AND student_id=?',target,id))fail(400,'الحساب غير مرتبط بالطالب')}run('INSERT INTO messages VALUES(?,?,?,?,?,?)',uid(),id,target,a.role,str(b.body,4000),now());return json(res,201,{ok:true})}
  admin(a);
  if(m==='GET'){
    const list={
      '/api/dashboard':()=>summary(),
      '/api/groups':()=>all('SELECT * FROM groups ORDER BY archived,name'),
      '/api/students':()=>all('SELECT s.*,g.name group_name FROM students s LEFT JOIN groups g ON g.id=s.group_id ORDER BY s.archived,s.name').map(s=>({...s,...totals(s.id)})),
      '/api/exams':()=>all('SELECT e.*,g.name group_name FROM exams e JOIN groups g ON g.id=e.group_id ORDER BY day DESC'),
      '/api/grades':()=>all('SELECT * FROM grades WHERE exam_id=?',u.searchParams.get('id')),
      '/api/ledger':()=>all('SELECT l.*,s.name,v.reason reversal_reason,v.created reversed_at FROM ledger l LEFT JOIN students s ON s.id=l.student_id LEFT JOIN ledger_reversals v ON v.ledger_id=l.id ORDER BY day DESC'),
      '/api/absences':()=>all('SELECT a.*,s.name FROM absences a JOIN students s ON s.id=a.student_id ORDER BY day DESC'),
      '/api/events':()=>all('SELECT e.*,g.name group_name FROM events e LEFT JOIN groups g ON g.id=e.group_id ORDER BY start'),
      '/api/notes':()=>all('SELECT n.*,s.name FROM notes n JOIN students s ON s.id=n.student_id ORDER BY created DESC'),
      '/api/accounts':()=>all('SELECT a.id,a.login,a.role,a.disabled,l.student_id FROM accounts a JOIN links l ON l.account_id=a.id ORDER BY login'),
      '/api/lab/requests':()=>all('SELECT r.id,r.student_id,r.firebase_uid,r.created,r.status,s.name,s.code FROM lab_requests r JOIN students s ON s.id=r.student_id ORDER BY r.created DESC'),
      '/api/grade/revisions':()=>all('SELECT * FROM grade_revisions ORDER BY created DESC'),
      '/api/applications':()=>all('SELECT * FROM applications ORDER BY created DESC'),
      '/api/reports':()=>all('SELECT r.*,s.name FROM reports r JOIN students s ON s.id=r.student_id ORDER BY week_end DESC,s.name'),
      '/api/settings':()=>Object.fromEntries(all('SELECT * FROM settings').map(x=>[x.key,JSON.parse(x.value)])),
      '/api/audit':()=>all('SELECT action,subject,created FROM audit ORDER BY id DESC LIMIT 300')
    };if(list[p])return json(res,200,list[p]());
  }
  if(p==='/api/export/students'&&m==='GET'){
    const rows=all('SELECT s.*,g.name group_name FROM students s LEFT JOIN groups g ON g.id=s.group_id ORDER BY s.name').map(v=>({...v,...totals(v.id)}));
    const csv=[['الاسم','الكود','المجموعة','الكلي','المدفوع','الخصم','المتبقي'],...rows.map(x=>[x.name,x.code,x.group_name,x.total,x.paid,x.discount,x.remaining])].map(r=>r.map(escapeCSV).join(',')).join('\r\n');
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="students.csv"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end('\ufeff'+csv);
  }
  if(p==='/api/import/xlsx'&&m==='POST'){const d=await body(req,3000000);if(typeof d.data!=='string'||d.data.length>2800000||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.data))fail(400,'ملف غير صالح');return json(res,200,{rows:readXlsx(Buffer.from(d.data,'base64'))})}
  if(m!=='POST')fail(404,'المسار غير موجود');
  const b=await body(req);const out=tx(()=>{
   let id;
   switch(p){
    case '/api/groups':id=uid();run('INSERT INTO groups(id,name,term) VALUES(?,?,?)',id,str(b.name),empty(b.term));break;
    case '/api/groups/edit':id=str(b.id);group(id);run('UPDATE groups SET name=?,term=? WHERE id=?',str(b.name),empty(b.term),id);break;
    case '/api/groups/restore':id=str(b.id);if(!run('UPDATE groups SET archived=0 WHERE id=? AND archived=1',id).changes)fail(400,'المجموعة ليست مؤرشفة');break;
    case '/api/groups/archive':id=str(b.id);group(id);run('UPDATE groups SET archived=1 WHERE id=?',id);break;
    case '/api/students':id=uid();if(b.group_id)group(b.group_id);run('INSERT INTO students(id,name,code,group_id,total) VALUES(?,?,?,?,?)',id,str(b.name),code(b.code).replace(/-/g,''),b.group_id||null,num(b.total,0,1e9,true));break;
    case '/api/students/edit':{id=str(b.id);const s=student(id);const total=num(b.total,0,1e9,true),bal=totals(id);if(total<bal.paid+bal.discount)fail(400,'الكلي أقل من المدفوع والخصم');run('UPDATE students SET name=?,total=? WHERE id=?',str(b.name),total,id);break}
    case '/api/students/import':{if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>1000)fail(400,'قائمة الطلاب غير صالحة');if(b.group_id)group(b.group_id);const seen=new Set();for(const item of b.rows){const c=code(item.code).replace(/-/g,'');if(!/^[A-Z0-9]{8,24}$/.test(c)||seen.has(c)||get('SELECT 1 FROM students WHERE code=?',c))fail(400,'كود غير صالح أو مكرر: '+c);seen.add(c);run('INSERT INTO students(id,name,code,group_id,total) VALUES(?,?,?,?,?)',uid(),str(item.name),c,b.group_id||null,num(item.total,0,1e9,true))}id='import:'+b.rows.length;break}
    case '/api/students/restore':id=str(b.id);if(!run('UPDATE students SET archived=0 WHERE id=? AND archived=1',id).changes)fail(400,'الطالب ليس مؤرشفاً');break;
    case '/api/students/move':id=str(b.id);student(id);if(b.group_id)group(b.group_id);run('UPDATE students SET group_id=? WHERE id=?',b.group_id||null,id);break;
    case '/api/students/archive':id=str(b.id);student(id);run('UPDATE students SET archived=1 WHERE id=?',id);break;
    case '/api/accounts':{const s=student(str(b.student_id));if(!['student','parent'].includes(b.role))fail(400,'نوع الحساب غير صالح');id=uid();const login=code(b.login).replace(/-/g,'');const pw=str(b.password,256);if(pw.length<12)fail(400,'كلمة المرور لا تقل عن 12 محرفاً'); if(b.role==='student'&&login!==s.code)fail(400,'اسم دخول الطالب يجب أن يطابق كوده');run('INSERT INTO accounts(id,login,secret,role) VALUES(?,?,?,?)',id,login,secret(pw),b.role);run('INSERT INTO links VALUES(?,?)',id,s.id);break}
    case '/api/accounts/disable':{id=str(b.id);if(!run("UPDATE accounts SET disabled=1 WHERE id=? AND role!='admin'",id).changes)fail(400,'الحساب غير موجود');revokeAccount(id);break}
    case '/api/accounts/enable':{id=str(b.id);if(!run("UPDATE accounts SET disabled=0 WHERE id=? AND role!='admin'",id).changes)fail(400,'الحساب غير موجود');break}
    case '/api/accounts/reset':{id=str(b.id);const pw=str(b.password,256);if(pw.length<12||!run("UPDATE accounts SET secret=? WHERE id=? AND role!='admin'",secret(pw),id).changes)fail(400,'الحساب أو كلمة المرور غير صالحة');revokeAccount(id);break}
    case '/api/accounts/unlink':{id=str(b.id);if(!get("SELECT 1 FROM accounts WHERE id=? AND role='parent'",id))fail(400,'حساب غير صالح');run('DELETE FROM links WHERE account_id=? AND student_id=?',id,str(b.student_id));revokeAccount(id);break}
    case '/api/lab/approve':{
      id=str(b.id);const r=get("SELECT * FROM lab_requests WHERE id=? AND status='pending'",id);if(!r)fail(400,'الطلب غير متاح');
      const s=student(r.student_id);if(s.archived)fail(400,'الطالب مؤرشف');
      if(get('SELECT 1 FROM lab_links WHERE firebase_uid=? OR student_id=?',r.firebase_uid,s.id))fail(409,'يوجد ربط سابق؛ ألغِ الربط قبل الموافقة');
      let a=get("SELECT a.id,a.role,a.disabled FROM accounts a JOIN links l ON l.account_id=a.id WHERE a.login=? AND l.student_id=?",s.code,s.id);
      if(!a){const aid=uid();run('INSERT INTO accounts(id,login,secret,role) VALUES(?,?,?,?)',aid,s.code,secret(randomBytes(32).toString('hex')),'student');run('INSERT INTO links VALUES(?,?)',aid,s.id);a={id:aid,role:'student',disabled:0}}
      if(a.role!=='student'||a.disabled)fail(400,'حساب الطالب غير مفعّل');
      run('INSERT INTO lab_links VALUES(?,?,?,?)',r.firebase_uid,s.id,a.id,now());run("UPDATE lab_requests SET status='approved' WHERE id=?",id);break}
    case '/api/lab/reject':id=str(b.id);if(!run("UPDATE lab_requests SET status='rejected' WHERE id=? AND status='pending'",id).changes)fail(400,'الطلب غير متاح');break;
    case '/api/lab/revoke':{id=str(b.id);const r=get("SELECT * FROM lab_requests WHERE id=? AND status='approved'",id);if(!r)fail(400,'الربط غير متاح');const l=get('SELECT account_id FROM lab_links WHERE firebase_uid=? AND student_id=?',r.firebase_uid,r.student_id);if(l){revokeAccount(l.account_id);run('DELETE FROM lab_links WHERE firebase_uid=?',r.firebase_uid)}run("UPDATE lab_requests SET status='revoked' WHERE id=?",id);break}
    case '/api/lab/reopen':id=str(b.id);if(!run("UPDATE lab_requests SET status='pending' WHERE id=? AND status IN ('rejected','revoked')",id).changes)fail(400,'الطلب غير متاح');break;
    case '/api/accounts/link':{id=str(b.id);const parent=get("SELECT * FROM accounts WHERE role='parent' AND id=?",id);if(!parent)fail(400,'حساب ولي الأمر غير موجود');student(str(b.student_id));run('INSERT OR IGNORE INTO links VALUES(?,?)',id,b.student_id);break}
    case '/api/exams':id=uid();group(str(b.group_id));if(!['daily','term','cumulative'].includes(b.kind))fail(400,'نوع الامتحان غير صحيح');run('INSERT INTO exams(id,group_id,title,kind,day,max) VALUES(?,?,?,?,?,?)',id,b.group_id,str(b.title),b.kind,day(b.day),num(b.max,0.01,100000));break;
    case '/api/grades':{id=str(b.exam_id);const e=get('SELECT * FROM exams WHERE id=?',id);if(!e||e.published)fail(400,'امتحان غير موجود أو منشور');if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>1000)fail(400,'قائمة الدرجات غير صالحة');const seen=new Set();for(const row of b.rows){const s=student(str(row.student_id));if(s.group_id!==e.group_id||s.archived||seen.has(s.id))fail(400,'طالب غير مطابق للمجموعة أو مكرر'); seen.add(s.id);run('INSERT INTO grades VALUES(?,?,?) ON CONFLICT(exam_id,student_id) DO UPDATE SET score=excluded.score',id,s.id,num(row.score,0,e.max))}break}
    case '/api/grades/correct':{id=str(b.exam_id);const e=get('SELECT * FROM exams WHERE id=? AND published=1',id);const sid=str(b.student_id),g=get('SELECT score FROM grades WHERE exam_id=? AND student_id=?',id,sid);if(!e||!g)fail(400,'درجة منشورة غير موجودة');const n=num(b.score,0,e.max),reason=str(b.reason,500);if(n===g.score)fail(400,'الدرجة لم تتغير');run('INSERT INTO grade_revisions VALUES(?,?,?,?,?,?,?)',uid(),id,sid,g.score,n,reason,now());run('UPDATE grades SET score=? WHERE exam_id=? AND student_id=?',n,id,sid);notify(sid,'تعديل نتيجة امتحان',e.title+': '+n+'/'+e.max);break}
    case '/api/exams/publish':{id=str(b.id);const e=get('SELECT * FROM exams WHERE id=?',id);if(!e||e.published)fail(400,'الامتحان منشور أو غير موجود');const rows=all('SELECT * FROM grades WHERE exam_id=?',id);if(!rows.length)fail(400,'لا توجد درجات');run('UPDATE exams SET published=1 WHERE id=?',id);for(const x of rows)notify(x.student_id,'نتيجة امتحان',e.title+': '+x.score+'/'+e.max);break}
    case '/api/ledger':{id=uid();const kind=b.kind;if(!['payment','discount','expense'].includes(kind))fail(400,'نوع العملية غير صالح');const amount=num(b.amount,1,1e9,true);let sid=null;if(kind!=='expense'){sid=student(str(b.student_id)).id;if(amount>totals(sid).remaining)fail(400,'المبلغ يتجاوز المتبقي')}run('INSERT INTO ledger VALUES(?,?,?,?,?,?)',id,sid,kind,amount,day(b.day),empty(b.note));if(sid)notify(sid,kind==='payment'?'تسجيل دفعة':'تسجيل خصم','المبلغ: '+amount+' د.ع');break}
    case '/api/ledger/reverse':{id=str(b.id);const l=get('SELECT * FROM ledger WHERE id=?',id);if(!l||get('SELECT 1 FROM ledger_reversals WHERE ledger_id=?',id))fail(400,'المعاملة غير متاحة');run('INSERT INTO ledger_reversals VALUES(?,?,?)',id,str(b.reason,500),now());if(l.student_id)notify(l.student_id,'تصحيح معاملة مالية','تم إلغاء معاملة '+l.amount+' د.ع');break}
    case '/api/absences':id=student(str(b.student_id)).id;run('INSERT INTO absences VALUES(?,?,?)',id,day(b.day),empty(b.note));notify(id,'تسجيل غياب',b.day);break;
    case '/api/absences/remove':id=str(b.student_id);student(id);run('DELETE FROM absences WHERE student_id=? AND day=?',id,day(b.day));notify(id,'تصحيح سجل الغياب',b.day);break;
    case '/api/events':{id=uid();if(!['lesson','exam','exception','personal'].includes(b.kind))fail(400,'نوع الموعد غير صالح');let gid=null;if(b.kind!=='personal')gid=group(str(b.group_id)).id;const start=str(b.start,40);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)||!Number.isFinite(Date.parse(start)))fail(400,'موعد غير صالح');run('INSERT INTO events VALUES(?,?,?,?,?,?)',id,gid,str(b.title),b.kind,start,empty(b.detail));if(gid)for(const s of all('SELECT id FROM students WHERE group_id=? AND archived=0',gid))notify(s.id,'موعد المجموعة',b.title+' — '+start);break}
    case '/api/notes':id=uid();student(str(b.student_id));run('INSERT INTO notes VALUES(?,?,?,?)',id,b.student_id,str(b.body,4000),now());break;
    case '/api/reports/generate':{const ws=day(b.week_start),we=day(b.week_end);if(ws>we||Date.parse(we)-Date.parse(ws)>6*86400000)fail(400,'حدد أسبوعاً صالحاً');for(const s of all('SELECT id FROM students WHERE archived=0')){const d=detail(a,s.id);const snapshot={grades:d.grades.filter(x=>x.day>=ws&&x.day<=we),absences:d.absences.filter(x=>x.day>=ws&&x.day<=we),balance:d.balance};const x=get('SELECT status FROM reports WHERE student_id=? AND week_start=? AND week_end=?',s.id,ws,we);if(!x)run('INSERT INTO reports(id,student_id,week_start,week_end,snapshot) VALUES(?,?,?,?,?)',uid(),s.id,ws,we,JSON.stringify(snapshot));}id=ws;break}
    case '/api/reports/edit':id=str(b.id);if(!run("UPDATE reports SET comment=? WHERE id=? AND status='draft'",empty(b.comment,4000),id).changes)fail(400,'التقرير غير قابل للتعديل');break;
    case '/api/reports/send':{if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>1000)fail(400,'حدد التقارير');for(const rid of new Set(b.ids)){const r=get("SELECT * FROM reports WHERE id=? AND status='draft'",str(rid));if(!r)fail(400,'التقرير غير متاح');run("UPDATE reports SET status='sent' WHERE id=?",rid);notify(r.student_id,'التقرير الأسبوعي','تقرير الأسبوع '+r.week_start+' — '+r.week_end)}id=b.ids.join(',');break}
    case '/api/settings':{id='layout';if(!Array.isArray(b.hidden)||b.hidden.some(x=>typeof x!=='string'||x.length>80)||b.hidden.length>50)fail(400,'إعدادات غير صالحة');run("INSERT INTO settings VALUES('hidden',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",JSON.stringify(b.hidden));break}
    case '/api/applications/status':id=str(b.id);if(!['approved','rejected'].includes(b.status))fail(400,'حالة غير صالحة');if(!run("UPDATE applications SET status=? WHERE id=? AND status='pending'",b.status,id).changes)fail(400,'الطلب غير متاح');break;
    default:fail(404,'المسار غير موجود');
   }audit(a,p,id);return {ok:true,id};
  });return json(res,201,out);
 };
 const files={'/':'index.html','/index.html':'index.html','/styles.css':'styles.css','/app.js':'app.js','/management/':'index.html','/management/index.html':'index.html'};
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://local');
   if(u.pathname.startsWith('/api/'))return await routes(req,res,u);
   if(req.method==='GET'&&u.pathname==='/'&&labPreviewPath){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(readFileSync(labPreviewPath));}
   if(req.method!=='GET'||!files[u.pathname])return json(res,404,{error:'غير موجود'});
   const f=files[u.pathname];res.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'self'; form-action 'self'; base-uri 'none'; object-src 'none'",'X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});res.end(readFileSync(path.join(here,'public',f)));
 }catch(e){if(e.code==='ERR_SQLITE_ERROR'&&/UNIQUE constraint/.test(e.message))return json(res,409,{error:'هذا السجل موجود مسبقاً'});if(!Number.isInteger(e.code))console.error(e.code||'internal');json(res,Number.isInteger(e.code)?e.code:500,{error:Number.isInteger(e.code)?e.message:'تعذر إتمام العملية'})}});
 return {server,db,close:()=>{server.close();db.close()}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 // Local development only. No external listen; production requires a separately reviewed deployment.
 const dir=path.join(here,'.local');mkdirSync(dir,{recursive:true,mode:0o700});process.umask(0o077);
 const {server}=createApp({dbPath:path.join(dir,'pilot.sqlite'),adminLogin:process.env.ADMIN_LOGIN||'teacher',adminSecret:process.env.ADMIN_SECRET,labPreviewPath:process.env.LAB_PREVIEW_PATH});server.listen(Number(process.env.PORT)||8787,'127.0.0.1',()=>console.log('Local pilot http://127.0.0.1:'+server.address().port));
}
