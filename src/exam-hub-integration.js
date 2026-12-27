/* ===== باحث الأسئلة الوزارية: only the sixth-scientific class ===== */
var EXAM_ACTIVE=false,EXAM_ORIGIN='',EXAM_OLD_LIGHT=false;
function examUrl(){
 var publicUrl='https://omartyassin-web.github.io/omar-lab/exams/';
 // Native Android copies update/index.html into its local assets; use the published section.
 try{if(location.protocol==='https:'&&location.hostname==='omartyassin-web.github.io')return new URL('exams/',location.href).href}catch(e){}
 return publicUrl;
}
function examTheme(){
 if(!EXAM_ACTIVE)return;var f=$('fr'),st=getComputedStyle(document.documentElement),pal={};
 ['--bg','--p','--p2','--ln','--tx','--mu','--ac'].forEach(function(k){var v=st.getPropertyValue(k).trim();if(/^#[0-9a-f]{6}$/i.test(v))pal[k]=v});
 try{f.contentWindow.postMessage({type:'omar-exams-theme',palette:pal},EXAM_ORIGIN)}catch(e){}
}
function openExam(){
 var f=$('fr'),url=examUrl();EXAM_ACTIVE=true;EXAM_ORIGIN=new URL(url).origin;EXAM_OLD_LIGHT=f.classList.contains('light');
 $('back').textContent='→ رجوع للفصول';$('ttl').textContent='باحث الأسئلة الوزارية | السادس العلمي';$('modes').innerHTML='';$('warn').style.display='none';
 $('thm').style.display='none';f.classList.remove('light');f.onload=examTheme;
 f.removeAttribute('srcdoc');f.src=url;$('view').classList.add('on');
}
function closeExam(){
 if(!EXAM_ACTIVE)return;EXAM_ACTIVE=false;var f=$('fr');f.onload=null;f.removeAttribute('src');f.classList.toggle('light',EXAM_OLD_LIGHT);$('thm').style.display='';EXAM_ORIGIN='';
}
window.addEventListener('message',function(e){
 if(!EXAM_ACTIVE||e.source!==$('fr').contentWindow||e.origin!==EXAM_ORIGIN||!e.data)return;
 if(e.data.type==='omar-exams-ready')examTheme();else if(e.data.type==='omar-exams-back')$('back').click();
});
function addExamCard(parent){
 var b=document.createElement('button');b.type='button';b.className='exam-entry';b.setAttribute('aria-label','الأسئلة الوزارية فيزياء السادس العلمي 2013 إلى 2026');
 b.innerHTML='<span class="exam-icon"><svg viewBox="0 0 64 64" role="img" aria-label="ورقة وعدسة بحث"><rect x="7" y="5" width="39" height="49" rx="7" fill="none" stroke="currentColor" stroke-width="3.2"/><path d="M15 17h22M15 26h17M15 35h12" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="42" cy="40" r="12" fill="var(--p)" stroke="currentColor" stroke-width="4"/><path d="m51 49 10 10" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg></span><span class="exam-copy"><b>الأسئلة الوزارية</b><small>باحث الأسئلة الوزارية • فيزياء السادس العلمي | 2013 – 2026</small></span><span class="exam-arrow">←</span>';
 b.onclick=openExam;parent.appendChild(b);
}
