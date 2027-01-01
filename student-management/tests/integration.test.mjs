import {test} from 'node:test';import assert from 'node:assert/strict';import {patchLab} from '../integration/patch-lab.mjs';
test('staging integration uses same-origin route, guarded revision, keeps login and existing auth hooks',()=>{
 const original='<button id="lgb" type="button">دخول</button>\n lg.style.display=\'none\';annStart();welcome(s);daysLeft(s);';
 const patched=patchLab(original);assert.ok(patched.includes('/management/'));assert.ok(patched.includes('if(!s.trial'));assert.ok(patched.includes('annStart();welcome(s);daysLeft(s);'));assert.throws(()=>patchLab('unrecognized'));assert.throws(()=>patchLab(patched));
});
