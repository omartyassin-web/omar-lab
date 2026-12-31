import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeRules} from '../firebase-free/merge-rules.mjs';
const old=`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() { return request.auth.uid == 'test-admin'; }
    function signed() { return request.auth != null; }
    function codeDoc(c) { return get(/databases/$(database)/documents/codes/$(c)).data; }
    function okCode(c) { return signed(); }
    match /codes/{c} { allow get: if signed(); }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
`;
test('merge preserves every original byte and refuses duplicate or ambiguous wildcard merges',()=>{
 const merged=mergeRules(old);
 const start=merged.indexOf('    // ===== إدارة المركز التدريسي'),end=merged.indexOf('    match /{document=**}');
 assert.equal(merged.slice(0,start)+merged.slice(end),old);
 assert.equal((merged.match(/match \/management/g)||[]).length,6);
 assert.throws(()=>mergeRules(merged));
 assert.throws(()=>mergeRules(old.replace('    match /codes/{c}','    match /{name=**}')));
 const rules=readFileSync(new URL('../firebase-free/firestore.matches.rules',import.meta.url),'utf8');
 assert.match(rules,/managementMembership\(\)\.active == true/);
 assert.match(rules,/validManagementCode\(managementMembership\(\)\.login\)/);
 assert.match(rules,/validManagementDevice\(d\.login, device\)/);
 assert.match(rules,/codeDoc\(c\)\.locked == false/);
 assert.match(rules,/codeDoc\(c\)\.exp > request.time/);
});

test('insertion preserves all fragment bytes, including regex end anchor',()=>{
 const fragment=readFileSync(new URL('../firebase-free/firestore.matches.rules',import.meta.url),'utf8');
 const marker='    match /{document=**} {\n      allow read, write: if false;\n    }';
 const insert='    // ===== إدارة المركز التدريسي (مرحلة أولى) =====\n'+fragment.trimEnd().split('\n').map(s=>'    '+s).join('\n')+'\n\n';
 const idx=old.indexOf(marker);
 const merged=mergeRules(old);
 assert.equal(merged,old.slice(0,idx)+insert+old.slice(idx));
 assert.ok(merged.includes("c.matches('^[A-Z0-9]{8,24}$')"));
});
