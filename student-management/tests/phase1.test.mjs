import {test} from 'node:test';import assert from 'node:assert/strict';import {createApp} from '../server.mjs';import {readXlsx} from '../xlsx.mjs';import {execFileSync} from 'node:child_process';import {mkdtempSync,readFileSync,rmSync} from 'node:fs';import path from 'node:path';import {tmpdir} from 'node:os';
test('verified code linking requires teacher approval; single-use ticket, revocation, corrections',async()=>{
 const labOrigin='https://example.invalid',a=createApp({adminSecret:'Test-admin-secret-2026',labOrigin,verifyLabToken:async(t,c)=>t==='verified-token'&&c==='LAB00001'?{uid:'verified-device'}:null});
 await new Promise(r=>a.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+a.server.address().port;
 const call=async(p,b,c,expected=200,src=origin)=>{const r=await fetch(origin+'/api/'+p,{method:b===undefined?'GET':'POST',headers:{...(b===undefined?{}:{Origin:src,'Content-Type':'application/json'}),...(c?{Cookie:c}:{})},body:b===undefined?undefined:JSON.stringify(b)});const x=await r.json();assert.equal(r.status,expected,JSON.stringify(x));return {x,c:r.headers.get('set-cookie')?.split(';')[0]}};
 const post=async(p,b,c,expected=201)=>(await call(p,b,c,expected)).x;
 try{const admin=(await call('login',{login:'teacher',password:'Test-admin-secret-2026'})).c;
 const g=(await post('groups',{name:'Test'},admin)).id;const sid=(await post('students',{name:'Test student',code:'LAB00001',group_id:g,total:500000},admin)).id;
 await call('lab/exchange',{code:'LAB00001',idToken:'fake'},null,401,labOrigin);
 await call('lab/exchange',{code:'LAB00001',idToken:'verified-token'},null,403,'https://other.invalid');
 assert.equal((await call('lab/exchange',{code:'LAB00001',idToken:'verified-token'},null,202,labOrigin)).x.pending,true);
 const req=(await call('lab/requests',undefined,admin)).x[0];await post('lab/approve',{id:req.id},admin);
 const ticket=(await call('lab/exchange',{code:'LAB00001',idToken:'verified-token'},null,200,labOrigin)).x.ticket;
 const student=(await call('lab/consume',{ticket})).c;await call('lab/consume',{ticket},null,401);assert.equal((await call('me',undefined,student)).x.role,'student');await call('dashboard',undefined,student,403);
 const ex=(await post('exams',{group_id:g,title:'test',kind:'daily',day:'2026-12-31',max:20},admin)).id;
 await post('grades',{exam_id:ex,rows:[{student_id:sid,score:18}]},admin);await post('exams/publish',{id:ex},admin);await post('grades/correct',{exam_id:ex,student_id:sid,score:20,reason:'recount'},admin);
 assert.equal((await call('student?id='+sid,undefined,student)).x.grades[0].score,20);
 const l=(await post('ledger',{kind:'payment',student_id:sid,amount:125000,day:'2026-12-31'},admin)).id;await post('ledger/reverse',{id:l,reason:'wrong payment'},admin);assert.equal((await call('student?id='+sid,undefined,student)).x.balance.remaining,500000);
 await post('lab/revoke',{id:req.id},admin);await call('me',undefined,student,401);await call('lab/exchange',{code:'LAB00001',idToken:'verified-token'},null,202,labOrigin);
 }finally{a.close()}
});
test('actual XLSX workbook, Arabic text and zero, rejection of formulas',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'omar-xlsx-'));try{
 const input=path.join(dir,'real.xlsx'),formula=path.join(dir,'formula.xlsx');
 execFileSync('python3',['-c',"import openpyxl,sys; w=openpyxl.Workbook(); s=w.active; s.append(['الاسم','الكود','الدرجة']); s.append(['طالب تجريبي','ABC00001',0]); s.append(['طالب ثان','ABC00002',18.5]); w.save(sys.argv[1]); s['C2']='=1+1'; w.save(sys.argv[2])",input,formula]);
 assert.deepEqual(readXlsx(readFileSync(input)),[['الاسم','الكود','الدرجة'],['طالب تجريبي','ABC00001','0'],['طالب ثان','ABC00002','18.5']]);assert.throws(()=>readXlsx(readFileSync(formula)));assert.throws(()=>readXlsx(Buffer.from('not zip')));
 }finally{rmSync(dir,{recursive:true,force:true})}
});
