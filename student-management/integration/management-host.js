/* Omar Lab student management: lazy, self-contained portal; never pass a token in a URL. */
(function(){
 'use strict';
 if(window.__omarManagementInstall)return;
 const PORTAL=__OMAR_PORTAL_PAYLOAD__;
 let current=null,refreshAuth=null,overlay=null,frame=null,mode='',nonce='',previousFocus=null,opening=0;
 const find=id=>document.getElementById(id);
 function modeFor(s){return s&&!s.trial&&Array.isArray(s.groups)&&s.groups.length?(s.groups.includes('wb')?'admin':'student'):''}
 function alive(s){return !!(s&&(!s.exp||Date.parse(s.exp)>Date.now()))}
 function close(){
  if(!overlay)return false;
  ++opening;overlay.remove();overlay=null;frame=null;mode='';nonce='';
  try{previousFocus?.focus()}catch(_){}
  previousFocus=null;return true;
 }
 window.__omarCloseManagement=close;
 // No network request or iframe is created until the user actually opens the portal.
 function open(entry){
  if(entry!=='parent'&&(modeFor(current)!==entry||!alive(current)))return;
  if(overlay)close();
  previousFocus=document.activeElement;mode=entry;nonce=Array.from(crypto.getRandomValues(new Uint32Array(4))).map(x=>x.toString(16)).join('-');++opening;
  const box=document.createElement('section');box.id='omarManagementOverlay';box.setAttribute('role','dialog');box.setAttribute('aria-label',entry==='admin'?'إدارة المركز التدريسي':entry==='student'?'ملفي الدراسي':'بوابة ولي الأمر');box.setAttribute('aria-modal','true');
  const bar=document.createElement('div');bar.className='om-management-bar';
  const button=document.createElement('button');button.type='button';button.textContent='→ رجوع إلى المختبر';button.addEventListener('click',close);
  const label=document.createElement('strong');label.textContent=box.getAttribute('aria-label');bar.append(button,label);
  const f=document.createElement('iframe');f.title=label.textContent;f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox');
  f.setAttribute('referrerpolicy','no-referrer');
  f.srcdoc=PORTAL.replace('__OMAR_ENTRY_MODE__',entry).replace('__OMAR_ENTRY_NONCE__',nonce);
  box.append(bar,f);overlay=box;frame=f;document.body.appendChild(box);
  button.focus();
 }
 // This handshake grants only the currently visible, trusted student iframe.
 // A MessagePort keeps credentials out of the URL, DOM, storage and unrelated windows.
 window.addEventListener('message',async e=>{
  if(!frame||mode!=='student'||e.source!==frame.contentWindow||e.data?.type!=='omar-management-session'||e.data?.nonce!==nonce||e.ports.length!==1)return;
  const port=e.ports[0],id=opening,session=current;
  try{
   if(!alive(session)||modeFor(session)!=='student'||typeof refreshAuth!=='function')throw Error('invalid session');
   const a=await refreshAuth();
   if(opening!==id||mode!=='student'||current!==session||!a||a.uid!==session.uid||typeof a.tok!=='string'||typeof a.rt!=='string')throw Error('invalid binding');
   port.postMessage({ok:true,auth:{uid:a.uid,tok:a.tok,rt:a.rt,exp:a.exp},session:{uid:session.uid,code:session.code,trial:!!session.trial,groups:session.groups}});
  }catch(_){try{port.postMessage({ok:false})}catch(_){}}
  finally{port.close()}
 });
 // The same visible card style and chapter-grid layout as existing class cards.
 window.__omarManagementInstall=function(session,authFn){
  current=session;refreshAuth=authFn;
  const previous=find('omarManagementCard');if(previous)previous.remove();
  const entry=modeFor(session),cls=find('cls');
  if(!entry||!alive(session)||!cls)return;
  const b=document.createElement('button');b.id='omarManagementCard';b.type='button';b.className='cc';
  const icon=entry==='admin'?'<path d="M4 21v-8h5v8m2 0V4h5v17m2 0V9h5v12M2 21h22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>':'<rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="10" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5.7 16c0-2.3 1.3-3.6 3.3-3.6s3.3 1.3 3.3 3.6M15 9h3m-3 4h3m-3 4h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>';
  b.innerHTML='<svg viewBox="0 0 26 26" aria-hidden="true" style="color:var(--ac,#4cc9f0)">'+icon+'</svg><span><b></b><small></small></span>';
  b.querySelector('b').textContent=entry==='admin'?'إدارة المركز':'ملفي الدراسي';
  b.querySelector('small').textContent=entry==='admin'?'الطلاب والمجموعات والحسابات':'درجاتي وغياباتي وأقساطي';
  b.addEventListener('click',()=>open(entry));cls.appendChild(b);
 };
 const parent=find('omarManagementParent');
 if(parent)parent.addEventListener('click',()=>open('parent'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay){e.preventDefault();close()}});
})();
