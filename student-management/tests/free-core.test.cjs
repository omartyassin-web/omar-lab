const {test}=require('node:test'),assert=require('node:assert/strict'),c=require('../firebase-free/core.js');
test('free Firebase adapter: admin state, isolated published projection, balance corrections, sharding',()=>{
 let d=c.empty(),seq=0;const opts={uuid:()=>('000000'+(++seq)).slice(-6),now:()=> '2026-12-31T12:00:00Z'};
 const act=(p,b)=>{const r=c.mutate(d,p,b,opts);d=r.state;return r};
 const a=act('groups',{name:'مجموعة اختبار'}).id,b=act('groups',{name:'مجموعة ثانية'}).id;
 const s=act('students',{name:'طالب 1',code:'TEST0001',group_id:a,total:500000}).id,t=act('students',{name:'طالب 2',code:'TEST0002',group_id:b,total:200000}).id;
 act('notes',{student_id:s,body:'SECRET-TEACHER'});
 const e=act('exams',{group_id:a,title:'امتحان',kind:'daily',day:'2026-12-31',max:20}).id;
 assert.throws(()=>act('grades',{exam_id:e,rows:[{student_id:t,score:18}]}));
 act('grades',{exam_id:e,rows:[{student_id:s,score:19}]});assert.equal(c.profile(d,s).grades.length,0);
 act('exams/publish',{id:e});assert.equal(c.profile(d,s).grades[0].score,19);assert.equal(c.profile(d,t).grades.length,0);
 act('grades/correct',{exam_id:e,student_id:s,score:20,reason:'مراجعة'});assert.equal(c.profile(d,s).grades[0].score,20);
 const pay=act('ledger',{kind:'payment',student_id:s,amount:150000,day:'2026-12-31'}).id;act('ledger',{kind:'discount',student_id:s,amount:50000,day:'2026-12-31'});
 assert.deepEqual(c.profile(d,s).balance,{total:500000,paid:150000,discount:50000,remaining:300000});act('ledger/reverse',{id:pay,reason:'خطأ'});assert.equal(c.profile(d,s).balance.remaining,450000);
 act('events',{kind:'personal',title:'SECRET-PERSONAL',start:'2026-12-31T11:00'});act('events',{kind:'lesson',group_id:a,title:'درس',start:'2026-12-31T11:00'});
 const view=JSON.stringify(c.profile(d,s));assert.ok(!view.includes('SECRET'));assert.ok(!view.includes('TEST0001'));assert.equal(c.profile(d,t).events.length,0);
 act('reports/generate',{week_start:'2026-12-27',week_end:'2026-12-31'});assert.equal(c.profile(d,s).reports.length,0);act('reports/send',{ids:[d.reports.find(x=>x.student_id===s).id]});assert.equal(c.profile(d,s).reports.length,1);
 const packed=c.shards(d);assert.deepEqual(c.unshard(packed),d);
});
