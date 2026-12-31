import {before,after,test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,updateDoc,Timestamp} from 'firebase/firestore';
import {mergeRules} from '../merge-rules.mjs';
// Exact original source stays private. Replace only its admin UID for a fully isolated demo project.
const src=process.env.OMAR_ORIGINAL_RULES_FILE;
if(!src||!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Set OMAR_ORIGINAL_RULES_FILE and start a local Firestore emulator; no live endpoints are permitted.');
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))throw Error('Local emulator only');
const original=readFileSync(src,'utf8').replace(/(request\.auth\.uid\s*==\s*)'[^']+'/,"$1'management-emulator-admin'");
let env;
const context=(uid,provider='anonymous')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider,identities:{}}}).firestore();
const allowedDoc=(db,path)=>assertSucceeds(getDoc(doc(db,path)));
const deniedDoc=(db,path)=>assertFails(getDoc(doc(db,path)));
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-omar-management',firestore:{rules:mergeRules(original)}});
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();
 const codeData=(devices,more={})=>({locked:false,devices,max:1,groups:['six'],trial:0,...more});
 for(const [path,data] of Object.entries({
  'codes/TEST0001':codeData(['student-a']),
  'codes/TEST0002':codeData(['student-b']),
  'codes/TEST0003':codeData(['student-locked'],{locked:true}),
  'codes/TEST0004':codeData(['student-expired'],{exp:Timestamp.fromMillis(1000)}),
  'codes/TEST0005':codeData(['student-trial'],{trial:3}),
  'managementPrivateV1/revision':{nonce:'synthetic'},
  'managementStudentV1/a':{payload:'{"name":"Synthetic A"}'},
  'managementStudentV1/b':{payload:'{"name":"Synthetic B"}'},
  'managementAccessV1/student-a':{role:'student',login:'TEST0001',studentIds:['a'],active:true},
  'managementAccessV1/student-b':{role:'student',login:'TEST0002',studentIds:['b'],active:true},
  'managementAccessV1/student-locked':{role:'student',login:'TEST0003',studentIds:['a'],active:true},
  'managementAccessV1/student-expired':{role:'student',login:'TEST0004',studentIds:['a'],active:true},
  'managementAccessV1/student-trial':{role:'student',login:'TEST0005',studentIds:['a'],active:true},
  'managementAccessV1/parent-a':{role:'parent',login:'PARENT01',studentIds:['a'],active:true},
  'managementAccessV1/disabled-parent':{role:'parent',login:'PARENT02',studentIds:['a'],active:false}
 }))await setDoc(doc(db,path),data);
 });
});
after(async()=>{await env?.cleanup()});
test('teacher password account alone gets admin state, never anonymous teacher or parent',async()=>{
 await allowedDoc(context('management-emulator-admin','password'),'managementPrivateV1/revision');
 await deniedDoc(context('management-emulator-admin'),'managementPrivateV1/revision');
 await deniedDoc(context('parent-a','password'),'managementPrivateV1/revision');
 await deniedDoc(env.unauthenticatedContext().firestore(),'managementPrivateV1/revision');
});
test('student sees own profile only; no list, mutation, cross-student, private admin reads',async()=>{
 const db=context('student-a');
 await allowedDoc(db,'managementStudentV1/a');
 await deniedDoc(db,'managementStudentV1/b');
 await assertFails(getDocs(collection(db,'managementStudentV1')));
 await assertFails(updateDoc(doc(db,'managementStudentV1/a'),{payload:'tampered'}));
 await assertFails(updateDoc(doc(db,'managementAccessV1/student-a'),{studentIds:['a','b']}));
 await deniedDoc(db,'managementPrivateV1/revision');
});
test('current code lock, expiration, trial, device removal and parent provider/active state',async()=>{
 for(const id of ['student-locked','student-expired','student-trial'])await deniedDoc(context(id),'managementStudentV1/a');
 await allowedDoc(context('parent-a','password'),'managementStudentV1/a');
 await deniedDoc(context('parent-a','password'),'managementStudentV1/b');
 await deniedDoc(context('parent-a'),'managementStudentV1/a');
 await deniedDoc(context('disabled-parent','password'),'managementStudentV1/a');
 await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'codes/TEST0002'),{devices:[]}));
 await deniedDoc(context('student-b'),'managementStudentV1/b');
});
test('binding request bound to actual UID and active nontrial code',async()=>{
 const request=code=>({code,status:'pending',created:'2026-12-31T10:00:00Z'});
 await assertSucceeds(setDoc(doc(context('student-a'),'managementRequestsV1/student-a'),request('TEST0001')));
 await assertFails(setDoc(doc(context('other'),'managementRequestsV1/other'),request('TEST0001')));
 await assertFails(setDoc(doc(context('student-locked'),'managementRequestsV1/student-locked'),request('TEST0003')));
 await assertFails(setDoc(doc(context('student-trial'),'managementRequestsV1/student-trial'),request('TEST0005')));
});
