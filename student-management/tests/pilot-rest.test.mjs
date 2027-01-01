import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
const core=readFileSync(new URL('../firebase-free/core.js',import.meta.url),'utf8'),api=readFileSync(new URL('../firebase-free/api.js',import.meta.url),'utf8');
test('pilot REST adapter: admin login and group creation, parent sees own profile, public registration disabled',async()=>{
 const root='projects/demo-omar-management/databases/(default)/documents';
 const docs=new Map(),str=s=>({stringValue:s}),out=(status,b)=>new Response(JSON.stringify(b),{status,headers:{'Content-Type':'application/json'}});
 const put=(key,fields)=>docs.set(key,{name:root+'/'+key,fields,updateTime:new Date().toISOString()});
 put('managementAccessV1/parent',{role:str('parent'),login:str('PARENT01'),active:{booleanValue:true},studentIds:{arrayValue:{values:[str('student-a')]}}});
 put('managementStudentV1/student-a',{payload:str(JSON.stringify({student:{id:'student-a',name:'طالب افتراضي'},balance:{total:100000,paid:20000,remaining:80000}}))});
 const calls=[];
 const mockFetch=async(url,o={})=>{
  calls.push(url);const u=new URL(url);
  if(u.hostname==='identitytoolkit.googleapis.com'&&u.pathname.endsWith('signInWithPassword')){
    const email=JSON.parse(o.body).email,uid=email==='admin@example.test'?'admin':email==='parent.parent01@omar-lab.invalid'?'parent':null;
    return uid?out(200,{localId:uid,idToken:uid+'-token',refreshToken:'synthetic',expiresIn:'3600'}):out(400,{});
  }
  assert.equal(u.hostname,'firestore.googleapis.com');
  const id=decodeURIComponent(u.pathname.split('/documents')[1].replace(/^\//,''));
  const isAdmin=o.headers?.Authorization==='Bearer admin-token',isParent=o.headers?.Authorization==='Bearer parent-token';
  if(id===':commit'){if(!isAdmin)return out(403,{});for(const w of JSON.parse(o.body).writes){if(w.update){const k=w.update.name.slice(root.length+1);put(k,w.update.fields)}else if(w.delete)docs.delete(w.delete.slice(root.length+1));}return out(200,{writeResults:[]})}
  if(!isAdmin&&!(isParent&&['managementAccessV1/parent','managementStudentV1/student-a'].includes(id)))return out(403,{});
  if(!id.includes('/'))return out(200,{documents:[...docs].filter(([key])=>key.startsWith(id+'/')).map(([,doc])=>doc)});
  return docs.has(id)?out(200,docs.get(id)):out(404,{});
 };
 const ctx=vm.createContext({OMAR_MANAGEMENT_FIREBASE:{enabled:true,projectId:'demo-omar-management',apiKey:'fake',pilot:true},fetch:mockFetch,crypto:{randomUUID},TextEncoder,URL,localStorage:{getItem:()=>null}});
 vm.runInContext(core,ctx);vm.runInContext(api,ctx);const call=ctx.omarCloudApi;
 assert.equal((await call('login',{login:'admin@example.test',password:'fake'})).role,'admin');
 assert.equal((await call('dashboard')).groups,0);
 await call('groups',{name:'مجموعة اختبار'});
 assert.equal((await call('groups'))[0].name,'مجموعة اختبار');
 assert.ok(docs.has('managementPrivateV1/revision'));
 await call('logout',{});assert.equal((await call('login',{login:'PARENT01',password:'fake'})).role,'parent');
 assert.equal((await call('student?id=student-a')).student.name,'طالب افتراضي');
 await assert.rejects(()=>call('student?id=student-b'),/غير مصرح/);
 await assert.rejects(()=>call('dashboard'),/غير مصرح/);
 await call('logout',{});await assert.rejects(()=>call('apply',{name:'test',contact:'test'}),/مغلق/);
 assert.ok(calls.length>6);
});
test('separate embedded entry modes reject cross-role sign-in and student uses private channel',async()=>{
 const root='projects/demo-omar-management/databases/(default)/documents',str=s=>({stringValue:s}),out=(status,b)=>new Response(JSON.stringify(b),{status});
 const mk=(key,fields)=>({name:root+'/'+key,fields});
 const seen=[];
 const mockFetch=async(url,o={})=>{
  const u=new URL(url);seen.push([u.hostname,u.pathname]);
  if(u.hostname==='identitytoolkit.googleapis.com'){
   const email=JSON.parse(o.body).email,uid=email==='admin@example.test'?'admin':'parent';return out(200,{localId:uid,idToken:uid+'-token',refreshToken:'synthetic',expiresIn:'3600'});
  }
  const id=decodeURIComponent(u.pathname.split('/documents/')[1]),who=o.headers?.Authorization;
  if(id==='managementPrivateV1/revision')return out(who==='Bearer admin-token'?404:403,{});
  if(id==='managementAccessV1/parent'&&who==='Bearer parent-token')return out(200,mk(id,{role:str('parent'),login:str('PARENT01'),active:{booleanValue:true},studentIds:{arrayValue:{values:[str('a')]}}}));
  if(id==='managementAccessV1/student'&&who==='Bearer student-token')return out(200,mk(id,{role:str('student'),login:str('TEST0001'),active:{booleanValue:true},studentIds:{arrayValue:{values:[str('a')]}}}));
  if(id==='managementStudentV1/a'&&['Bearer parent-token','Bearer student-token'].includes(who))return out(200,mk(id,{payload:str(JSON.stringify({student:{id:'a',name:'طالب اختبار'}}))}));
  return out(403,{});
 };
 const {MessageChannel}=await import('node:worker_threads');
 function context(entry){
  const parent={postMessage:(data,target,ports)=>{assert.equal(data.nonce,'nonce');assert.equal(data.type,'omar-management-session');ports[0].postMessage({ok:true,auth:{uid:'student',tok:'student-token',rt:'fake-refresh',exp:Date.now()+1000000},session:{uid:'student',code:'TEST0001',groups:['six'],trial:false}});ports[0].close()}};
  const ctx=vm.createContext({window:{parent},MessageChannel,setTimeout,clearTimeout,OMAR_MANAGEMENT_FIREBASE:{enabled:true,projectId:'demo-omar-management',apiKey:'fake',pilot:true,entry,nonce:'nonce'},fetch:mockFetch,crypto:{randomUUID},TextEncoder,URL,localStorage:{getItem:()=>null}});
  vm.runInContext(core,ctx);vm.runInContext(api,ctx);return ctx.omarCloudApi;
 }
 const admin=context('admin');await assert.rejects(()=>admin('login',{login:'PARENT01',password:'fake'}),/البريد/);assert.equal((await admin('login',{login:'admin@example.test',password:'fake'})).role,'admin');
 const parent=context('parent');await assert.rejects(()=>parent('login',{login:'admin@example.test',password:'fake'}),/كود ولي الأمر/);assert.equal((await parent('login',{login:'PARENT01',password:'fake'})).role,'parent');
 const student=context('student');await assert.rejects(()=>student('login',{login:'admin@example.test',password:'fake'}),/مخصص/);assert.equal((await student('me')).role,'student');assert.equal((await student('student?id=a')).student.name,'طالب اختبار');await assert.rejects(()=>student('student?id=b'),/غير مصرح/);
 assert.ok(seen.length>5);
});
