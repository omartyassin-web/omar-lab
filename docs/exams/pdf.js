/* Standalone A4 PDF exporter. Raster pages keep Arabic bidi shaping and original scans.
 * No network, API keys, third-party services or text rewriting. */
(function(root){
'use strict';
const NAME='الأستاذ عمر طاهر القاضي',COPY='© 2026 جميع الحقوق محفوظة',SOURCE='الأسئلة الوزارية الأصلية صادرة عن وزارة التربية العراقية';
const PW=1240,PH=1754,M=76,STYLE='"ExamText","Cairo",Tahoma,Arial,sans-serif';
const enc=new TextEncoder();
function bytes(s){return enc.encode(s)}
function pdfFromJpegs(jpegs,w=PW,h=PH){
 const pieces=[],offsets=[0];let pos=0;
 const add=x=>{let a=typeof x==='string'?bytes(x):x;pieces.push(a);pos+=a.length};
 const obj=(n,parts)=>{offsets[n]=pos;add(n+' 0 obj\n');parts.forEach(add);add('\nendobj\n')};
 add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
 obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 obj(2,['<< /Type /Pages /Count '+jpegs.length+' /Kids [ '+jpegs.map((_,i)=>(3+3*i)+' 0 R').join(' ')+' ] >>']);
 for(let i=0;i<jpegs.length;i++){
  const n=3+i*3,img=jpegs[i],stream='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  obj(n,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>']);
  obj(n+1,['<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>\nstream\n',img,'\nendstream']);
  obj(n+2,['<< /Length '+bytes(stream).length+' >>\nstream\n',stream,'endstream']);
 }
 const start=pos,count=3+3*jpegs.length;add('xref\n0 '+count+'\n0000000000 65535 f \n');
 for(let i=1;i<count;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(pieces,{type:'application/pdf'})
}
function canvasPage(title){const c=document.createElement('canvas');c.width=PW;c.height=PH;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,PW,PH);x.direction='rtl';x.textAlign='center';
 x.fillStyle='#12364a';x.font='700 31px '+STYLE;x.fillText(title,PW/2,59);
 x.font='800 30px '+STYLE;x.fillText(NAME,PW/2,101);x.font='500 21px '+STYLE;x.fillText('إعداد وأرشفة وتطوير',PW/2,133);
 x.strokeStyle='#8eacbb';x.lineWidth=2;x.beginPath();x.moveTo(M,153);x.lineTo(PW-M,153);x.stroke();
 x.save();x.translate(PW/2,PH*.53);x.rotate(-.36);x.globalAlpha=.055;x.fillStyle='#415b68';x.font='800 70px '+STYLE;x.fillText(NAME,0,0);x.restore();
 x.fillStyle='#536875';x.font='500 20px '+STYLE;x.fillText(SOURCE,PW/2,PH-64);x.fillText(NAME+' — '+COPY,PW/2,PH-35);x.strokeStyle='#9db1bc';x.beginPath();x.moveTo(M,PH-93);x.lineTo(PW-M,PH-93);x.stroke();
 return{c,x};
}
function wrap(x,text,width){let lines=[];for(let para of String(text).split(/\r\n|\n|\r/)){
 if(!para){lines.push('');continue}let line='';for(let tok of para.match(/\s+|[^\s]+/gu)||[]){
  if(x.measureText(line+tok).width<=width){line+=tok;continue}
  if(line){lines.push(line);line=''}
  if(x.measureText(tok).width<=width){line=tok;continue}
  for(let ch of Array.from(tok)){if(line&&x.measureText(line+ch).width>width){lines.push(line);line=''}line+=ch}
 }if(line||!lines.length)lines.push(line);
 }return lines}
async function jpeg(c){
 const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('JPEG export failed')),'image/jpeg',.94));return new Uint8Array(await blob.arrayBuffer());
}
async function questions(records,progress=()=>{}){
 if(document.fonts){await document.fonts.load('400 29px ExamText');await document.fonts.ready;}const pages=[];let page=canvasPage('فيزياء السادس العلمي | الأسئلة المختارة'),y=190;
 async function next(){pages.push(await jpeg(page.c));page=canvasPage('فيزياء السادس العلمي | الأسئلة المختارة');y=190}
 for(let i=0;i<records.length;i++){
  let r=records[i],heading=r.year+' • '+r.role+' • س'+r.num+(r.sub?' / '+r.sub:'')+(r.paper.date?' • '+r.paper.date:'')+' • '+r.status;
  let x=page.x;x.font='700 23px '+STYLE;x.textAlign='right';let lines=wrap(x,heading,PW-2*M);
  if(y+lines.length*38+68>PH-124){await next();x=page.x}
  for(let line of lines){x.font='700 23px '+STYLE;x.fillStyle='#24506a';x.textAlign='right';x.fillText(line,PW-M,y);y+=38}
  x.font='500 29px '+STYLE;let questionLines=wrap(x,r.text,PW-2*M);
  for(let line of questionLines){if(y+45>PH-116){await next();x=page.x; x.font='700 21px '+STYLE;x.textAlign='right';x.fillStyle='#24506a';x.fillText(r.year+' • '+r.role+' • س'+r.num+' (متابعة)',PW-M,y);y+=38}
   x.font='500 29px '+STYLE;x.textAlign='right';x.fillStyle='#111d29';x.fillText(line,PW-M,y);y+=45;
  }
  y+=12;x.strokeStyle='#ccd5db';x.beginPath();x.moveTo(M,y);x.lineTo(PW-M,y);x.stroke();y+=32;progress(i+1,records.length);
 }
 pages.push(await jpeg(page.c));return pdfFromJpegs(pages)
}
async function papers(items,progress=()=>{}){
 if(document.fonts){await document.fonts.load('400 29px ExamText');await document.fonts.ready;}const pages=[];
 for(let i=0;i<items.length;i++){
  const a=items[i],im=a.image,p=canvasPage('فيزياء السادس العلمي | '+a.title),x=p.x;
  let maxW=PW-2*M,maxH=PH-286,w=Math.min(maxW,im.naturalWidth*maxH/im.naturalHeight),h=w*im.naturalHeight/im.naturalWidth,px=(PW-w)/2,py=167+(maxH-h)/2;
  // Original pixels scaled proportionally, no cropping or replacing symbols.
  x.drawImage(im,px,py,w,h);x.save();x.translate(PW/2,PH*.53);x.rotate(-.36);x.globalAlpha=.025;x.fillStyle='#263c4a';x.font='800 66px '+STYLE;x.textAlign='center';x.fillText(NAME,0,0);x.restore();
  pages.push(await jpeg(p.c));progress(i+1,items.length)
 }
 return pdfFromJpegs(pages)
}
const api={questions,papers,pdfFromJpegs,wrap};root.ExamPDF=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
