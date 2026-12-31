/* Pure, deterministic stage-one logic; no Firebase credentials and no network. */
(function(global){
'use strict';
const fail=m=>{throw Error(m)},str=(v,max=200)=>typeof v==='string'&&v.trim()&&v.trim().length<=max?v.trim():fail('تحقق من النص المطلوب'),opt=(v,max=500)=>v?str(v,max):'',int=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9?v:fail('المبلغ غير صالح'),day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:fail('تاريخ غير صحيح'),code=v=>str(v,24).toUpperCase().replaceAll('-',''),clone=v=>JSON.parse(JSON.stringify(v)),sum=(a,f)=>a.reduce((n,x)=>n+f(x),0);
const types=['groups','students','exams','grades','ledger','absences','events','notes','notifications','reports','audit','settings','messages'];
function empty(){return Object.fromEntries(types.map(t=>[t,[]]))}
function balance(d,id){const s=d.students.find(x=>x.id===id);if(!s)fail('الطالب غير موجود');const l=d.ledger.filter(x=>x.student_id===id&&!x.reversed_at),paid=sum(l.filter(x=>x.kind==='payment'),x=>x.amount),discount=sum(l.filter(x=>x.kind==='discount'),x=>x.amount);return {total:s.total,paid,discount,remaining:s.total-paid-discount}}
function profile(d,id,includeCode=false){
 const s=d.students.find(x=>x.id===id);if(!s)fail('الطالب غير موجود');const group=d.groups.find(x=>x.id===s.group_id);
 const grades=d.grades.filter(g=>g.student_id===id).map(g=>({g,e:d.exams.find(x=>x.id===g.exam_id)})).filter(({e})=>e?.published).map(({g,e})=>({title:e.title,kind:e.kind,day:e.day,max:e.max,score:g.score}));
 return {student:{id:s.id,name:s.name,...(includeCode?{code:s.code}:{}),group_id:s.group_id,group:group?.name||'',archived:s.archived},balance:balance(d,id),grades,absences:d.absences.filter(x=>x.student_id===id).map(({day,note})=>({day,note})),events:d.events.filter(x=>x.group_id&&x.group_id===s.group_id&&x.kind!=='personal'),payments:d.ledger.filter(x=>x.student_id===id).map(x=>({id:x.id,kind:x.kind,amount:x.amount,day:x.day,reversed:!!x.reversed_at})),notifications:d.notifications.filter(x=>x.student_id===id).slice(-100).reverse().map(({title,body,created})=>({title,body,created})),reports:d.reports.filter(x=>x.student_id===id&&x.status==='sent').map(({id,week_start,week_end,snapshot,comment})=>({id,week_start,week_end,snapshot,comment}))};
}
function read(d,p,query={}){switch(p){
 case 'dashboard':{const l=d.ledger.filter(x=>!x.reversed_at),income=sum(l.filter(x=>x.kind==='payment'),x=>x.amount),expenses=sum(l.filter(x=>x.kind==='expense'),x=>x.amount);return {income,expenses,net:income-expenses,remaining:sum(d.students,x=>balance(d,x.id).remaining),students:d.students.filter(x=>!x.archived).length,groups:d.groups.filter(x=>!x.archived).length}}
 case 'groups':return d.groups;
 case 'students':return d.students.map(s=>({...s,...balance(d,s.id),group_name:d.groups.find(g=>g.id===s.group_id)?.name||''}));
 case 'student':return profile(d,query.id,true);
 case 'exams':return d.exams.map(e=>({...e,group_name:d.groups.find(g=>g.id===e.group_id)?.name||''}));
 case 'grades':return d.grades.filter(g=>g.exam_id===query.id);
 case 'ledger':return d.ledger.map(x=>({...x,name:d.students.find(s=>s.id===x.student_id)?.name||''}));
 case 'absences':return d.absences.map(x=>({...x,name:d.students.find(s=>s.id===x.student_id)?.name||''}));
 case 'events':return d.events.map(x=>({...x,group_name:d.groups.find(g=>g.id===x.group_id)?.name||''}));
 case 'notes':return d.notes.map(x=>({...x,name:d.students.find(s=>s.id===x.student_id)?.name||''}));
 case 'reports':return d.reports.map(x=>({...x,name:d.students.find(s=>s.id===x.student_id)?.name||''}));
 case 'audit':return d.audit.slice(-300).reverse();
 case 'settings':return d.settings.find(x=>x.id==='layout')||{};
 default:fail('هذه الوظيفة غير مفعّلة في المسار السحابي الحالي');
}}
function mutate(before,p,b,{uuid=()=>crypto.randomUUID(),now=()=>new Date().toISOString()}={}){
 const d=clone(before),affected=new Set(),find=(t,id)=>d[t].find(x=>x.id===id)||fail('السجل غير موجود'),group=id=>{const g=find('groups',id);if(g.archived)fail('المجموعة مؤرشفة');return g},sid=id=>find('students',id),mark=id=>affected.add(id),create=(t,v)=>{const id=uuid();d[t].push({id,...v});return id},notify=(id,title,body)=>{create('notifications',{student_id:id,title,body,created:now()});mark(id)},members=id=>d.students.filter(s=>s.group_id===id&&!s.archived),validScore=(v,m)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=m?v:fail('درجة غير صالحة');let id=b.id;
 const addStudent=v=>{const c=code(v.code);if(!/^[A-Z0-9]{8,24}$/.test(c)||d.students.some(x=>x.code===c))fail('كود غير صالح أو مكرر');if(v.group_id)group(v.group_id);const id=create('students',{name:str(v.name),code:c,group_id:v.group_id||null,total:int(v.total),archived:0});mark(id);return id};
 switch(p){
 case 'groups':id=create('groups',{name:str(b.name),term:opt(b.term),archived:0});break;
 case 'groups/edit':{const g=group(id);g.name=str(b.name);g.term=opt(b.term);d.students.filter(s=>s.group_id===id).forEach(s=>mark(s.id));break}
 case 'groups/archive':find('groups',id).archived=1;break;
 case 'groups/restore':find('groups',id).archived=0;break;
 case 'students':id=addStudent(b);break;
 case 'students/import':if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>150)fail('الحد 150 طالباً في الدفعة السحابية');for(const r of b.rows)addStudent({...r,group_id:b.group_id});break;
 case 'students/edit':{const s=sid(id),v=int(b.total),bal=balance(d,id);if(v<bal.paid+bal.discount)fail('الكلي أقل من المدفوع والخصم');s.name=str(b.name);s.total=v;mark(id);break}
 case 'students/move':if(b.group_id)group(b.group_id);sid(id).group_id=b.group_id||null;mark(id);break;
 case 'students/archive':case 'students/restore':sid(id).archived=p.endsWith('archive')?1:0;mark(id);break;
 case 'exams':group(b.group_id);if(!['daily','term','cumulative'].includes(b.kind)||typeof b.max!=='number'||!Number.isFinite(b.max)||b.max<=0||b.max>100000)fail('امتحان غير صالح');id=create('exams',{group_id:b.group_id,title:str(b.title),kind:b.kind,day:day(b.day),max:b.max,published:0});break;
 case 'grades':{const e=find('exams',b.exam_id);if(e.published||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>150)fail('لا يمكن تعديل المسودة');const seen=new Set();for(const r of b.rows){const s=sid(r.student_id);if(s.archived||s.group_id!==e.group_id||seen.has(s.id))fail('طالب غير مطابق أو مكرر');seen.add(s.id);const g=d.grades.find(x=>x.exam_id===e.id&&x.student_id===s.id),score=validScore(r.score,e.max);if(g)g.score=score;else create('grades',{exam_id:e.id,student_id:s.id,score})}break}
 case 'exams/publish':{const e=find('exams',id),g=d.grades.filter(x=>x.exam_id===id);if(e.published||!g.length||g.length>150)fail('لا توجد درجات قابلة للنشر');e.published=1;g.forEach(x=>notify(x.student_id,'نتيجة امتحان',e.title+': '+x.score+'/'+e.max));break}
 case 'grades/correct':{const e=find('exams',b.exam_id),g=d.grades.find(x=>x.exam_id===e.id&&x.student_id===b.student_id);if(!g||!e.published)fail('درجة منشورة غير موجودة');const previous=g.score;g.score=validScore(b.score,e.max);if(previous===g.score)fail('الدرجة لم تتغير');create('audit',{action:'تصحيح درجة',subject:e.id+':'+g.student_id,old:previous,new:g.score,reason:str(b.reason,500),created:now()});notify(g.student_id,'تعديل درجة',e.title+': '+g.score+'/'+e.max);break}
 case 'ledger':{const kind=b.kind,amount=int(b.amount);if(!amount||!['payment','discount','expense'].includes(kind))fail('معاملة غير صالحة');const student_id=kind==='expense'?null:sid(b.student_id).id;if(student_id&&amount>balance(d,student_id).remaining)fail('المبلغ يتجاوز المتبقي');id=create('ledger',{student_id,kind,amount,day:day(b.day),note:opt(b.note)});if(student_id)notify(student_id,kind==='payment'?'دفعة مالية':'خصم','المبلغ: '+amount+' د.ع');break}
 case 'ledger/reverse':{const l=find('ledger',id);if(l.reversed_at)fail('معاملة ملغاة');l.reversed_at=now();l.reversal_reason=str(b.reason,500);if(l.student_id)notify(l.student_id,'تصحيح معاملة مالية','تم إلغاء معاملة '+l.amount+' د.ع');break}
 case 'absences':{const s=sid(b.student_id),date=day(b.day);if(d.absences.some(x=>x.student_id===s.id&&x.day===date))fail('الغياب مسجل');create('absences',{student_id:s.id,day:date,note:opt(b.note)});notify(s.id,'غياب',date);break}
 case 'absences/remove':{const s=sid(b.student_id);d.absences=d.absences.filter(x=>!(x.student_id===s.id&&x.day===b.day));notify(s.id,'تصحيح الغياب',day(b.day));break}
 case 'events':{if(!['lesson','exam','exception','personal'].includes(b.kind)||typeof b.start!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.start)||!Number.isFinite(Date.parse(b.start)))fail('موعد غير صالح');const gid=b.kind==='personal'?null:group(b.group_id).id;id=create('events',{group_id:gid,title:str(b.title),kind:b.kind,start:b.start,detail:opt(b.detail)});if(gid)members(gid).forEach(x=>notify(x.id,'موعد المجموعة',b.title+' — '+b.start));break}
 case 'notes':id=create('notes',{student_id:sid(b.student_id).id,body:str(b.body,4000),created:now()});break;
 case 'settings':if(!Array.isArray(b.hidden)||b.hidden.length>50||b.hidden.some(x=>typeof x!=='string'||x.length>80))fail('إعداد غير صالح');d.settings=[{id:'layout',hidden:b.hidden}];break;
 case 'reports/generate':{const start=day(b.week_start),end=day(b.week_end);if(start>end||Date.parse(end)-Date.parse(start)>6*86400000)fail('أسبوع غير صالح');for(const s of d.students.filter(x=>!x.archived)){if(d.reports.some(r=>r.student_id===s.id&&r.week_start===start&&r.week_end===end))continue;const q=profile(d,s.id);create('reports',{student_id:s.id,week_start:start,week_end:end,status:'draft',comment:'',snapshot:JSON.stringify({grades:q.grades.filter(x=>x.day>=start&&x.day<=end),absences:q.absences.filter(x=>x.day>=start&&x.day<=end),balance:q.balance})})}break}
 case 'reports/edit':{const r=find('reports',id);if(r.status!=='draft')fail('التقرير معتمد');r.comment=opt(b.comment,4000);break}
 case 'reports/send':if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>150)fail('حدد التقارير');for(const rid of new Set(b.ids)){const r=find('reports',rid);if(r.status!=='draft')fail('التقرير معتمد');r.status='sent';notify(r.student_id,'التقرير الأسبوعي',r.week_end)}break;
 default:fail('هذه الوظيفة غير مفعلة في المسار السحابي الحالي');
 }
 create('audit',{action:p,subject:String(id||b.student_id||b.exam_id||''),created:now()});
 return {state:d,affected:[...affected],id};
}
// Each private category is split across stable buckets; only changed buckets are written.
function shards(d){const m=new Map();for(const t of types)for(const r of d[t]){const key=t+'_'+String(r.id).replace(/[^a-z0-9]/gi,'').slice(0,2).padEnd(2,'0');if(!m.has(key))m.set(key,[]);m.get(key).push(r)}return Object.fromEntries([...m].map(([k,v])=>[k,JSON.stringify(v)]))}
function unshard(records){const d=empty();for(const [k,v] of Object.entries(records)){const t=k.slice(0,k.lastIndexOf('_'));if(!types.includes(t))continue;d[t].push(...JSON.parse(v))}return d}
const api={empty,balance,profile,read,mutate,shards,unshard};if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.OmarManagementCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
