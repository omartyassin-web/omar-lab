(function(){
'use strict';
const $=id=>document.getElementById(id),C=window.ExamCore,NAME='الأستاذ عمر طاهر القاضي',COPY='© 2026 جميع الحقوق محفوظة',ATTR='الأسئلة الوزارية الأصلية صادرة عن وزارة التربية العراقية';
let manifest,model,statistics,view='home',current=null,loaded=null,extraLoaded=null,loadSeq=0,abort=null,zoom=100,queryTimer,limit=18,lastHits=[],lastQuery='',similarId=null,backToSearch=false,savedScroll=0,paperTextOpen=false,busy=false;
let fav=new Set(loadLocal('exam_favorites_v1',[])),selected=loadLocal('exam_selected_v1',[]);if(!Array.isArray(selected))selected=[];
const VIEWS=['home','search','archive','tools','stats'],ROUND_ORDER=['التمهيدي','الدور الأول','الدور الثاني','الدور الثالث','الدور الخاص'];
function loadLocal(k,f){try{let x=JSON.parse(localStorage.getItem(k));return Array.isArray(x)?x:f}catch{return f}}
function storeLocal(){try{localStorage.setItem('exam_favorites_v1',JSON.stringify([...fav]));localStorage.setItem('exam_selected_v1',JSON.stringify(selected))}catch{}}
function el(tag,txt,cls){let e=document.createElement(tag);if(txt!==undefined)e.textContent=String(txt);if(cls)e.className=cls;return e}
function append(p,tag,txt,cls){let n=el(tag,txt,cls);p.appendChild(n);return n}
function button(p,txt,fn,cls){let b=append(p,'button',txt,cls);b.type='button';b.onclick=fn;return b}
function toast(s){$('toast').textContent=s;$('toast').classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').classList.remove('on'),3200)}
function setOptions(e,values,value='',all){e.replaceChildren();if(all)e.add(new Option(all,''));for(const v of values){let a=Array.isArray(v)?v:[v,v];e.add(new Option(a[1],a[0]))}if([...e.options].some(o=>o.value===String(value)))e.value=String(value);else e.selectedIndex=0}
function unique(a){return [...new Set(a)]}
function setView(v,opts={}){
 if(!VIEWS.includes(v))v='home';if(!model){return}
 if(view==='search'&&v==='archive')savedScroll=window.scrollY;
 view=v;VIEWS.forEach(k=>$(k).hidden=k!==v);
 $('hero').hidden=v!=='home';document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===v));
 if(v==='search'&&!opts.keep)search(true);
 if(v==='archive'&&!current&&!opts.skipInit){initArchive();}if(v==='tools')renderTools();if(v==='stats')renderStats();
 if(v==='search'&&opts.keep)requestAnimationFrame(()=>scrollTo(0,savedScroll));else scrollTo(0,0)
}
function refreshCounts(){ $('savedCount').textContent=new Set([...fav,...selected]).size;storeLocal()}
function toggleFavorite(id){fav.has(id)?fav.delete(id):fav.add(id);refreshCounts();toast(fav.has(id)?'أضيف إلى المفضلة':'أزيل من المفضلة')}
function toggleSelect(id){const i=selected.indexOf(id);i>=0?selected.splice(i,1):selected.push(id);refreshCounts();toast(i<0?'أضيف إلى المختارة':'أزيل من المختارة')}
function highlight(p,txt,query){let keys=C.tokens(query);if(!keys.length){p.textContent=txt;return}
 const parts=txt.split(/([\p{L}\p{N}\u064b-\u065f\u0670\u0640]+)/gu);
 for(let piece of parts){if(!piece)continue;if(keys.includes(C.term(C.normalize(piece))))append(p,'mark',piece);else p.appendChild(document.createTextNode(piece))}
 // No text mutation: the concatenated text nodes are exactly the source string.
}
function syncButtons(card,x){let f=card.querySelector('[data-fav]'),s=card.querySelector('[data-select]');if(f){f.textContent=fav.has(x.id)?'★ في المفضلة':'☆ المفضلة';f.setAttribute('aria-pressed',fav.has(x.id))}if(s){s.textContent=selected.includes(x.id)?'✓ محدد':'+ تحديد';s.setAttribute('aria-pressed',selected.includes(x.id))}}
function card(x,near=false,q='',archive=false){
 const a=el('article',undefined,'card'+(near?' near':''));a.dataset.id=x.id;
 const m=append(a,'div',undefined,'meta');append(m,'span',x.year,'year-tag');append(m,'b',x.role+' • س'+x.num+(x.sub?' / '+x.sub:''));
 if(x.paper.date)append(m,'span',x.paper.date,'status-tag').dir='ltr';
 append(m,'span',x.status,'status-tag'+(/آلية|جزئية/.test(x.status)?' warning':''));
 append(m,'span',x.chapter?C.CHAPTERS[x.chapter-1]:'تحتاج مراجعة','status-tag');if(!x.chapter&&x.hints.length&&$('fh').checked)append(m,'span','مرشح موضوعياً: '+x.hints.map(i=>C.CHAPTERS[i-1]).join(' · '),'status-tag warning');
 if(near)append(m,'span','مشابهة لا تعني التكرار','status-tag warning');
 const p=append(a,'p',undefined,'question');highlight(p,x.text,q);
 if(x.status==='قراءة جزئية')append(a,'div',manifest.partial.notice,'notice warn');
 if(x.status==='قراءة آلية')append(a,'div','نص آلي كما ورد في المصدر؛ راجع الأرقام والرموز والرسومات في الورقة الأصلية.','small muted');
 const g=model.repeatMap.get(x.id);
 if(g){const d=append(a,'details',undefined,'repeat');append(d,'summary','تطابق حرفي في '+new Set(g.map(z=>z.page)).size+' أوراق (ليس تحققاً مستقلاً من الصور)');const ul=append(d,'ul');for(let z of g){let li=append(ul,'li',z.year+' • '+z.role+' • س'+z.num+' • '+z.status+' ');button(li,'عرض',()=>openPaper(z.page,true))}}
 const actions=append(a,'div',undefined,'actions');
 if(!archive)button(actions,'عرض الورقة الأصلية',()=>openPaper(x.page,true),'primary');
 if(x.page===manifest.partial.page&&x.num===manifest.partial.num)button(actions,'صورة السؤال الثالث',async()=>{await openPaper(x.page,true);$('extra').scrollIntoView({block:'center'})});
 button(actions,'نسخ',()=>copyText(x.text));
 button(actions,'طباعة',()=>printQuestions([x]));
 const f=button(actions,'☆ المفضلة',()=>{toggleFavorite(x.id);syncButtons(a,x)});f.dataset.fav='1';
 const s=button(actions,'+ تحديد',()=>{toggleSelect(x.id);syncButtons(a,x)});s.dataset.select='1';
 button(actions,'أسئلة مشابهة',()=>{clearFilters();similarId=x.id;$('q').value='';setView('search');});
 const foot=append(a,'div',undefined,'footrow');append(foot,'span',NAME,'signature');append(foot,'span','الورقة '+x.page+' · المصدر: وزارة التربية العراقية','small muted');syncButtons(a,x);return a
}
async function copyText(text){try{await navigator.clipboard.writeText(text);toast('تم نسخ النص الأصلي')}catch{let t=el('textarea');t.value=text;t.style.cssText='position:fixed;left:-999px';document.body.appendChild(t);t.select();try{if(document.execCommand('copy'))toast('تم نسخ النص الأصلي');else toast('تعذر النسخ الآلي؛ حدّد النص وانسخه.')}finally{t.remove()}}}
function clearFilters(){['fy','fr','fb','fc','fs'].forEach(k=>$(k).value='');updateSearchFilters()}
function updateSearchFilters(){
 const ps=[...model.papers.values()],year=$('fy').value,round=$('fr').value,branch=$('fb').value,rounds=unique(ps.filter(p=>!year||p.year==year).map(p=>p.round));
 setOptions($('fr'),ROUND_ORDER.filter(r=>rounds.includes(r)),round,'كل الأدوار');
 setOptions($('fb'),unique(ps.filter(p=>(!year||p.year==year)&&(!$('fr').value||p.round===$('fr').value)).map(p=>p.branch)).sort(),branch,'كل الفئات');
}
function search(reset=true){if(!model)return;if(reset)limit=18;lastQuery=$('q').value;
 const f={year:$('fy').value,round:$('fr').value,branch:$('fb').value,chapter:$('fc').value,status:$('fs').value,hints:$('fh').checked};
 const similarSource=similarId?model.byId.get(similarId):null;const hits=similarSource?C.similar(model,similarSource,f):C.search(model,lastQuery,f);lastHits=hits.exact.map(x=>({x,near:false})).concat(hits.near.map(x=>({x,near:true})));
 const papers=new Set(lastHits.map(z=>z.x.page)).size;
 $('status').textContent=(similarSource?'مشابهة موضوعية لسؤال '+similarSource.year+' / س'+similarSource.num+' · '+hits.near.length+' نتيجة':lastQuery.trim()?hits.exact.length+' مطابقة نصية · '+hits.near.length+' مشابهة':lastHits.length+' سجلًّا نصيًا')+' · '+papers+' ورقة';
 $('out').replaceChildren();if(!lastHits.length)append($('out'),'div','ما لقينا نتيجة. جرّب عبارة أقصر أو راجع الفلاتر؛ بعض النصوص الآلية قد تكون غير واضحة.','notice');
 let prev=null;for(let {x,near} of lastHits.slice(0,limit)){if(near!==prev){if(lastQuery.trim()||similarSource)append($('out'),'h3',near?'نتائج مشابهة — ليست تكراراً':'تطابق نصي');prev=near}$('out').appendChild(card(x,near,lastQuery))}
 $('more').hidden=limit>=lastHits.length;$('selectResults').disabled=!lastHits.length;
}
function initArchive(){const years=unique([...model.papers.values()].map(p=>p.year)).sort((a,b)=>b-a);setOptions($('ay'),years,years[0]);changeArchiveYear()}
function changeArchiveYear(target){if(target)$('ay').value=target.year;let p=[...model.papers.values()].filter(x=>x.year===$('ay').value*1);setOptions($('ar'),ROUND_ORDER.filter(v=>p.some(x=>x.round===v)),target?.round||$('ar').value);changeArchiveRound(target)}
function changeArchiveRound(target){let p=[...model.papers.values()].filter(x=>x.year===$('ay').value*1&&x.round===$('ar').value);setOptions($('ac'),p.map(x=>[x.id,x.branch+' • '+x.role+' • ورقة '+x.id]),target?.id||$('ac').value);return displayPaper(Number($('ac').value))}
async function openPaper(id,fromSearch=false){let p=model.papers.get(Number(id));if(!p)return;if(fromSearch&&view==='search'){backToSearch=true;savedScroll=window.scrollY}
 if(!$('ay').options.length){const years=unique([...model.papers.values()].map(p=>p.year)).sort((a,b)=>b-a);setOptions($('ay'),years,p.year)}setView('archive',{keep:true,skipInit:true});$('backResults').hidden=!backToSearch;return changeArchiveYear(p)
}
function currentActions(disabled){for(let id of ['download','printPaper','pdfPaper','downloadExtra','plus','minus','full','fit'])$(id).disabled=disabled}
function release(){if(loaded?.url)URL.revokeObjectURL(loaded.url);if(extraLoaded?.url)URL.revokeObjectURL(extraLoaded.url);loaded=extraLoaded=null;for(const id of ['scan','extra'])$(id).removeAttribute('src')}
async function loadImage(path,signal){const response=await fetch(path,{signal});if(!response.ok)throw Error('HTTP '+response.status);const encoded=(await response.text()).trim();if(!/^UklGR[A-Za-z0-9+/=]+$/.test(encoded))throw Error('صيغة صورة غير صحيحة');let bin=atob(encoded),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);const blob=new Blob([arr],{type:'image/webp'});return{blob,url:URL.createObjectURL(blob)}}
async function displayPaper(id){
 const p=model.papers.get(id);if(!p)return;const seq=++loadSeq;current=p;if(abort)abort.abort();abort=new AbortController();release();currentActions(true);paperTextOpen=false;$('paperTexts').hidden=true;$('asText').textContent='نصوص الورقة';setZoom(100);$('paperViewer').scrollTo(0,0);
 $('caption').textContent='فيزياء السادس العلمي • '+p.year+' • '+p.role;
 $('sheetMeta').textContent=p.branch+' · ورقة '+p.id+(p.date?' · التاريخ كما في المصدر: '+p.date:'');
 const add=p.id===manifest.partial.page;$('extraNotice').hidden=$('extraActions').hidden=$('extra').hidden=!add;if(add)$('extraNotice').textContent=manifest.partial.notice;
 const ps=[...model.papers.values()];let n=ps.findIndex(z=>z.id===p.id);$('prevPaper').disabled=n<=0;$('nextPaper').disabled=n>=ps.length-1;
 $('loadingImage').textContent='جارٍ تحميل الورقة الأصلية…';
 try{
   let a=await loadImage(p.image,abort.signal);if(seq!==loadSeq){URL.revokeObjectURL(a.url);return}loaded=a;$('scan').src=a.url;await $('scan').decode();
   if(add){let b=await loadImage(manifest.partial.image,abort.signal);if(seq!==loadSeq){URL.revokeObjectURL(b.url);return}extraLoaded=b;$('extra').src=b.url;await $('extra').decode()}
   if(seq!==loadSeq)return;$('loadingImage').textContent='';currentActions(false);
 }catch(e){if(seq!==loadSeq||e.name==='AbortError')return;$('loadingImage').textContent='تعذر تحميل الصورة. تحقق من الاتصال وأعد المحاولة.';let retry=button($('loadingImage'),'إعادة المحاولة',()=>displayPaper(p.id))}
}
function nextPaper(delta){const ps=[...model.papers.values()],i=ps.findIndex(p=>p.id===current.id);if(ps[i+delta])openPaper(ps[i+delta].id)}
function setZoom(v){zoom=Math.max(100,Math.min(360,v));$('paperInner').style.width=zoom+'%'}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.target='_blank';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function fileName(p){return 'Physics-'+p.year+'-'+String(p.id).padStart(3,'0')+'.webp'}
function showPaperText(){if(!current)return;paperTextOpen=!paperTextOpen;$('paperTexts').hidden=!paperTextOpen;$('asText').textContent=paperTextOpen?'إخفاء النصوص':'نصوص الورقة';if(!paperTextOpen)return;$('paperTexts').replaceChildren();append($('paperTexts'),'h2','السجلات النصية لهذه الورقة');for(let x of model.records.filter(x=>x.page===current.id))$('paperTexts').appendChild(card(x,false,'',true))}
function printBase(title){const r=$('printRoot');r.replaceChildren();const head=append(r,'div',undefined,'print-head');append(head,'div',title);append(head,'div','إعداد وأرشفة وتطوير');append(head,'div',NAME);const foot=append(r,'div',undefined,'print-foot');append(foot,'div',NAME+' — '+COPY);append(foot,'div',ATTR);append(r,'div',NAME,'wm');return r}
function launchPrint(){document.body.classList.add('printing');try{window.print()}catch{toast('الطباعة المباشرة غير مدعومة؛ استخدم تصدير PDF.')}finally{setTimeout(()=>document.body.classList.remove('printing'),1200)}}
window.addEventListener('afterprint',()=>document.body.classList.remove('printing'));
function printQuestions(records){if(!records.length){toast('حدد سؤالاً أولاً');return}const r=printBase('فيزياء السادس العلمي | الأسئلة المختارة');for(let x of records){let p=append(r,'div',undefined,'print-question');append(p,'div',x.year+' • '+x.role+' • س'+x.num+(x.sub?' / '+x.sub:'')+' • '+x.status,'print-meta');append(p,'p',x.text);append(p,'div',NAME,'print-meta')}launchPrint()}
async function printScans(){if(!loaded)return;let root=printBase('النسخة الوزارية | '+current.year+' • '+current.role);for(let [a,title] of [[loaded,'الورقة الأصلية'],...(extraLoaded?[[extraLoaded,'صورة السؤال الثالث الإضافية – بعض الكلمات غير واضحة']]:[])]){let p=append(root,'div',undefined,'print-paper');append(p,'b',title);let im=append(p,'img');im.src=a.url;await im.decode();append(p,'div',NAME,'paper-wm')}launchPrint()}
async function exporting(fn,name){if(busy)return;busy=true;toast('جارٍ إعداد ملف PDF…');try{const b=await fn((n,total)=>toast('جارٍ إنشاء PDF: '+n+' / '+total));downloadBlob(b,name);toast('تم إعداد ملف PDF')}catch(e){console.error(e);toast('تعذر إعداد PDF؛ جرّب الطباعة أو قلّل عدد الأسئلة.')}finally{busy=false}}
function selectedRecords(){return selected.map(x=>model.byId.get(x)).filter(Boolean)}
function renderTools(){const list=$('selectedList'),favorites=$('favoriteList');list.replaceChildren();favorites.replaceChildren();$('toolsCount').textContent=selected.length;
 $('pdfSelected').disabled=$('printSelected').disabled=!selected.length;
 if(!selected.length)append(list,'p','لا توجد أسئلة مختارة بعد. أضفها من نتائج البحث.','muted');
 for(let [i,x] of selectedRecords().entries()){let a=append(list,'div',undefined,'tools-item');append(a,'b',(i+1)+'. '+x.year+' • '+x.role+' • س'+x.num);append(a,'p',x.text);let row=append(a,'div',undefined,'row');let up=button(row,'↑',()=>{if(i>0){[selected[i-1],selected[i]]=[selected[i],selected[i-1]];refreshCounts();renderTools()}});up.disabled=i===0;let down=button(row,'↓',()=>{if(i<selected.length-1){[selected[i],selected[i+1]]=[selected[i+1],selected[i]];refreshCounts();renderTools()}});down.disabled=i===selected.length-1;button(row,'إزالة',()=>{toggleSelect(x.id);renderTools()});button(row,'الورقة الأصلية',()=>openPaper(x.page));append(a,'span',NAME,'signature')}
 if(!fav.size)append(favorites,'p','لا توجد أسئلة مفضلة.','muted');
 for(let id of fav){let x=model.byId.get(id);if(!x)continue;let a=append(favorites,'div',undefined,'tools-item');append(a,'b',x.year+' • '+x.role+' • س'+x.num);append(a,'p',x.text);let r=append(a,'div',undefined,'row');button(r,selected.includes(id)?'إزالة من المختارة':'إضافة للمختارة',()=>{toggleSelect(id);renderTools()});button(r,'إزالة من المفضلة',()=>{toggleFavorite(id);renderTools()});button(r,'الورقة الأصلية',()=>openPaper(x.page));append(a,'span',NAME,'signature')}
}
function metrics(e){e.replaceChildren();for(let [num,label] of [[statistics.papers,'ورقة وزارية'],[statistics.records,'سجل سؤال أو فرع'],[statistics.questionKeys,'موضع سؤال (ورقة + رقم)'],[statistics.years,'سنة دراسية']]){let m=append(e,'div',undefined,'metric');append(m,'b',num);append(m,'small',label)}}
function bars(p,items){p.replaceChildren();let max=Math.max(1,...items.map(x=>x[1]));for(let [k,n,sub] of items){const a=append(p,'div',undefined,'barrow'),r=append(a,'div',undefined,'row');append(r,'span',k);append(r,'b',n+(sub?' · '+sub:''));let track=append(a,'div',undefined,'track'),b=append(track,'span');b.style.width=(n/max*100)+'%'}}
function renderStats(){metrics($('statMetrics'));bars($('byChapter'),C.CHAPTERS.map((k,i)=>[k,statistics.byChapter[i+1]||0]).concat([['تحتاج مراجعة',statistics.byChapter[0]||0]]));bars($('byStatus'),Object.entries(statistics.byStatus));bars($('byRound'),ROUND_ORDER.map(k=>[k,statistics.byRound[k]||0]));bars($('byYear'),Object.entries(statistics.byYear).sort((a,b)=>b[0]-a[0]).map(([y,c])=>[y,c,statistics.recordsByYear[y]+' سجل']));
 const e=$('repeatList');e.replaceChildren();if(!statistics.repeats.length)append(e,'p','لم يُثبت تطابق حرفي بين نصوص كاملة من أوراق مختلفة. لا تُعد الأسئلة المتشابهة تكراراً.','muted');
 for(let g of statistics.repeats.slice(0,12)){let a=append(e,'div',undefined,'repeatitem');append(a,'b',new Set(g.map(z=>z.page)).size+' أوراق متطابقة نصياً');append(a,'p',g[0].text);append(a,'small',g.map(x=>x.year+' / '+x.role).join(' · '),'muted');button(a,'عرض النتائج',()=>{similarId=null;clearFilters();$('q').value=g[0].text;setView('search')})}
}
function setLight(b){document.documentElement.dataset.light=String(b);document.documentElement.style.removeProperty('--bg');for(let n of ['--p','--p2','--ln','--tx','--mu','--ac','--ink'])document.documentElement.style.removeProperty(n);$('theme').textContent=b?'☾ المظهر':'☀ المظهر';try{localStorage.setItem('exam_light',String(b))}catch{}}
function restoreTheme(){try{setLight(localStorage.getItem('exam_light')==='true')}catch{setLight(false)}}
$('theme').onclick=()=>setLight(document.documentElement.dataset.light!=='true');restoreTheme();
if(window.parent!==window){$('labBack').onclick=()=>window.parent.postMessage({type:'omar-exams-back'},'*');window.addEventListener('message',e=>{if(e.source!==window.parent||e.data?.type!=='omar-exams-theme')return;const p=e.data.palette;if(!p||typeof p!=='object')return;for(let n of ['--bg','--p','--p2','--ln','--tx','--mu','--ac'])if(/^#[0-9a-f]{6}$/i.test(p[n]||''))document.documentElement.style.setProperty(n,p[n]);let ac=p['--ac']||'#68def6';if(/^#[0-9a-f]{6}$/i.test(ac)){const rgb=ac.slice(1).match(/../g).map(x=>parseInt(x,16));document.documentElement.style.setProperty('--ink',(.299*rgb[0]+.587*rgb[1]+.114*rgb[2])>150?'#071b29':'#ffffff')}if(p['--bg']){const n=parseInt(p['--bg'].slice(1,3),16);document.documentElement.dataset.light=String(n>170)}});window.parent.postMessage({type:'omar-exams-ready'},'*')}
else $('labBack').onclick=()=>location.href='../';
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>setView(b.dataset.open));
$('q').oninput=()=>{similarId=null;clearTimeout(queryTimer);queryTimer=setTimeout(()=>search(true),105)};$('clear').onclick=()=>{similarId=null;$('q').value='';clearFilters();search(true)};
for(let id of ['fy','fr'])$(id).onchange=()=>{updateSearchFilters();search(true)};for(let id of ['fb','fc','fs','fh'])$(id).onchange=()=>search(true);
$('more').onclick=()=>{limit+=18;search(false)};$('selectResults').onclick=()=>{for(let z of lastHits.slice(0,limit))if(!selected.includes(z.x.id))selected.push(z.x.id);refreshCounts();search(false);toast('أضيفت نتائج العرض إلى المختارة')};
$('ay').onchange=()=>changeArchiveYear();$('ar').onchange=()=>changeArchiveRound();$('ac').onchange=()=>displayPaper(Number($('ac').value));
$('prevPaper').onclick=()=>nextPaper(-1);$('nextPaper').onclick=()=>nextPaper(1);$('backResults').onclick=()=>{backToSearch=false;setView('search',{keep:true});$('backResults').hidden=true};
$('plus').onclick=()=>setZoom(zoom+30);$('minus').onclick=()=>setZoom(zoom-30);$('fit').onclick=()=>setZoom(100);
const viewer=$('paperViewer');let pinch=null;
viewer.addEventListener('touchstart',e=>{if(e.touches.length===2){pinch={distance:Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY),zoom}}},{passive:true});
viewer.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinch){e.preventDefault();let d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);setZoom(pinch.zoom*d/Math.max(1,pinch.distance))}},{passive:false});viewer.addEventListener('touchend',()=>pinch=null);
$('full').onclick=async()=>{try{if(viewer.requestFullscreen){await viewer.requestFullscreen();return}}catch{}viewer.classList.add('full')};
$('closeFull').onclick=async()=>{viewer.classList.remove('full');if(document.fullscreenElement)await document.exitFullscreen()};
document.addEventListener('keydown',e=>{if(e.key==='Escape')viewer.classList.remove('full')});
$('download').onclick=()=>{if(loaded)downloadBlob(loaded.blob,fileName(current))};$('downloadExtra').onclick=()=>{if(extraLoaded)downloadBlob(extraLoaded.blob,'Physics-2026-Q3.webp')};
$('printPaper').onclick=printScans;$('pdfPaper').onclick=()=>{if(!loaded)return;const p=current,items=[{image:$('scan'),title:p.year+' / '+p.role}];if(extraLoaded)items.push({image:$('extra'),title:'2026 / صورة السؤال الثالث الإضافية'});exporting(cb=>ExamPDF.papers(items,cb),'Physics-'+p.year+'-'+p.id+'.pdf')};$('asText').onclick=showPaperText;
$('printSelected').onclick=()=>printQuestions(selectedRecords());$('pdfSelected').onclick=()=>{let rec=selectedRecords();if(rec.length)exporting(cb=>ExamPDF.questions(rec,cb),'الأسئلة_المختارة.pdf')};
$('clearSelected').onclick=()=>{if(selected.length&&confirm('هل تريد مسح الأسئلة المختارة؟')){selected=[];refreshCounts();renderTools()}};
$('clearFavorites').onclick=()=>{if(fav.size&&confirm('هل تريد مسح جميع الأسئلة المفضلة؟')){fav.clear();refreshCounts();renderTools()}};
async function init(){
 try{let [a,b]=await Promise.all([fetch('manifest.json'),fetch('records.json')]);if(!a.ok||!b.ok)throw Error('فشل تحميل الفهرس');manifest=await a.json();const raw=await b.json();model=C.build(raw,manifest);statistics=C.stats(model);
 fav=new Set([...fav].filter(id=>model.byId.has(id)));selected=unique(selected.filter(id=>model.byId.has(id)));refreshCounts();metrics($('homeMetrics'));
 const years=unique([...model.papers.values()].map(p=>p.year)).sort((a,b)=>b-a);$('period').textContent=years.at(-1)+' – '+years[0];$('homeStatus').textContent=statistics.papers+' ورقة أصلية · '+statistics.records+' سجل سؤال أو فرع';
 setOptions($('fy'),years,'','كل السنوات');updateSearchFilters();setOptions($('fc'),C.CHAPTERS.map((x,i)=>[i+1,x]).concat([['0','تحتاج مراجعة']]),'','كل الفصول');setOptions($('fs'),Object.keys(statistics.byStatus),'','كل الحالات');
 for(let s of ['الفائدة العملية من تطبيق قانون لنز','الطباخ الحثي','تجربة يونك','المتسعات','كومبتن','الحث المتبادل'])button($('examples'),s,()=>{similarId=null;clearFilters();$('q').value=s;search(true)});
 const params=new URLSearchParams(location.search),paper=Number(params.get('paper'));if(paper&&model.papers.has(paper))openPaper(paper);else setView(['search','archive','stats','tools'].includes(params.get('view'))?params.get('view'):'home');
 }catch(e){console.error(e);$('homeStatus').textContent='تعذر تحميل الفهرس';$('error').hidden=false;$('error').textContent='تعذر فتح قاعدة البيانات. تحقق من اتصال الإنترنت ثم أعد تحميل الصفحة. ';button($('error'),'إعادة التحميل',()=>location.reload())}
}
init();
})();
