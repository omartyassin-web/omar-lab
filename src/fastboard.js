/* Omar Lab Fast Board v1 — independent, local-only, teacher entry point.
   No network, external libraries, animation loop, or changes to the existing board. */
function omarFastBoardMenu(session) {
  'use strict';
  var oldMenu = document.getElementById('ofb-menu');
  if (oldMenu) { oldMenu.remove(); return; }
  function entitled() {
    var current = sget(SK);
    return !!(current && !current.trial && !dead(current) &&
      current.code === session.code && current.groups && current.groups.indexOf('wb') !== -1 &&
      current.keys && current.keys.wb && window.__WB);
  }
  if (!entitled()) return;
  if (document.getElementById('ofb')) return;
  var style = document.getElementById('ofb-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'ofb-style';
    style.textContent = [
      '#ofb-menu{position:fixed;inset:0;z-index:2147481600;display:flex;align-items:center;justify-content:center;background:#070b16e8;direction:rtl;font:700 17px Cairo,Arial,sans-serif;color:#edf6ff;padding:16px}',
      '#ofb-menu .ofb-dialog{width:min(100%,440px);background:#101d35;border:1px solid #426087;border-radius:18px;padding:20px;display:grid;gap:12px;text-align:center}',
      '#ofb-menu button,#ofb button{font:700 15px Cairo,Arial,sans-serif;color:#edf6ff;background:#192d49;border:1px solid #426087;border-radius:9px;padding:9px 13px;cursor:pointer;touch-action:manipulation;min-height:40px;white-space:nowrap}',
      '#ofb-menu button.ofb-primary,#ofb button[aria-pressed=true]{background:#16b9be;color:#03202b;border-color:#65edf4}',
      '#ofb button:disabled{opacity:.43;cursor:default}',
      '#ofb{position:fixed;inset:0;z-index:2147481900;display:flex;flex-direction:column;overflow:hidden;background:#091b35;color:#edf6ff;font:700 15px Cairo,Arial,sans-serif;direction:rtl;user-select:none;-webkit-user-select:none;overscroll-behavior:none}',
      'body.ofb-open #home,body.ofb-open #view,body.ofb-open #hand,body.ofb-open .hbtn{display:none!important}',
      'body.ofb-open{background:#091b35!important}',
      '#ofb .ofb-head{display:flex;align-items:center;gap:8px;padding:6px 10px;background:#0d203b;border-bottom:1px solid #39516b;flex:none}',
      '#ofb .ofb-name{background:#193654;border:1px solid #47809a;border-radius:999px;padding:6px 12px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:55%}',
      '#ofb .ofb-spacer{flex:1}',
      '#ofb .ofb-tools{display:flex;align-items:center;justify-content:center;gap:7px;flex-wrap:wrap;flex:none;background:#102440;padding:6px 9px;border-top:1px solid #39516b;max-height:42vh;overflow:auto}',
      '#ofb .ofb-tools[hidden]{display:none!important}',
      '#ofb .ofb-group{display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center}',
      '#ofb .ofb-stage{position:relative;min-width:0;min-height:0;flex:1;overflow:hidden;background:#091b35;touch-action:none}',
      '#ofb .ofb-stage.light{background:#f8fafc}',
      '#ofb .ofb-stage.grid{background-image:linear-gradient(#91a8bd26 1px,transparent 1px),linear-gradient(90deg,#91a8bd26 1px,transparent 1px);background-size:40px 40px}',
      '#ofb canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;pointer-events:none}',
      '#ofb canvas.ofb-input{pointer-events:auto;cursor:crosshair;touch-action:none}',
      '#ofb .ofb-color{min-width:40px;width:40px;padding:0;border-radius:50%;border:3px solid #49617d}',
      '#ofb .ofb-color[aria-pressed=true]{border-color:#fff;outline:2px solid #1cc7d0}',
      '#ofb select{font:700 15px Cairo,Arial,sans-serif;color:#edf6ff;background:#192d49;border:1px solid #426087;border-radius:9px;padding:9px;min-height:40px}',
      '#ofb .ofb-counter{min-width:62px;text-align:center;direction:ltr}',
      '#ofb .ofb-status{font-size:12px;color:#9dd9e7;white-space:nowrap;max-width:35%;overflow:hidden;text-overflow:ellipsis}',
      '@media(max-width:620px){#ofb button{font-size:13px;padding:7px 8px;min-height:38px}#ofb .ofb-color{min-width:34px;width:34px;min-height:34px}#ofb .ofb-name{font-size:11px;max-width:48%;padding:5px 7px}#ofb .ofb-status{display:none}#ofb .ofb-tools{gap:5px;padding:5px}}'
    ].join('');
    document.head.appendChild(style);
  }
  var menu = document.createElement('div');
  menu.id = 'ofb-menu';
  menu.setAttribute('role','dialog');
  menu.setAttribute('aria-label','اختيار السبورة');
  menu.innerHTML = '<div class="ofb-dialog"><strong>سبورة الأستاذ عمر طاهر القاضي</strong><button class="ofb-primary" data-choice="fast">✍ السبورة السريعة · حفظ محلي</button><button data-choice="original">السبورة الأصلية · البث المباشر</button><button data-choice="close">رجوع</button></div>';
  document.body.appendChild(menu);
  menu.addEventListener('click',function(e){
    var choice=e.target.getAttribute('data-choice');
    if(e.target===menu || choice==='close') { menu.remove(); return; }
    if(choice==='original' || choice==='fast'){
      menu.remove();
      if(!entitled()) return;
      if(choice==='original') window.__WB.open();
      else openFastBoard();
    }
  });
  function openFastBoard(){
    if (!entitled() || document.getElementById('ofb')) return;
    var root=document.createElement('section');
    root.id='ofb';root.setAttribute('aria-label','السبورة السريعة');
    root.innerHTML='<header class="ofb-head"><span class="ofb-name">الأستاذ عمر طاهر القاضي</span><span class="ofb-spacer"></span><span class="ofb-status" aria-live="polite"></span><button data-act="tools" aria-label="إخفاء الأدوات">إخفاء الأدوات</button><button data-act="close">خروج</button></header>'+
      '<div class="ofb-stage"><canvas class="ofb-ink"></canvas><canvas class="ofb-input" aria-label="مساحة الكتابة"></canvas></div>'+
      '<footer class="ofb-tools"><div class="ofb-group"><button data-act="pen" aria-pressed="true">✎ قلم</button><button data-act="eraser" aria-pressed="false">ممحاة</button>'+
      '<select aria-label="سمك القلم"><option value="2">رفيع</option><option value="4" selected>متوسط</option><option value="7">عريض</option><option value="12">عريض جداً</option></select></div>'+
      '<div class="ofb-group ofb-palette"></div>'+
      '<div class="ofb-group"><button data-act="undo" aria-label="تراجع">↶ تراجع</button><button data-act="redo" aria-label="إعادة">↷ إعادة</button><button data-act="clear">مسح الصفحة</button></div>'+
      '<div class="ofb-group"><button data-act="prev">السابق</button><span class="ofb-counter"></span><button data-act="next">التالي</button><button data-act="new">+ صفحة</button></div>'+
      '<div class="ofb-group"><button data-act="grid" aria-pressed="false">شبكة</button><button data-act="theme">خلفية فاتحة</button><button data-act="save">حفظ صورة</button></div></footer>';
    document.body.appendChild(root);
    document.body.classList.add('ofb-open');
    var stage=root.querySelector('.ofb-stage'), canvas=root.querySelector('.ofb-ink'), input=root.querySelector('.ofb-input'), tools=root.querySelector('.ofb-tools'), status=root.querySelector('.ofb-status');
    var ctx,tail;
    try {ctx=canvas.getContext('2d',{alpha:true,desynchronized:true});tail=input.getContext('2d',{alpha:true,desynchronized:true});}catch(_){}
    if(!ctx)ctx=canvas.getContext('2d');
    if(!tail)tail=input.getContext('2d');
    if(!ctx||!tail){root.remove();document.body.classList.remove('ofb-open');alert('تعذّر فتح محرك الرسم على هذا الجهاز. استعمل السبورة الأصلية.');return;}
    var colors=['#f5f9ff','#1ef2d0','#ffdf35','#ff5474','#45b8ff','#e98cff','#101828'];
    var palette=root.querySelector('.ofb-palette');
    colors.forEach(function(c,i){var b=document.createElement('button');b.type='button';b.className='ofb-color';b.style.background=c;b.dataset.color=c;b.setAttribute('aria-label',['أبيض','تركوازي','أصفر','أحمر','أزرق','بنفسجي','أسود'][i]);b.setAttribute('aria-pressed',i===0?'true':'false');palette.appendChild(b);});
    var key='omar_fastboard_v1_'+(function(s){var h=2166136261;for(var i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16)})(String(session.code));
    var memory=window.__omarFastBoardMemory;
    var data=(memory&&memory.key===key)?memory.data:null;
    if(!data){try{data=JSON.parse(localStorage.getItem(key)||'null')}catch(_){}}
    function fresh(){return {w:0,h:0,light:false,grid:false,strokes:[],redo:[]}}
    if(!data||!Array.isArray(data.pages)||!data.pages.length||data.pages.length>30||!data.pages.every(function(p){return p&&Array.isArray(p.strokes)&&Array.isArray(p.redo)}))data={pages:[fresh()],index:0};
    data.index=Math.max(0,Math.min(data.pages.length-1,Number(data.index)||0));
    window.__omarFastBoardMemory={key:key,data:data};
    var mode='pen',color=colors[0],width=4,active=null,frame=0,rsFrame=0,timer=0,rect=null,fit=1,ox=0,oy=0,pixel=1,tailBox=null,closed=false;
    function page(){return data.pages[data.index]}
    function button(a){return root.querySelector('[data-act="'+a+'"]')}
    function msg(s){status.textContent=s}
    function saveNow(){
      if(timer){clearTimeout(timer);timer=0}
      if(active){timer=setTimeout(saveNow,1000);return}
      try{
        var json=JSON.stringify(data);
        if(json.length>1800000){msg('الملف كبير؛ احفظ الصفحات صوراً');return}
        localStorage.setItem(key,json);msg('محفوظ محلياً');
      }catch(_){msg('الحفظ المحلي غير متاح؛ احفظ صورة')}
    }
    function saveLater(){if(timer)clearTimeout(timer);msg('');timer=setTimeout(saveNow,1000)}
    function updateUI(){
      var p=page();button('undo').disabled=!p.strokes.length;button('redo').disabled=!p.redo.length;button('prev').disabled=data.index===0;button('next').disabled=data.index===data.pages.length-1;button('new').disabled=data.pages.length>=30;
      root.querySelector('.ofb-counter').textContent=(data.index+1)+' / '+data.pages.length;
      stage.classList.toggle('light',!!p.light);stage.classList.toggle('grid',!!p.grid);
      button('grid').setAttribute('aria-pressed',p.grid?'true':'false');button('theme').textContent=p.light?'خلفية داكنة':'خلفية فاتحة';
      button('pen').setAttribute('aria-pressed',mode==='pen'?'true':'false');button('eraser').setAttribute('aria-pressed',mode==='eraser'?'true':'false');
      palette.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.color===color?'true':'false')});
    }
    function midpoint(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2]}
    function config(c,s){
      c.globalCompositeOperation=s.erase?'destination-out':'source-over';c.strokeStyle=s.color;c.fillStyle=s.color;c.lineWidth=s.width;c.lineCap='round';c.lineJoin='round';c.shadowBlur=0;
    }
    function dot(c,s,p){config(c,s);c.beginPath();c.arc(p[0],p[1],s.width/2,0,Math.PI*2);c.fill()}
    function fullStroke(c,s){
      if(s.clear){c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);c.restore();return}
      var pts=s.pts;if(!pts||!pts.length)return;
      if(pts.length===1){dot(c,s,pts[0]);return}
      config(c,s);c.beginPath();c.moveTo(pts[0][0],pts[0][1]);
      for(var j=1;j<pts.length;j++){
        if(s.erase)c.lineTo(pts[j][0],pts[j][1]);
        else {var m=midpoint(pts[j-1],pts[j]);c.quadraticCurveTo(pts[j-1][0],pts[j-1][1],m[0],m[1]);}
      }
      var last=pts[pts.length-1];c.lineTo(last[0],last[1]);c.stroke();
    }
    function clearLayer(c){c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);c.restore()}
    function clearTail(){if(tailBox){tail.clearRect(tailBox[0],tailBox[1],tailBox[2],tailBox[3]);tailBox=null}}
    function repaint(){clearLayer(ctx);clearLayer(tail);tailBox=null;page().strokes.forEach(function(s){fullStroke(ctx,s)})}
    function size(){
      if(closed)return;
      if(active)finish();
      rect=stage.getBoundingClientRect();if(rect.width<1||rect.height<1)return;
      var p=page();if(!p.w||!p.h){p.w=rect.width;p.h=rect.height}
      // Preserve the page aspect ratio when the toolbar or device orientation changes.
      fit=Math.min(rect.width/p.w,rect.height/p.h);ox=(rect.width-p.w*fit)/2;oy=(rect.height-p.h*fit)/2;
      // Bound total backing-store cost on high-resolution smartboards.
      pixel=Math.min(window.devicePixelRatio||1,1.75,Math.sqrt(2800000/(rect.width*rect.height)));
      var w=Math.max(1,Math.round(rect.width*pixel)),h=Math.max(1,Math.round(rect.height*pixel));
      [canvas,input].forEach(function(c){if(c.width!==w)c.width=w;if(c.height!==h)c.height=h});
      var sx=w/rect.width,sy=h/rect.height;
      [ctx,tail].forEach(function(c){c.setTransform(sx*fit,0,0,sy*fit,sx*ox,sy*oy)});
      repaint();
    }
    function resize(){if(rsFrame)cancelAnimationFrame(rsFrame);rsFrame=requestAnimationFrame(function(){rsFrame=0;size()})}
    function coord(e){
      return [Math.round(Math.max(0,Math.min(page().w,(e.clientX-rect.left-ox)/fit))*4)/4,
        Math.round(Math.max(0,Math.min(page().h,(e.clientY-rect.top-oy)/fit))*4)/4];
    }
    function addPoint(e){
      if(!active||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      var p=coord(e),pts=active.s.pts,q=pts[pts.length-1];
      if(!q||q[0]!==p[0]||q[1]!==p[1])pts.push(p);
    }
    function samples(e){
      var co=[];try{if(e.getCoalescedEvents)co=e.getCoalescedEvents()}catch(_){}
      for(var j=0;j<co.length;j++)addPoint(co[j]);addPoint(e);
    }
    function flush(){
      frame=0;if(!active)return;
      var a=active,s=a.s,pts=s.pts;
      if(a.drawn>=pts.length)return;
      clearTail();config(ctx,s);ctx.beginPath();ctx.moveTo(a.end[0],a.end[1]);
      for(var j=a.drawn;j<pts.length;j++){
        var b=pts[j-1],n=pts[j],m=s.erase?n:midpoint(b,n);
        if(s.erase)ctx.lineTo(n[0],n[1]);else ctx.quadraticCurveTo(b[0],b[1],m[0],m[1]);a.end=m;
      }
      ctx.stroke();a.drawn=pts.length;
      // Low-latency tail: show the latest sample immediately while keeping the
      // permanent geometry smooth. Only clear the small former tail rectangle.
      if(!s.erase){
        var last=pts[pts.length-1],pad=s.width*2+3;
        config(tail,s);tail.beginPath();tail.moveTo(a.end[0],a.end[1]);tail.lineTo(last[0],last[1]);tail.stroke();
        tailBox=[Math.min(a.end[0],last[0])-pad,Math.min(a.end[1],last[1])-pad,Math.abs(last[0]-a.end[0])+2*pad,Math.abs(last[1]-a.end[1])+2*pad];
      }
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(flush)}
    function begin(e,id){
      if(active||closed||!entitled())return;
      if(timer){clearTimeout(timer);timer=0}
      rect=stage.getBoundingClientRect();if(!page().w||!fit)size();
      var p=coord(e),s={erase:mode==='eraser',color:color,width:mode==='eraser'?Math.max(20,width*5):width,pts:[p]};
      active={id:id,s:s,drawn:1,end:p};dot(ctx,s,p);
    }
    function finish(e,id){
      if(!active||(id!==undefined&&id!==active.id))return;
      if(e)samples(e);
      if(frame)cancelAnimationFrame(frame);frame=0;flush();
      var a=active,s=a.s,p=s.pts[s.pts.length-1];
      clearTail();
      if(!s.erase&&s.pts.length>1){config(ctx,s);ctx.beginPath();ctx.moveTo(a.end[0],a.end[1]);ctx.lineTo(p[0],p[1]);ctx.stroke()}
      active=null;page().strokes.push(s);page().redo=[];updateUI();saveLater();
    }
    if(window.PointerEvent){
      input.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse'&&e.button!==0)return;if(active)return;e.preventDefault();begin(e,e.pointerId);try{input.setPointerCapture(e.pointerId)}catch(_){}},{passive:false});
      input.addEventListener('pointermove',function(e){if(!active||e.pointerId!==active.id)return;e.preventDefault();samples(e);schedule()},{passive:false});
      input.addEventListener('pointerup',function(e){if(!active||e.pointerId!==active.id)return;e.preventDefault();finish(e,e.pointerId)},{passive:false});
      ['pointercancel','lostpointercapture'].forEach(function(t){input.addEventListener(t,function(e){finish(null,e.pointerId)})});
    }else{
      input.addEventListener('touchstart',function(e){if(active)return;var t=e.changedTouches[0];if(t){e.preventDefault();begin(t,t.identifier)}},{passive:false});
      input.addEventListener('touchmove',function(e){if(!active)return;e.preventDefault();for(var j=0;j<e.changedTouches.length;j++)if(e.changedTouches[j].identifier===active.id){addPoint(e.changedTouches[j]);schedule()}},{passive:false});
      ['touchend','touchcancel'].forEach(function(type){input.addEventListener(type,function(e){for(var j=0;j<e.changedTouches.length;j++){var t=e.changedTouches[j];if(active&&t.identifier===active.id)finish(type==='touchend'?t:null,t.identifier)}},{passive:false})});
      input.addEventListener('mousedown',function(e){if(e.button===0){e.preventDefault();begin(e,'mouse')}});
      input.addEventListener('mousemove',function(e){if(active&&active.id==='mouse'){addPoint(e);schedule()}});
      input.addEventListener('mouseup',function(e){finish(e,'mouse')});
      input.addEventListener('mouseleave',function(){finish(null,'mouse')});
    }
    function exportPNG(){
      var p=page(),out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;
      var c=out.getContext('2d');if(!c)return;
      c.fillStyle=p.light?'#f8fafc':'#091b35';c.fillRect(0,0,out.width,out.height);
      if(p.grid){c.strokeStyle=p.light?'#d9e0e8':'#2d4057';c.lineWidth=1;var step=40*out.width/rect.width;c.beginPath();for(var x=0;x<out.width;x+=step){c.moveTo(x,0);c.lineTo(x,out.height)}for(var y=0;y<out.height;y+=step){c.moveTo(0,y);c.lineTo(out.width,y)}c.stroke()}
      c.drawImage(canvas,0,0);
      var name='OmarLab-board-'+(data.index+1)+'-'+Date.now()+'.png';
      function link(blob){if(!blob)return;var url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;root.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},30000)}
      if(out.toBlob)out.toBlob(link,'image/png');
      else {var a=document.createElement('a');a.download=name;a.href=out.toDataURL('image/png');root.appendChild(a);a.click();a.remove()}
      msg('تم تجهيز الصورة');
    }
    function close(){
      if(closed)return;finish();saveNow();closed=true;
      if(frame)cancelAnimationFrame(frame);if(rsFrame)cancelAnimationFrame(rsFrame);
      window.removeEventListener('resize',resize);document.removeEventListener('keydown',keyDown);document.removeEventListener('visibilitychange',vis);
      if(observer)observer.disconnect();
      canvas.width=canvas.height=input.width=input.height=1;
      root.remove();document.body.classList.remove('ofb-open');
    }
    function keyDown(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();button(e.shiftKey?'redo':'undo').click()}}
    function vis(){if(document.hidden){finish();saveNow()}else if(!entitled())close()}
    root.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b||b.disabled)return;
      if(!entitled()){close();return}
      finish();
      if(b.dataset.color){color=b.dataset.color;mode='pen';updateUI();return}
      var a=b.dataset.act,p=page();
      if(a==='close'){close();return}
      if(a==='tools'){tools.hidden=!tools.hidden;b.textContent=tools.hidden?'إظهار الأدوات':'إخفاء الأدوات';resize();return}
      if(a==='pen'||a==='eraser')mode=a;
      else if(a==='undo'&&p.strokes.length){p.redo.push(p.strokes.pop());repaint();saveLater()}
      else if(a==='redo'&&p.redo.length){p.strokes.push(p.redo.pop());repaint();saveLater()}
      else if(a==='clear'&&p.strokes.length&&confirm('مسح رسومات الصفحة الحالية؟ يمكن التراجع.')){p.strokes.push({clear:true});p.redo=[];repaint();saveLater()}
      else if(a==='grid'){p.grid=!p.grid;saveLater()}
      else if(a==='theme'){p.light=!p.light;if(p.light&&color===colors[0])color=colors[6];else if(!p.light&&color===colors[6])color=colors[0];saveLater()}
      else if(a==='new'&&data.pages.length<30){data.pages.splice(data.index+1,0,fresh());data.index++;size();saveLater()}
      else if(a==='prev'&&data.index>0){data.index--;size();saveLater()}
      else if(a==='next'&&data.index<data.pages.length-1){data.index++;size();saveLater()}
      else if(a==='save')exportPNG();
      updateUI();
    });
    root.querySelector('select').addEventListener('change',function(e){width=Number(e.target.value)||4});
    var observer=window.ResizeObserver?new ResizeObserver(resize):null;if(observer)observer.observe(stage);
    window.addEventListener('resize',resize);
    document.addEventListener('keydown',keyDown);
    document.addEventListener('visibilitychange',vis);
    updateUI();size();msg('جاهزة للكتابة');
  }
}
