import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url));
export function mergeRules(original,fragment=readFileSync(path.join(here,'firestore.matches.rules'),'utf8')){
 const marker='    match /{document=**} {\n      allow read, write: if false;\n    }';
 if((original.split(marker).length!==2)||!original.includes('function isAdmin()')||!original.includes('function okCode(c)')||original.includes('managementPrivateV1'))throw Error('Unexpected existing rule structure; no output generated');
 // No broad overlapping allow rule permitted in supplied rules.
 if((original.match(/match\s+\/\{[^}]+\*\*\}/g)||[]).length!==1)throw Error('Other recursive wildcard; review existing rules');
 const insert='    // ===== إدارة المركز التدريسي (مرحلة أولى) =====\n'+fragment.trimEnd().split('\n').map(s=>'    '+s).join('\n')+'\n\n';
 // A replacement string interprets $ followed by a quote, as used in regex anchors.
 return original.replace(marker,()=>insert+marker);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [original,out]=process.argv.slice(2);if(!original||!out)throw Error('Input and a new output path are required');
 writeFileSync(out,mergeRules(readFileSync(original,'utf8')),{flag:'wx'});
}
