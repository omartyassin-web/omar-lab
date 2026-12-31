const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {inlinePortal,hostBlock,patchIntegrated}=require('../integration/patch-integrated.cjs');
const read=p=>fs.readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
const host=read('integration/management-host.js');
test('exact reversible release patch, fixed CSP and no externally loaded portal script',()=>{
 const portal=inlinePortal({css:read('public/styles.css'),core:read('firebase-free/core.js'),api:read('firebase-free/api.js'),xlsx:read('firebase-free/xlsx-browser.js'),app:read('public/app.js'),projectId:'demo-omar-management',apiKey:'public'});
 assert.equal(portal.split('__OMAR_ENTRY_MODE__').length,2);assert.equal(portal.split('__OMAR_ENTRY_NONCE__').length,2);assert.ok(portal.includes("connect-src https://firestore.googleapis.com"));
 assert.doesNotMatch(portal,/<script\s+src=/i);assert.doesNotMatch(portal,/localhost|127\.0\.0\.1/);
 const block=hostBlock(host,portal),base='<meta name="omar-lab-version" content="1"><button id="lgb" type="button">دخول</button><script>lg.style.display=\'none\';annStart();const selector="#omarLocationModal:not([hidden])";</script>';
 const out=patchIntegrated(base,block,1,2);assert.ok(out.includes('id="omarManagementParent"')&&out.includes('#omarManagementOverlay'));assert.throws(()=>patchIntegrated(out,block,2,3));assert.throws(()=>patchIntegrated('bad',block,1,2));
 const scripts=[...portal.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.equal(scripts.length,5);for(const script of scripts)new vm.Script(script);
});
test('host visibility, lazy iframe, close, trusted-frame-only handoff',async()=>{
 const ids=new Map(),listeners={};
 function node(tag){return {tag,children:[],attrs:{},style:{},contentWindow:tag==='iframe'?{}:undefined,addEventListener(k,fn){this[k]=fn},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},append(...ns){for(const n of ns)this.appendChild(n)},appendChild(n){this.children.push(n);n.parent=this;if(n.id)ids.set(n.id,n);return n},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);if(this.id)ids.delete(this.id)},querySelector(k){this.nodes??={};return this.nodes[k]??=(node(k))},focus(){}}}
 const body=node('body'),cls=node('div'),parent=node('button');cls.id='cls';parent.id='omarManagementParent';body.append(cls,parent);
 const win={addEventListener(k,fn){listeners[k]=fn}};
 const document={body,activeElement:null,getElementById:id=>ids.get(id),createElement:node,addEventListener(k,fn){listeners[k]=fn}};
 const ctx=vm.createContext({window:win,document,crypto:{getRandomValues:a=>a.fill(123)},Uint32Array});
 const script=host.replace('__OMAR_PORTAL_PAYLOAD__',()=>JSON.stringify('entry=__OMAR_ENTRY_MODE__;nonce=__OMAR_ENTRY_NONCE__'));
 vm.runInContext(script,ctx);assert.equal(ids.has('omarManagementOverlay'),false);assert.equal(ids.has('omarManagementCard'),false);
 const auth=async()=>({uid:'student',tok:'fake-token',rt:'fake-refresh',exp:Date.now()+60000});
 win.__omarManagementInstall({uid:'student',code:'TEST0001',trial:false,groups:['six']},auth);
 assert.equal(ids.get('omarManagementCard').querySelector('b').textContent,'ملفي الدراسي');
 ids.get('omarManagementCard').click();let box=ids.get('omarManagementOverlay'),f=box.children[1];assert.match(f.srcdoc,/entry=student/);assert.doesNotMatch(f.srcdoc,/fake-token/);
 const nonce=f.srcdoc.split('nonce=')[1];const messages=[];const port={postMessage:x=>messages.push(x),close(){}};
 await listeners.message({source:{},data:{type:'omar-management-session',nonce},ports:[port]});assert.equal(messages.length,0);
 await listeners.message({source:f.contentWindow,data:{type:'omar-management-session',nonce:'wrong'},ports:[port]});assert.equal(messages.length,0);
 await listeners.message({source:f.contentWindow,data:{type:'omar-management-session',nonce},ports:[port]});assert.equal(messages[0].auth.tok,'fake-token');
 assert.equal(win.__omarCloseManagement(),true);assert.equal(ids.has('omarManagementOverlay'),false);
 win.__omarManagementInstall({uid:'teacher',code:'TEACHER1',groups:['wb']},auth);assert.equal(ids.get('omarManagementCard').querySelector('b').textContent,'إدارة المركز');
 ids.get('omarManagementCard').click();box=ids.get('omarManagementOverlay');f=box.children[1];assert.match(f.srcdoc,/entry=admin/);await listeners.message({source:f.contentWindow,data:{type:'omar-management-session',nonce:f.srcdoc.split('nonce=')[1]},ports:[port]});assert.equal(messages.length,1);
 win.__omarCloseManagement();win.__omarManagementInstall({uid:'test',trial:true,groups:['six']},auth);assert.equal(ids.has('omarManagementCard'),false);
 parent.click();box=ids.get('omarManagementOverlay');assert.match(box.children[1].srcdoc,/entry=parent/);win.__omarCloseManagement();
});
