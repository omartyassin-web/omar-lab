/* Workbook reader: first worksheet, strings and literal numbers only; no formulas. */
(function(g){
'use strict';
function bad(){throw Error('ملف Excel غير صالح أو يتضمن صيغاً غير مدعومة')}
const xml=s=>{if(/<!DOCTYPE|<!ENTITY/i.test(s))bad();const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))bad();return d};
const ns=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
async function unzip(file){
 if(!file||file.size>2097152||file.size<22)bad();
 const b=new Uint8Array(await file.arrayBuffer()),d=new DataView(b.buffer),u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true),decoder=new TextDecoder();let end=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){end=i;break}
 if(end<0||u16(end+4)||u16(end+6))bad();const count=u16(end+10),start=u32(end+16),size=u32(end+12);if(!count||count>500||start+size>end)bad();
 let p=start,total=0;const files=new Map();
 for(let n=0;n<count;n++){
  if(p+46>end||u32(p)!==0x02014b50)bad();
  const flags=u16(p+8),method=u16(p+10),cl=u32(p+20),ul=u32(p+24),nl=u16(p+28),xl=u16(p+30),cm=u16(p+32),off=u32(p+42);
  if(p+46+nl+xl+cm>end||flags&1)bad();const name=decoder.decode(b.subarray(p+46,p+46+nl));p+=46+nl+xl+cm;
  if(!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(name))continue;
  if(files.has(name)||ul>4000000||(total+=ul)>8000000||off+30>start||u32(off)!==0x04034b50)bad();
  const ln=u16(off+26),lx=u16(off+28),from=off+30+ln+lx;if(from+cl>start||decoder.decode(b.subarray(off+30,off+30+ln))!==name)bad();
  let bytes=b.subarray(from,from+cl);
  if(method===8){const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let sum=0;try{while(true){const {done,value}=await reader.read();if(done)break;sum+=value.length;if(sum>4000000||sum>ul)bad();chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}bytes=new Uint8Array(sum);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length}}
  else if(method!==0)bad();
  if(bytes.length!==ul)bad();files.set(name,xml(decoder.decode(bytes)));
 }
 return files;
}
g.OmarXlsx=async function(file){
 const f=await unzip(file),work=f.get('xl/workbook.xml'),rel=f.get('xl/_rels/workbook.xml.rels');let sheet='xl/worksheets/sheet1.xml';
 if(work&&rel){const first=ns(work,'sheet')[0],rid=first?.getAttribute('r:id');if(rid){const m=ns(rel,'Relationship').find(x=>x.getAttribute('Id')===rid);if(!m||m.getAttribute('TargetMode')==='External')bad();const target=m.getAttribute('Target');sheet=target.startsWith('/')?target.slice(1):'xl/'+target}}
 const doc=f.get(sheet);if(!doc)bad();const shared=f.has('xl/sharedStrings.xml')?ns(f.get('xl/sharedStrings.xml'),'si').map(x=>ns(x,'t').map(t=>t.textContent).join('')):[],rows=[];
 for(const row of ns(doc,'row')){const a=[];for(const c of ns(row,'c')){const letter=c.getAttribute('r')?.match(/^([A-Z]+)\d+$/)?.[1];if(!letter)bad();let col=0;for(const ch of letter)col=col*26+ch.charCodeAt(0)-64;col--;if(col>=20)continue;if(ns(c,'f').length||c.getAttribute('t')==='e')bad();const v=ns(c,'v')[0]?.textContent||'',type=c.getAttribute('t');if(type==='s'){const i=Number(v);if(!Number.isInteger(i)||shared[i]==null)bad();a[col]=shared[i]}else if(type==='inlineStr')a[col]=ns(c,'t').map(t=>t.textContent).join('');else a[col]=v}if(a.some(x=>String(x??'').trim()))rows.push(Array.from({length:a.length},(_,i)=>a[i]??''));if(rows.length>1001)bad()}
 if(!rows.length)bad();return rows;
};
})(globalThis);
