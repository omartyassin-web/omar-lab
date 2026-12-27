/* الباحث الوزاري — النص الأصلي يبقى دون تغيير */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExamCore=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const CHAPTERS=['المتسعات','الحث الكهرومغناطيسي','التيار المتناوب','الموجات الكهرومغناطيسية','البصريات الفيزيائية','الفيزياء الحديثة','إلكترونيات الحالة الصلبة','الأطياف الذرية والليزر','الفيزياء النووية'];
const REVIEW='تحتاج مراجعة';
function normalize(s){return String(s??'').normalize('NFKC').toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c>='۰'?1776:1632))).replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ')}
const stop=new Set(normalize('ما في مع أين من عن على أو إلى اذكر هل بين هو هي مما كيف أن الذي التي عند وضح أجب فقط ماذا لماذا يتم التي هذا هذه كان هي أي له لكل').split(' '));
function term(w){let a=w.replace(/^(?:وال|بال|فال|لل|ال)(?=.{3,})/,'');return a.replace(/^(?:الم)?(?:متسعات|مكثفات|مكثف|متسعه|مكثفه|متسعتين|متسعتان|متسعهما)$/, 'متسع').replace(/^(?:يونغ|يونج|ينك)$/,'يونك').replace(/^(?:كومبتن|كومبتون|كمبتن|كومتن)$/,'كومبتن').replace(/^(?:فولطيه|فلطيه|فولتيه|فلتيه|فولتية)$/,'فولطيه').replace(/^(?:لنزن|لينز)$/,'لنز').replace(/^(?:ذاتيه|ذاتي)$/,'ذاتي')}
function tokens(s){return [...new Set(normalize(s).split(' ').filter(w=>w&&(!stop.has(w)&&w.length>1||/^\d+$/.test(w))).map(term))]}
function oneEdit(a,b){if(a===b)return true;if(Math.abs(a.length-b.length)>1||Math.min(a.length,b.length)<5)return false;let i=0,j=0,errors=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++errors>1)return false;if(a.length===b.length){i++;j++}else if(a.length>b.length)i++;else j++}return errors+(a.length-i)+(b.length-j)<=1}
const patterns=[
 /(?:متسع|مكثف|سعه كهربائيه|ثابت العزل|لوح عازل|الشحنه المختزنه|عازل كهربائي)/,
 /(?:قانون لنز|فاراداي|الحث الذاتي|الحث المتبادل|حثه الذاتي|حثه المتبادل|دافع[ه]? كهربائي[ه]? محتث|تيار(?:ات)? دوامي|الطباخ الحثي|الفيض المغناطيسي)/,
 /(?:تيار متناوب|تيار(?:ه)? المتناوب|فولطي[ه]? متناوب|فولطي[ه]? المتناوب|دائره موالفه|عامل القدره|الممانعه|الرنين الكهربائي|راده حثيه|راده سعويه|مخطط طوري)/,
 /(?:موجات كهرومغناطيسي[ه]?|موجه كهرومغناطيسي[ه]?|هوائي الارسال|التضمين الترددي|التضمين السعوي|البث الاذاعي|الموجات الحامله)/,
 /(?:تجربه يونك|تجربه يونغ|تجربه يونج|محزز الحيود|حيود الضوء|تداخل الضوء|الاهداب|الموجات المتشاكهه|استقطاب الضوء)/,
 /(?:كومبتن|كومبتون|كومتن|ظاهره الكهروضوئيه|التاثير الكهروضوئي|الخليه الكهروضوئيه|دي برولي|اشعه كاثودي[ه]?|النظريه النسبيه|تمدد الزمن|طول موج[ه]? الفوتون)/,
 /(?:الثنائي البلوري|الثنائي الباعث|شبه الموصل|اشباه الموصلات|منطقه الاستنزاف|الترانزستور|البوابه المنطقيه|فجوات|الدائره المتكامله)/,
 /(?:الليزر|انبعاث المحفز|الانبعاث المحفز|الانبعاث التلقائي|مستويات الطاقه الذريه|اطياف ذري[ه]?|الطيف الذري|طيف الهيدروجين|نموذج بور)/,
 /(?:النشاط الاشعاعي|النواه|النووي[ه]?|عمر النصف|انشطار نووي|اندماج نووي|تحلل بيتا|اضمحلال|طاقه الربط)/
];
function chapterOf(s,status){const bare=s.split(' ').map(w=>w.replace(/^ال(?=.{3,})/,'')).join(' ');const list=patterns.map((p,i)=>(p.test(s)||p.test(bare))?i+1:0).filter(Boolean);return {chapter:list.length===1&&status!=='قراءة آلية'&&status!=='قراءة جزئية'?list[0]:0,hints:list};}
function exactKey(s){return String(s).normalize('NFC').replace(/\s+/gu,' ').trim()} // لا تغيّر رقماً أو إشارة أو ترتيباً
function build(raw,meta){
 const papers=new Map(meta.papers.map(p=>[p.id,p])),reviewed=new Set(meta.reviewedSourceKeys),groups=new Map();
 const records=raw.map((r,i)=>{
  const [year,role,num,text,page,auto]=r,paper=papers.get(page);
  if(!paper||year!==paper.year||role!==paper.role)throw Error('Invalid source link '+i);
  const status=page===meta.partial.page&&num===meta.partial.num?'قراءة جزئية':reviewed.has((page+1)+'.'+num)?'مراجَع من الصورة':auto?'قراءة آلية':'نص منضّد';
  const norm=normalize(text),c=chapterOf(norm,status),id='r'+i;
  const sub=text.match(/^\s*([A-Da-dأبجدهـ]+)\s*·\s*/u)?.[1]||'';
  const x={id,year,role,num,text,page,auto,status,paper,norm,keys:tokens(text),chapter:c.chapter,hints:c.hints,sub};
  const key=exactKey(text);if(key){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x)}return x
 });
 const repeats=[...groups.values()].filter(g=>new Set(g.map(x=>x.page)).size>1);
 const repeatMap=new Map();for(let g of repeats){for(let x of g)repeatMap.set(x.id,g)}
 return {records,papers,groups:repeats,repeatMap,byId:new Map(records.map(x=>[x.id,x]))}
}
function filter(x,f){return (!f.year||x.year===Number(f.year))&&(!f.round||x.paper.round===f.round)&&(!f.branch||x.paper.branch===f.branch)&&(!f.chapter||x.chapter===Number(f.chapter)||(f.hints&&Number(f.chapter)>0&&x.chapter===0&&x.hints.includes(Number(f.chapter))))&&(!f.status||x.status===f.status)&&(!f.page||x.page===Number(f.page))}
function search(model,q,f={}){
 const norm=normalize(q),keys=tokens(q),exact=[],near=[];
 for(let x of model.records){
  if(!filter(x,f))continue;
  if(!norm||(' '+x.norm+' ').includes(' '+norm+' ')){exact.push(x);continue}
  if(!keys.length)continue;
  // أرقام الطلب تبقى شروطاً صريحة؛ التشابه لا يغيّر أي نص ولا يعتبر تكراراً.
  if(keys.some(w=>/^\d+$/.test(w)&&!x.keys.includes(w)))continue;
  let score=0;
  for(let k of keys){if(x.keys.includes(k))score+=1;else if(k.length>=5&&x.keys.some(w=>oneEdit(k,w)))score+=.76}
  if(score/keys.length>=(keys.length===1?.75:keys.length<=3?.74:.62))near.push({x,score:score/keys.length})
 }
 const order=(a,b)=>b.year-a.year||a.page-b.page||a.num-b.num||a.id.localeCompare(b.id);
 exact.sort(order);near.sort((a,b)=>b.score-a.score||order(a.x,b.x));return {exact,near:near.map(a=>a.x)}
}
function similar(model,source,f={}){
 const a=source.keys.filter(w=>w.length>=3&&!/^[0-9]+$/.test(w)),set=new Set(a),near=[];
 for(let x of model.records){if(x.id===source.id||!filter(x,f))continue;let b=x.keys.filter(w=>w.length>=3&&!/^[0-9]+$/.test(w)),n=b.filter(w=>set.has(w)).length;
 if(n<Math.min(3,a.length)||n/Math.max(1,Math.min(a.length,b.length))<.24)continue;
 let score=n/Math.sqrt(Math.max(1,a.length*b.length));near.push({x,score});
 }
 near.sort((a,b)=>b.score-a.score||b.x.year-a.x.year||a.x.page-b.x.page);
 return {exact:[],near:near.map(a=>a.x)};
}
function stats(m){const counts=(list,key)=>{let r={};for(let x of list){let k=key(x);r[k]=(r[k]||0)+1}return r};return {papers:m.papers.size,records:m.records.length,years:new Set([...m.papers.values()].map(p=>p.year)).size,questionKeys:new Set(m.records.map(x=>x.page+'.'+x.num)).size,byYear:counts([...m.papers.values()],p=>p.year),byRound:counts([...m.papers.values()],p=>p.round),recordsByYear:counts(m.records,x=>x.year),recordsByRound:counts(m.records,x=>x.paper.round),byChapter:counts(m.records,x=>x.chapter),byStatus:counts(m.records,x=>x.status),repeats:m.groups.slice().sort((a,b)=>new Set(b.map(x=>x.page)).size-new Set(a.map(x=>x.page)).size)}}
return {CHAPTERS,REVIEW,normalize,tokens,term,exactKey,build,search,similar,stats,filter};
});
