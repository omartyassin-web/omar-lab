/* Generate a separate staging folder. Never writes the production docs tree. */
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import path from 'node:path';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
export function patchWeb(source){
 const marker="lg.style.display='none';annStart();",login='<button id="lgb" type="button">دخول</button>';
 if(source.split(marker).length!==2||source.split(login).length!==2)throw Error('Unrecognized Omar Lab source');
 const code=`lg.style.display='none';
 try{if(!s.trial&&!document.getElementById('omarManagementPilot')){
 var target=document.getElementById('home')||document.querySelector('main')||document.body;
 var link=document.createElement('a');link.id='omarManagementPilot';link.href='./management/';
 link.textContent=s.groups.indexOf('wb')>=0?'إدارة المركز التدريسي':'ملفي الدراسي';
 link.style.cssText='display:block;padding:12px;border-radius:12px;text-align:center;background:#183c56;color:#d7f8ff;font-weight:700;margin:12px;text-decoration:none';
 target.appendChild(link);}}catch(e){}
 annStart();`;
 return source.replace(marker,code).replace(login,login+'<a href="./management/" style="display:block;text-align:center;color:#4cc9f0;margin:10px">بوابة الطالب وولي الأمر</a>');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [index,out]=process.argv.slice(2),projectId=process.env.MANAGEMENT_FIREBASE_PROJECT,apiKey=process.env.MANAGEMENT_FIREBASE_WEB_KEY;
 if(!index||!out||existsSync(out)||!projectId||!apiKey)throw Error('Provide ORIGINAL_INDEX (or --portal-only) NEW_STAGING_DIRECTORY and public Firebase config; directory must not exist');
 const pilot=index==='--portal-only';
 mkdirSync(path.join(out,'management'),{recursive:true});const dir=path.join(out,'management');
 if(!pilot)writeFileSync(path.join(out,'index.html'),patchWeb(readFileSync(index,'utf8')),{flag:'wx'});
 for(const f of ['styles.css','app.js'])copyFileSync(path.join(here,'../public',f),path.join(dir,f));
 for(const f of ['core.js','api.js','xlsx-browser.js'])copyFileSync(path.join(here,f),path.join(dir,f));
 writeFileSync(path.join(dir,'config.js'),'globalThis.OMAR_MANAGEMENT_FIREBASE='+JSON.stringify({enabled:true,projectId,apiKey,pilot})+';\n',{flag:'wx'});
 let html=readFileSync(path.join(here,'../public/index.html'),'utf8').replace('href="/styles.css"','href="./styles.css"').replace('<script defer src="/app.js"></script>','<script defer src="./config.js"></script><script defer src="./core.js"></script><script defer src="./api.js"></script><script defer src="./xlsx-browser.js"></script><script defer src="./app.js"></script>').replace('نسخة تطوير محلية','نسخة تجريبية سحابية');
 // GitHub Pages supports a CSP meta (frame-ancestors must instead be a response header).
 if(pilot)html=html.replace('نسخة تجريبية سحابية','اختبار مغلق • بيانات تجريبية فقط');
 html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; connect-src https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; img-src \'self\' data:; object-src \'none\'; base-uri \'none\'; form-action \'self\'">');
 writeFileSync(path.join(dir,'index.html'),html,{flag:'wx'});
}
