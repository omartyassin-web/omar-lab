import {inflateRawSync} from 'node:zlib';
const MAX_ZIP=2097152,MAX_ENTRY=4000000,MAX_TOTAL=8000000;
function bad(){throw Object.assign(Error('ملف Excel غير مدعوم أو غير صالح؛ احفظه بصيغة XLSX أو CSV'),{code:400})}
function zipEntries(buf){
 if(!Buffer.isBuffer(buf)||buf.length>MAX_ZIP||buf.length<22)bad();
 let e=-1;for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--)if(buf.readUInt32LE(i)===0x06054b50&&i+22+buf.readUInt16LE(i+20)===buf.length){e=i;break}
 if(e<0||buf.readUInt16LE(e+4)!==0||buf.readUInt16LE(e+6)!==0)bad();
 const count=buf.readUInt16LE(e+10),size=buf.readUInt32LE(e+12),start=buf.readUInt32LE(e+16);
 if(!count||count>500||start+size>e)bad();
 const files=new Map();let p=start,total=0;
 for(let k=0;k<count;k++){
  if(p+46>e||buf.readUInt32LE(p)!==0x02014b50)bad();
  const flags=buf.readUInt16LE(p+8),method=buf.readUInt16LE(p+10),compressed=buf.readUInt32LE(p+20),uncompressed=buf.readUInt32LE(p+24),nl=buf.readUInt16LE(p+28),xl=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
  if(p+46+nl+xl+cl>e||flags&1)bad();
  const name=buf.toString('utf8',p+46,p+46+nl);p+=46+nl+xl+cl;
  if(!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(name))continue;
  if(files.has(name)||uncompressed>MAX_ENTRY||(total+=uncompressed)>MAX_TOTAL||off+30>start||buf.readUInt32LE(off)!==0x04034b50)bad();
  const localName=buf.readUInt16LE(off+26),localExtra=buf.readUInt16LE(off+28),dataOff=off+30+localName+localExtra;
  if(dataOff+compressed>start||buf.toString('utf8',off+30,off+30+localName)!==name)bad();
  const raw=buf.subarray(dataOff,dataOff+compressed);let data;try{data=method===0?raw:method===8?inflateRawSync(raw,{maxOutputLength:MAX_ENTRY}):null}catch{bad()}
  if(!data||data.length!==uncompressed)bad();
  const xml=data.toString('utf8');if(/<!DOCTYPE|<!ENTITY/i.test(xml))bad();files.set(name,xml);
 }
 return files;
}
const decode=s=>s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,x)=>{if(x[0]==='#'){const n=x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):Number(x.slice(1));if(!Number.isInteger(n)||n<0||n>0x10ffff)return '';return String.fromCodePoint(n)}return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[x.toLowerCase()]});
const attr=(s,n)=>decode((s.match(new RegExp('(?:^|\\s)'+n+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')'))||[]).slice(1).find(x=>x!==undefined)||'');
const text=x=>[...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>decode(m[1])).join('');
export function readXlsx(buf){
 const f=zipEntries(buf),workbook=f.get('xl/workbook.xml'),rels=f.get('xl/_rels/workbook.xml.rels');let sheet='xl/worksheets/sheet1.xml';
 if(workbook&&rels){
  const first=workbook.match(/<sheet\s([^>]+?)(?:\/>|>)/)?.[1],rid=first&&attr(first,'r:id');
  if(rid){const match=[...rels.matchAll(/<Relationship\s([^>]+?)(?:\/>|>)/g)].find(m=>attr(m[1],'Id')===rid);if(!match||attr(match[1],'TargetMode')==='External')bad();const target=attr(match[1],'Target');sheet=target.startsWith('/')?target.slice(1):'xl/'+target;}
 }
 const xml=f.get(sheet);if(!xml)bad();
 const ss=f.get('xl/sharedStrings.xml')||'',shared=[...ss.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m=>text(m[1]));
 const rows=[];for(const r of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)){
  const a=[];for(const c of r[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const ref=attr(c[1],'r'),type=attr(c[1],'t'),cell=c[2]||'',letter=ref.match(/^([A-Z]+)\d+$/)?.[1];if(!letter)bad();
   let col=0;for(const ch of letter)col=col*26+ch.charCodeAt(0)-64;col--;if(col>=20)continue;
   if(/<f(?:\s|>)/.test(cell))bad(); // no cached formula evaluation
   const v=cell.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1]??'';
   if(type==='s'){const i=Number(v);if(!Number.isInteger(i)||shared[i]==null)bad();a[col]=shared[i]}
   else if(type==='inlineStr')a[col]=text(cell);else if(type==='e')bad();else a[col]=decode(v);
  }
  if(a.some(v=>String(v??'').trim()))rows.push(Array.from({length:a.length},(_,i)=>a[i]??''));
  if(rows.length>1001)bad();
 }
 if(!rows.length)bad();return rows;
}
