const C='omar-lab-202612310001';
const BASE=new URL('./',self.location.href);
const SHELL=new URL('index.html',BASE).href;
const FILES=['manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
function inLab(u){return u.origin===BASE.origin&&u.pathname.startsWith(BASE.pathname)}
function shell(u){return u.pathname===BASE.pathname||u.pathname===new URL(SHELL).pathname}
function htmlResponse(r){return !!(r&&r.ok&&/text\/html/i.test(r.headers.get('content-type')||''))}
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 const c=await caches.open(C);
 // Keep a complete offline shell; installation fails safely if the new shell is unavailable.
 const r=await fetch(SHELL,{cache:'reload'});if(!htmlResponse(r))throw Error('shell');
 const t=await r.clone().text();
 if(!t.includes('<meta name="omar-lab-version" content="202612310001"'))throw Error('stale shell');
 await c.put(SHELL,r.clone());await c.put(BASE.href,r);
 await Promise.allSettled(FILES.map(async f=>{const u=new URL(f,BASE).href;const x=await fetch(u,{cache:'reload'});if(x.ok)await c.put(u,x)}));
 await self.skipWaiting()
})())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('omar-lab-')&&k!==C)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;
 const u=new URL(r.url);if(!inLab(u)||u.pathname.endsWith('/version.json')||u.pathname.endsWith('/sw.js'))return;
 // Management is an online, authenticated portal: do not serve stale assets.
 if(u.pathname.startsWith(BASE.pathname+'management/'))return;
 // Both navigations and direct index requests are network-first; do not
 // allow an old cached index to mask a new release.
 if(shell(u)){
  e.respondWith((async()=>{
   const c=await caches.open(C);
   try{const x=await fetch(r,{cache:'no-store'});if(htmlResponse(x)){
    try{await c.put(SHELL,x.clone());await c.put(BASE.href,x.clone())}catch(_){}return x
   }if(x.status!==404&&x.status<500)return x}catch(_){}
   return (await c.match(SHELL))||(await caches.match(SHELL))||new Response('المختبر غير متاح دون اتصال لأول مرة.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
  })());return
 }
 // Other HTML entrypoints are refreshed online; only genuine assets are
 // cached. Never return the main HTML in place of missing JSON or images.
 if(r.mode==='navigate'||u.pathname.endsWith('.html')){
  e.respondWith((async()=>{const c=await caches.open(C);try{const x=await fetch(r,{cache:'no-store'});if(x.ok){try{await c.put(r,x.clone())}catch(_){}}return x}catch(_){return (await c.match(r))||new Response('غير متاح دون اتصال',{status:503})}})());return
 }
 e.respondWith((async()=>{
  const c=await caches.open(C),m=await c.match(r);if(m)return m;
  const x=await fetch(r);if(x.ok){try{await c.put(r,x.clone())}catch(_){}}return x
 })())
});
