'use strict';
const CSS=`#omarManagementOverlay{position:fixed;inset:0;z-index:2147483646;background:#0a1322;display:grid;grid-template-rows:auto minmax(0,1fr);direction:rtl;color:#edf5ff}
#omarManagementOverlay .om-management-bar{display:flex;align-items:center;gap:12px;justify-content:space-between;padding:8px 12px;background:#13243a;border-bottom:1px solid #2b4965;font:inherit;min-width:0}
#omarManagementOverlay .om-management-bar strong{font-size:clamp(.8rem,2vw,1.15rem);line-height:1.2;text-align:left}
#omarManagementOverlay .om-management-bar button{font:inherit;font-weight:800;white-space:nowrap;border:1px solid var(--ac,#4cc9f0);background:#112a43;color:#dcf7ff;border-radius:12px;padding:8px 12px;cursor:pointer;min-height:44px}
#omarManagementOverlay iframe{width:100%;height:100%;min-width:0;min-height:0;display:block;border:0;background:#0a1322}`;
const LOGIN='<button id="lgb" type="button">دخول</button>';
const PARENT='<button id="omarManagementParent" type="button" class="tr">بوابة ولي الأمر</button>';
const GO="lg.style.display='none';annStart();";
const INSTALL="try{if(window.__omarManagementInstall)window.__omarManagementInstall(s,auth)}catch(e){}";
const OLD_SAFE="#omarLocationModal:not([hidden])";
const NEW_SAFE=OLD_SAFE+",#omarManagementOverlay";
function once(source,needle,replacement){if(source.split(needle).length!==2)throw Error('Expected one marker: '+needle.slice(0,100));return source.replace(needle,()=>replacement)}
function htmlSafeScript(s){return s.replace(/<\/script/gi,'<\\/script')}
function inlinePortal({css,core,api,xlsx,app,projectId,apiKey}){
 const config=JSON.stringify({enabled:true,projectId,apiKey,pilot:true,entry:'__OMAR_ENTRY_MODE__',nonce:'__OMAR_ENTRY_NONCE__'}).replace(/</g,'\\u003c');
 const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; img-src data:; object-src 'none'; base-uri 'none'; form-action 'none'";
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><title>إدارة المركز التدريسي</title><style>'+css+'</style></head><body><header><div class="brand"><span class="logo" aria-hidden="true">Ω</span><div><strong>مختبر الأستاذ عمر طاهر القاضي</strong><small>إدارة المركز التدريسي</small></div></div><div class="head-actions" id="head"></div></header><main id="app" aria-live="polite"></main><footer>إعداد وتطوير الأستاذ عمر طاهر القاضي • مرحلة التحقق</footer>'+[ 'globalThis.OMAR_MANAGEMENT_FIREBASE='+config+';',core,api,xlsx,app].map(s=>'<script>'+htmlSafeScript(s)+'</script>').join('')+'</body></html>';
}
function hostBlock(host,portal){
 if(host.split('__OMAR_PORTAL_PAYLOAD__').length!==2)throw Error('Bad portal placeholder');
 const payload=JSON.stringify(portal).replace(/</g,'\\u003c');
 return '<style>'+CSS+'</style><script>'+htmlSafeScript(host.replace('__OMAR_PORTAL_PAYLOAD__',()=>payload))+'</script>';
}
function patchIntegrated(source,block,oldVersion,newVersion){
 if(source.includes('id="omarManagementParent"')||source.includes('window.__omarCloseManagement='))throw Error('Already integrated');
 const previous='<meta name="omar-lab-version" content="'+oldVersion+'">',next='<meta name="omar-lab-version" content="'+newVersion+'">';
 const output=once(once(once(once(source,previous,next),LOGIN,LOGIN+PARENT+block),GO,INSTALL+GO),OLD_SAFE,NEW_SAFE);
 // Verify that the complete pre-existing site survives exactly, not just its length.
 const inverse=once(once(once(once(output,next,previous),LOGIN+PARENT+block,LOGIN),INSTALL+GO,GO),NEW_SAFE,OLD_SAFE);
 if(inverse!==source)throw Error('Original lab not preserved');
 return output;
}
module.exports={inlinePortal,hostBlock,patchIntegrated,once};
