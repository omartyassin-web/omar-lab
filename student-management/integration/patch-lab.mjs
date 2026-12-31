// A staging-only integration; intentionally does not write any repository index or version file.
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const marker="lg.style.display='none';annStart();";
const addition=`lg.style.display='none';
 try{if(!s.trial&&!document.getElementById('omarManagementPilot')){
  var target=document.getElementById('home')||document.querySelector('main')||document.body;
  var link=document.createElement('a');link.id='omarManagementPilot';
  link.href='/management/';link.textContent=s.groups.indexOf('wb')>=0?'إدارة المركز التدريسي':'ملفي الدراسي';
  link.style.cssText='display:block;padding:12px;border-radius:12px;text-align:center;background:#183c56;color:#d7f8ff;font-weight:700;margin:12px;text-decoration:none';
  target.appendChild(link);
 }}catch(e){}
 annStart();`;
export function patchLab(source){
 if(source.split(marker).length!==2)throw Error('Unrecognized Omar Lab version; no modification performed');
 // A fixed same-origin route. The existing anonymous lab token is not sent to the management module.
 const next=source.replace(marker,addition);
 const login='<button id="lgb" type="button">دخول</button>';
 if(next.split(login).length!==2)throw Error('Unrecognized login markup; no modification performed');
 return next.replace(login,login+'<a href="/management/" style="display:block;text-align:center;color:#4cc9f0;margin:10px">بوابة الطالب وولي الأمر</a>');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [src,out]=process.argv.slice(2);if(!src||!out||path.resolve(src)===path.resolve(out))throw Error('Provide input and a distinct staging output');writeFileSync(out,patchLab(readFileSync(src,'utf8')),{flag:'wx'});
}
