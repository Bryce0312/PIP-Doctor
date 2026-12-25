'use strict';
const Journal=(()=>{
  const sections=['today','history','brief','profile'];
  const T=(zh,en)=>window.tr(zh,en);
  const levels=['充沛','一般','偏低'];
  const feeling=i=>T(['精力充沛','还不错','有点累'][i],['High','Usual','Low'][i]);
  const energyText=s=>T('精力'+s,feeling(levels.indexOf(s))+' energy');
  const today=()=>local().slice(0,10);
  const dateOnly=s=>new Date(s+'T00:00:00Z');
  const shift=(s,n)=>new Date(+dateOnly(s)+86400000*n).toISOString().slice(0,10);
  const fmt=(d,options)=>dateOnly(d).toLocaleDateString('en-US',{timeZone:'UTC',...options});
  const readable=d=>T(Number(d.slice(5,7))+'月'+Number(d.slice(8,10))+'日',fmt(d,{month:'short',day:'numeric'}));
  let selected,weekData=[],calendarVersion=0,scope,openPage='today',saving=false,loadedWeek='',loadedState;
  const tints=['#dff16e','#ffda8b','#d9cff7'];
  let locate=null;
  // The same three expressions appear in both the arc and the confirmation dialog.
  function expression(i){
    const eyes=['M-12 -2q3.5-8 7 0M5 -2q3.5-8 7 0','M-8 -4v3M8 -4v3','M-12 -3q3.5 5 7 0M5 -3q3.5 5 7 0'][i];
    const lips=['M-6 4Q0 6 6 4Q5 11 0 11T-6 4Z','M-5 5Q0 10 5 5','M-3 7q3-1 6 0'][i];
    return '<g fill="none" stroke="#202620" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6"><path d="'+eyes+'"/><path d="'+lips+'" fill="'+(i===0?'#202620':'none')+'"/></g>';
  }
  function face(i){
    return '<svg width="38" height="38" viewBox="-22 -22 44 44" aria-hidden="true"><circle r="21" fill="'+tints[i]+'"/>'+expression(i)+'</svg>';
  }
  function sector(i){
    // A shared 300 x 114 arc; each native button owns one painted sector and its label.
    const d=[
      'M231 22Q234 18 239 21A147 110 0 0 1 296 102Q297 111 288 111H207Q201 111 200 105Q198 94 184 86Q180 83 184 79Z',
      'M81 18Q78 14 84 12A147 110 0 0 1 216 12Q222 14 219 18L173 76Q171 79 167 78Q150 73 133 78Q129 79 127 76Z',
      'M69 22Q66 18 61 21A147 110 0 0 0 4 102Q3 111 12 111H93Q99 111 100 105Q102 94 116 86Q120 83 116 79Z'
    ][i];
    const pos=['240 68','150 41','60 68'][i];
    return '<button type="button" data-mood="'+i+'" aria-haspopup="dialog"><svg viewBox="'+(2-i)*100+' 0 100 114" aria-hidden="true"><path class="fanLeaf" fill="'+tints[i]+'" d="'+d+'"/><g transform="translate('+pos+')">'+expression(i)+'</g></svg><span>'+feeling(i)+'</span></button>';
  }
  function go(id,writeHistory=true,generate=true){
    if(!sections.includes(id))id='today';
    if(openPage!==id&&$('toast'))show('toast',false);
    openPage=id;
    if(id!=='today')locate=null;
    for(const name of sections)show(name,name===id);
    document.querySelectorAll('[data-page]').forEach(b=>{
      if(b.dataset.page===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
    });
    if(writeHistory&&location.hash!=='#'+id)history.pushState({},'','#'+id);
    if(id==='brief'&&generate)GlassBrief.visit();
    if(id==='today'&&state)calendar();
    window.scrollTo(0,0)
  }
  function header(){
    const d=today(),h=Number(local().slice(11,13));
    $('date').dateTime=d;
    $('date').textContent=T(readable(d)+'　星期'+'日一二三四五六'[dateOnly(d).getUTCDay()],fmt(d,{weekday:'long',month:'long',day:'numeric'}));
    $('greet').textContent=T(h<5?'夜深了':h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好',
      h<5?'Good evening':h<12?'Good morning':h<18?'Good afternoon':'Good evening');
    if($('journalClock'))$('journalClock').textContent=local().slice(11,16)
  }
  function renderWeek(start){
    $('dayTitle').textContent=selected===today()?T('今日记录','Today’s log'):T(readable(selected)+'的记录',readable(selected));
    show('goToday',selected!==today());
    $('monthText').textContent=T(selected.slice(0,4)+'年'+Number(selected.slice(5,7))+'月',fmt(selected,{month:'short',year:'numeric'}));
    $('pickDay').max=today();$('pickDay').value=selected;
    $('nextWeek').disabled=shift(start,7)>today();
    $('prevWeek').disabled=start<='1900-01-01';
    const week=$('week'),now=today();
    // Keep the seven button nodes in place, including focus when switching dates.
    if(!week.childElementCount)week.innerHTML='<button type="button"><span></span><b></b><i aria-hidden="true"></i></button>'.repeat(7);
    [...week.children].forEach((b,i)=>{
      const s=shift(start,i),has=weekData.some(e=>e.at.startsWith(s)),weekday=T('周'+'一二三四五六日'[i],fmt(s,{weekday:'short'}));
      b.dataset.day=s;b.disabled=s>now;
      b.setAttribute('aria-pressed',String(s===selected));
      if(s===now)b.setAttribute('aria-current','date');else b.removeAttribute('aria-current');
      b.setAttribute('aria-label',readable(s)+' '+weekday+(has?T(' 有记录',', logged'):''));
      b.children[0].textContent=weekday;b.children[1].textContent=Number(s.slice(-2));
      b.children[2].classList.toggle('marked',has);
    })
  }
  function dayList(){
    const events=weekData.filter(e=>e.at.startsWith(selected));
    const now=selected===today();
    const view=$('dayRows');
    Companion.render(selected,events,now);
    if(!events.length){
      locate=null;
      const time=now?'<time id="journalClock">'+local().slice(11,16)+'</time>':'<time datetime="'+selected+'">'+selected.slice(5).replace('-','/')+'</time>';
      const body=now?T('今天还没有记录','Nothing logged yet today.'):T('这一天没有记录','No entries for this day.');
      const cta=now?T('记下第一笔','Add first entry'):T('补记这一天','Add an entry');
      view.innerHTML='<div class="dayBeat openBeat">'+time+'<span class="beatPin" aria-hidden="true"></span><div class="beatBody">'+body+'</div><div class="beatActions"><button id="firstEntry" type="button" aria-haspopup="dialog">'+icon('plus')+cta+'</button></div></div>';
      $('firstEntry').onclick=()=>window.openLogMenu();
      if(space==='showcase'&&now&&state.latest){
        const last=document.createElement('button');
        last.type='button';last.textContent=T('查看最近记录','See last entry');
        last.onclick=()=>selectDate(state.latest.at.slice(0,10),state.latest.id);
        $('firstEntry').before(last);
      }
      return
    }
    view.innerHTML='<ol class="dayBeats">'+events.map((e,i)=>{
      const mood=e.title==='精力自评'&&levels.includes(e.data.energy);
      const title=mood?energyText(e.data.energy):e.kind==='note'?e.title:window.say(e.title);
      const category=(mood?T('精力自评','Check-in'):names[e.kind])+Companion.origin(e);
      const glyph=mood?face(levels.indexOf(e.data.energy)):icon(e.kind);
      return '<li class="dayBeat" data-log-id="'+esc(e.id)+'"><time datetime="'+esc(e.at)+'">'+esc(e.at.slice(11,16))+'</time><span class="beatPin" data-ink="'+(mood?'energy':esc(e.kind))+'" aria-hidden="true">'+glyph+'</span>'+
        '<div class="beatBody"><small>'+esc(category)+(e.data.energy&&!mood?' · '+esc(energyText(e.data.energy)):'')+'</small><strong id="beatTitle'+i+'">'+esc(Companion.text(e,title))+'</strong>'+
        (e.alert?'<p class="alert">'+esc(window.say(e.alert))+'</p>':'')+(e.outcome?'<p>'+esc(Companion.text(e,e.outcome))+'</p>':'')+'</div><div class="beatActions">'+
        (Companion.photo(e)?'<button data-image="'+i+'">'+icon('camera')+T('原图','Photo')+'</button>':'')+
        (e.due?'<button data-follow="'+i+'" aria-describedby="beatTitle'+i+'">'+T('回访','Follow up')+'</button>':'')+
        (e.kind!=='signal'?'<button data-correct="'+i+'" aria-describedby="beatTitle'+i+'">'+T('修订','Edit')+'</button>':'')+
        '<button data-view="'+i+'" aria-describedby="beatTitle'+i+'">'+T('详情','Details')+icon('right')+'</button></div></li>'
    }).join('')+'</ol>';
    view.querySelectorAll('[data-follow]').forEach(b=>b.onclick=()=>feedback(events[+b.dataset.follow]));
    view.querySelectorAll('[data-image]').forEach(b=>b.onclick=()=>Companion.inspect(events[+b.dataset.image]));
    view.querySelectorAll('[data-correct]').forEach(b=>b.onclick=()=>{const event=events[+b.dataset.correct];entry(event.kind,event)});
    view.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>GlassBrief.confirmed(events[+b.dataset.view]));
    if(locate){
      const target=[...view.querySelectorAll('[data-log-id]')].find(row=>row.dataset.logId===locate);
      locate=null;
      if(target){
        target.tabIndex=-1;
        target.setAttribute('aria-label',target.querySelector('strong').textContent);
        requestAnimationFrame(()=>{
          if(!target.isConnected||openPage!=='today')return;
          target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
        })
      }else notice(T('这条记录已移动或删除。','This entry has moved or been deleted.'));
    }
  }
  function selectDate(day,id){
    selected=day;locate=id||null;go('today');
  }
  async function calendar(){
    if(!state||!selected)return;
    const start=shift(selected,-((dateOnly(selected).getUTCDay()+6)%7));
    const id=++calendarVersion;
    if(start===loadedWeek&&loadedState===state){renderWeek(start);dayList();return}
    loadedWeek='';loadedState=null;
    weekData=[];renderWeek(start);
    Companion.clear();
    $('dayRows').innerHTML='<p class="quiet">'+T('正在读取记录…','Loading your entries…')+'</p>';
    try{
      const page=await api('week?start='+start);
      if(id!==calendarVersion||page.scope!==space)return;
      weekData=page.events;
      loadedWeek=start;loadedState=state;renderWeek(start);dayList()
    }catch(err){if(id===calendarVersion)$('dayRows').textContent=T('日记暂时没有打开，请稍后重试。','Couldn’t load this day. Please try again.')}
  }
  function pick(s){
    if(!s||s<'1900-01-01'||s>today())return;
    locate=null;selected=s;calendar()
  }
  function saved(e){
    selected=e.at.slice(0,10);
    if($('editor').open)$('editor').close()
  }
  function refresh(){
    if(scope!==space){scope=space;selected=today()}
    header();calendar();
    show('dot',!!state.pending);show('follow',!!state.next&&selected===today());
    $('spaceText').textContent=space==='showcase'?T('示例日记 · 共 '+state.total+' 条。与个人日记分开保存。','Sample journal · '+state.total+' entries, separate from your personal journal.'):T((space==='demo'?'演练':'个人')+'空间，共 '+state.total+' 条记录。'+(space==='demo'?'演练中的记录不会写入个人日记。':''),
      (space==='demo'?'Practice':'Personal')+' journal · '+state.total+(state.total===1?' entry.':' entries.')+(space==='demo'?' Practice entries stay out of your personal journal.':''));
    $('prefs').innerHTML=Object.entries(state.plans).map(([k,p])=>'<div><span>'+esc(names[k])+'</span><strong>'+(space==='demo'?T('8 秒','8 sec'):p.minutes+T(' 分钟',' min'))+'</strong></div>').join('');
    GlassBrief.refresh(openPage==='brief');
  }
  function clear(){
    locate=null;
    ++calendarVersion;weekData=[];loadedWeek='';loadedState=null;selected=today();scope=null;
    $('dayRows').replaceChildren();$('rows').replaceChildren();$('task').replaceChildren();$('answer').replaceChildren();
    $('count').textContent='';$('q').value='';$('spaceText').textContent='';$('pending').textContent='';$('prefs').replaceChildren();
    show('follow',false);show('dot',false);GlassBrief.reset();
    Companion.clear();
  }
  function entry(k,record=null,day=today()){
    setKind(k,record);
    if(!record&&day!==today())$('at').value=day+'T'+local().slice(11,16);
    $('editor').showModal();$('editor').scrollTop=0;
    if(k==='note')$('entry').elements.namedItem('text').focus()
  }
  function energy(i){
    const energy=levels[i];
    const submit=space!=='personal'?T('保存到'+shown(),'Save to '+shown()):T('保存到个人日记','Save check-in');
    modal(T('此刻的精力','Energy check-in'),'<form id="checkin"><div class="chosen">'+face(i)+'<strong>'+energyText(energy)+'</strong></div>'+
      '<label>'+T('想多记一句吗？','Add a note (optional)')+'<textarea name="text" maxlength="400" placeholder="'+T('可选，比如昨晚睡得挺好','How was your night?')+'"></textarea></label>'+
      '<div class="actions"><button class="primary">'+submit+'</button><button type="button" id="later">'+T('暂不记录','Cancel')+'</button></div></form>',false);
    $('later').onclick=()=>$('modal').close();
    $('checkin').onsubmit=async e=>{
      e.preventDefault();if(saving)return;
      const text=e.target.elements.namedItem('text').value.trim()||'精力自评';
      saving=true;const btn=e.target.querySelector('.primary');btn.disabled=true;
      try{await saveEvent({kind:'note',source:'manual',confirmed:true,at:instant(),data:{text,energy},remind:false})}
      catch(err){failure(err)}finally{saving=false;btn.disabled=false}
    }
  }
  function bind(){
    selected=today();header();
    $('moods').innerHTML=[2,1,0].map(sector).join('');
    $('moods').onclick=e=>{const b=e.target.closest('[data-mood]');if(b)energy(+b.dataset.mood)};
    document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));
    document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>entry(b.dataset.add,null,selected));
    $('week').onclick=e=>{const b=e.target.closest('[data-day]');if(b)pick(b.dataset.day)};
    $('pickDay').onchange=e=>pick(e.target.value);
    $('pickDay').onclick=e=>{try{e.target.showPicker()}catch{}};
    $('pickDay').min='1900-01-01';
    $('prevWeek').onclick=()=>pick(shift(selected,-7));
    $('nextWeek').onclick=()=>pick(shift(selected,7)>today()?today():shift(selected,7));
    $('goToday').onclick=()=>pick(today());
    $('upload').onclick=()=>window.openLogMenu(true);
    $('showSamples').onclick=()=>$('example').click();
    $('bell').onclick=()=>{
      if(state?.next)return feedback(state.next);
      modal(T('回访提醒','Follow-ups'),'<p>'+T('现在没有待回访的记录。','You’re all caught up.')+'</p><p>'+
        T('记录时勾选「稍后回访」，就能在这里补充用餐时点、实际份量或服用情况。','Turn on a follow-up when logging an entry to add meal timing, portions or medication details later.')+
        '</p><button class="outline" id="seeReminders">'+T('查看提醒间隔','View reminder times')+'</button>',false);
      $('seeReminders').onclick=()=>{$('modal').close();go('profile')}
    };
    $('editorClose').onclick=()=>$('editor').close();
    $('editor').addEventListener('close',()=>{if(!$('editor').open){resetPhoto();edit=null;$('fields').replaceChildren();$('editorError').textContent=''}});
    window.addEventListener('hashchange',()=>go(location.hash.slice(1),false));
    go(location.hash.slice(1),false);
    function refreshClock(){
      if(document.hidden||document.querySelector('dialog[open]'))return;
      if($('date').dateTime!==today()){
        selected=today();header();reload().catch(failure);
      }else{
        header();
        if(space==='showcase'&&openPage==='today'&&selected===today()&&state?.refresh_at&&
           Date.parse(state.refresh_at)<=Date.now()&&!busy)reload().catch(failure);
      }
    }
    setInterval(refreshClock,60000);
    document.addEventListener('visibilitychange',refreshClock)
  }
  document.addEventListener('DOMContentLoaded',bind);
  return {go,refresh,clear,entry,saved,face,selectedDay:()=>selected||today(),selectDate};
})();
