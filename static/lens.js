'use strict';

// Replay uses the normal local scan and confirmation paths. No device permissions.
window.Lens=(()=>{
  const t=window.tr;
  const scenes={
    glucose:{file:'/static/glucose.png',label:t('血糖','Glucose')},
    bp:{file:'/static/bp.png',label:t('血压','Blood pressure')},
    meal:{file:'/static/meal.jpg',label:t('饮食','Meal')}
  };
  const dialog=document.createElement('dialog');
  dialog.id='lensReplay';
  dialog.setAttribute('aria-labelledby','lensTitle');
  dialog.setAttribute('aria-describedby','lensMode');
  dialog.innerHTML='<div class="line"><h2 id="lensTitle">'+icon('glasses')+
    t('回放眼镜拍摄','Replay a capture')+'</h2><button id="lensCancel" type="button">'+t('取消','Cancel')+'</button></div>'+
    '<p id="lensMode">'+t('模拟眼镜回传。只使用样图，确认后存入示例日记。','Simulated glasses capture. Confirmed entries go to the sample journal.')+'</p>'+
    '<div id="lensBody"></div>';
  document.body.append(dialog);
  const body=dialog.querySelector('#lensBody');
  const cancel=dialog.querySelector('#lensCancel');
  const replayMode=$('lensMode').textContent;
  const replayTitle=$('lensTitle').innerHTML;
  Object.assign(window.lex??={},{
    '待核对已满，请先处理一条。':'Review or discard one of your 20 pending frames first.',
    '这张画面已处理或已过期，请刷新。':'This frame was already reviewed or has expired. Refresh the list.',
    '这张画面的内容已变更，请刷新。':'This frame has changed. Refresh the list.',
    '请核对画面时间和内容。':'Check the capture time and details.',
    '仅示例日记可暂存画面。':'Review later is available only in the sample journal.'
  });
  let request=null,scene='',draft=null,saving=false;
  let capture='',at='',pendingKey='',queueRequest=null,expiry;
  const validSpace=()=>space==='showcase'&&state?.scope==='showcase';
  const current=token=>!!token&&request===token&&!token.signal.aborted&&dialog.open&&validSpace();
  function close(){
    if(saving)return;
    clear();
    if(dialog.open)dialog.close();
  }
  function clear(){
    request?.abort();request=null;
    scene='';draft=null;capture='';pendingKey='';at='';body.replaceChildren();
    $('lensMode').textContent=replayMode;
    $('lensTitle').innerHTML=replayTitle;
    cancel.textContent=t('取消','Cancel');
  }
  cancel.onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.onclose=()=>{if(!dialog.open)clear()};
  window.addEventListener('hashchange',close);
  function choose(){
    clear();
    body.innerHTML='<p class="lensCopy">'+t('选一张样图，让 Pip 在本机识别。','Pick an image for Pip to scan on this device.')+'</p>'+
      Object.entries(scenes).map(([k,s])=>'<button type="button" data-lens="'+k+'"><img alt="" src="'+s.file+'">'+
        s.label+icon('right')+'</button>').join('');
    body.querySelectorAll('[data-lens]').forEach(btn=>btn.onclick=()=>read(btn.dataset.lens));
  }
  function open(){
    if(!validSpace()||dialog.open||saving)return false;
    choose();dialog.showModal();return true;
  }
  // Whitelist observed fields only. Never turn a photo into a portion or meal time.
  function candidate(response){
    const d=response.data||{};
    if(scene==='meal')return {foods:String(d.foods||'').trim(),portion:''};
    if(scene==='glucose')return {value:String(d.value||''),unit:d.unit||'',relation:''};
    const rows=Array.isArray(response.rows)?response.rows.join(' '):'';
    const unit=d.unit||(/mm\s*hg/i.test(rows)&&!/kpa/i.test(rows)?'mmHg':'');
    return {sys:String(d.sys||''),dia:String(d.dia||''),pulse:String(d.pulse||''),unit};
  }
  function complete(d){
    const integer=n=>/^\d{1,3}$/.test(n)&&Number(n)>0;
    if(scene==='meal')return d.foods.trim().length>0&&d.foods.length<=180&&d.portion.length<=100;
    if(scene==='glucose')return ['mg/dL','mmol/L'].includes(d.unit)&&
      /^\d{1,3}(?:\.\d{1,2})?$/.test(d.value)&&Number(d.value)>0;
    return d.unit==='mmHg'&&integer(d.sys)&&integer(d.dia)&&+d.sys>+d.dia&&(!d.pulse||integer(d.pulse));
  }
  function frame(){
    const s=scenes[scene];
    body.innerHTML='<figure class="lensView"><img src="'+s.file+'" alt="'+s.label+'"></figure>'+
      '<div class="lensMeta">'+(capture?'<b>'+s.label+'</b>':'<button id="lensSwitch">'+icon('left')+t('换画面','Change frame')+'</button>')+
      '<span id="lensEngine"></span></div><div id="lensReply" aria-live="polite"></div>'+
      '<div id="lensAfter"></div><p id="lensProgress" role="status"></p><p id="lensWarning" role="alert"></p>';
  }
  async function read(k){
    if(!validSpace()||!dialog.open||saving||!Object.hasOwn(scenes,k))return;
    clear();
    const token=request=new AbortController();
    scene=k;
    // Freeze the original capture time, including when review crosses midnight.
    at=new Date(Date.parse(instant())+8*3600000).toISOString().slice(0,19)+'+08:00';
    const s=scenes[k];
    frame();
    $('lensSwitch').onclick=choose;
    $('lensSwitch').focus({preventScroll:true});dialog.scrollTop=0;
    const reply=$('lensReply');
    reply.innerHTML='<p role="status" class="lensReading">'+t('正在回传画面…','Receiving frame…')+'</p>';
    try{
      const response=await fetch(s.file,{signal:token.signal});
      if(!response.ok)throw Error();
      const blob=await response.blob();
      if(!current(token))return;
      reply.firstChild.textContent=t('本机识别中，首次载入可能需一分钟…','Scanning locally. The first scan can take a minute…');
      const result=await api('photo?kind='+k,blob,token.signal);
      if(!current(token))return;
      $('lensEngine').textContent=window.say(result.engine);
      draft=candidate(result);
      if(scene==='meal')draft.foods=window.foodCandidate(draft.foods);
      if(!complete(draft)){
        reply.innerHTML='<p>'+esc(window.say(result.note)||t('画面信息不完整。','This reading is incomplete.'))+'</p>'+
          '<button class="primary" id="lensEdit">'+t('在手机补充','Complete on phone')+'</button>';
        $('lensEdit').onclick=edit;
      }else review();
      $('lensAfter').innerHTML='<button id="lensLater">'+t('稍后核对','Review later')+'</button>'+
        '<small>'+t('暂存 24 小时，未计入日记','Kept for 24 hours · not logged')+'</small>';
      $('lensLater').onclick=defer;
    }catch{
      if(!current(token))return;
      reply.innerHTML='<p role="alert">'+t('未能读取画面，未写入日记。','Could not read this frame. Nothing saved.')+'</p>'+
        '<button class="outline" id="lensRetry">'+t('重试','Retry')+'</button>';
      $('lensRetry').onclick=()=>read(k);
    }
  }
  function review(){
    if(!current(request)||!complete(draft))return;
    const d=draft;
    const display=scene==='meal'?d.foods:scene==='glucose'?d.value+' '+d.unit:
      d.sys+' / '+d.dia+' mmHg'+(d.pulse?' · '+d.pulse+' bpm':'');
    const meal=scene==='meal';
    $('lensReply').innerHTML='<strong class="lensResult">'+esc(display)+'</strong>'+
      '<p>'+t('和照片对得上吗？核对后就可以保存。','Does this match the photo? Check before saving.')+'</p>'+
      (meal?'<label>'+t('吃下的份量（选填）','Portion eaten (optional)')+
       '<input id="lensPortion" maxlength="100" placeholder="'+t('例如一半','For example, half')+'" value="'+esc(d.portion)+'"></label>':'')+
      (scene==='glucose'?'<fieldset id="lensTiming"><legend>'+t('用餐关系（选填）','Meal timing (optional)')+'</legend>'+
        [['空腹','Fasting'],['餐前','Before a meal'],['餐后','After a meal']].map(([zh,en])=>
          '<button type="button" aria-pressed="'+(d.relation===zh)+'" data-timing="'+zh+'">'+t(zh,en)+'</button>').join('')+'</fieldset>':'')+
      '<div class="lensActions"><button id="lensEdit">'+t('修改','Edit')+'</button>'+
      '<button id="lensConfirm" class="primary">'+icon('check')+t('确认保存','Confirm & save')+'</button></div>';
    if(meal)$('lensPortion').oninput=e=>{d.portion=e.target.value.trim()};
    if(scene==='glucose'){
      const buttons=$('lensTiming').querySelectorAll('button');
      for(const btn of buttons)btn.onclick=()=>{
        d.relation=d.relation===btn.dataset.timing?'':btn.dataset.timing;
        for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.timing===d.relation))
      };
    }
    $('lensEdit').onclick=edit;
    $('lensConfirm').onclick=confirm;
    dialog.scrollTop=0;
  }
  function edit(){
    if(!current(request)||saving)return;
    const input=(key,label,mode='text',limit=3,required=true)=>
      '<label>'+label+'<input name="'+key+'" inputmode="'+mode+'" maxlength="'+limit+'" '+
        (required?'required ':'')+'value="'+esc(draft[key])+'"></label>';
    const units=scene==='bp'?['mmHg']:['mmol/L','mg/dL'];
    const unit='<label>'+t('原图单位','Unit shown')+'<select name="unit" required><option value="">'+
      t('选单位','Select unit')+'</option>'+units.map(v=>'<option'+(draft.unit===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>';
    const fields=scene==='glucose'?input('value',t('读数','Reading'),'decimal',6)+unit:
      scene==='bp'?input('sys',t('收缩压','Systolic'),'numeric')+input('dia',t('舒张压','Diastolic'),'numeric')+
        input('pulse',t('脉搏（选填）','Pulse (optional)'),'numeric',3,false)+unit:
      input('foods',t('食物','Foods'),'text',180);
    $('lensReply').innerHTML='<form id="lensForm"><div class="lensFields">'+fields+
      '</div><p role="alert" id="lensError"></p><button class="primary" id="lensReview">'+t('核对结果','Review changes')+'</button></form>';
    $('lensForm').onsubmit=e=>{
      e.preventDefault();
      if(!current(request))return;
      const values={...draft,...Object.fromEntries(new FormData(e.target))};
      if(!complete(values)){
        $('lensError').textContent=t('请核对原图与填写的内容。','Check these values against the frame.');return;
      }
      draft=values;review();$('lensEdit').focus({preventScroll:true});
    };
    $('lensForm').querySelector('input').focus();
  }
  // Defer, discard and confirm are exclusive. Closing a restored frame never deletes it.
  async function write(action,message){
    const token=request;
    if(saving||!current(token))return;
    saving=true;
    $('lensWarning').textContent='';
    $('lensProgress').textContent=t('处理中…','Working…');
    dialog.querySelectorAll('button,input,select').forEach(b=>b.disabled=true);
    try{
      await action();
      if(!current(token))return;
      dialog.close();
      if(message)notice(message);
    }catch(e){
      if(current(token)){
        $('lensWarning').textContent=window.say(e.message);
        // A lost response to an immediate save cannot be retried by capture ID.
        if(!message&&!capture){
          $('lensReply').textContent=t('请先查看示例日记再重试。','Check the sample journal before retrying.');
          $('lensAfter').replaceChildren();
        }
      }
    }finally{
      saving=false;
      if($('lensProgress'))$('lensProgress').textContent='';
      dialog.querySelectorAll('button,input,select').forEach(b=>b.disabled=false);
      refresh();
    }
  }
  function confirm(){
    if(!draft||!complete(draft)||$('lensForm'))return;
    return write(()=>saveEvent({kind:scene,at,source:'glass-photo',device:'demo:'+scene,
      ...(capture?{capture_id:capture}:{}),data:{...draft},confirmed:true,remind:false}));
  }
  function defer(){
    if(capture||!draft)return;
    const form=$('lensForm');
    const data=form?{...draft,...Object.fromEntries(new FormData(form))}:{...draft};
    return write(async()=>{
      pendingKey||=crypto.randomUUID();
      const result=await api('captures',{capture_id:pendingKey,kind:scene,at,data},request.signal);
      if(result.item?.capture_id!==pendingKey)throw Error(t('请刷新待核对列表。','Refresh your review list.'));
    },t('已暂存到待核对，尚未写入日记。','Ready to review. Nothing logged yet.'));
  }
  function discardOptions(ask=false){
    const after=$('lensAfter');
    if(!ask){
      after.innerHTML='<button id="lensDiscard">'+t('丢弃画面','Discard frame')+'</button>'+
        '<small>'+t('关闭会保留原暂存内容','Close to keep the original draft')+'</small>';
      $('lensDiscard').onclick=()=>discardOptions(true);
      return;
    }
    after.innerHTML='<span>'+t('丢弃后无法恢复。','This cannot be undone.')+'</span>'+
      '<button id="lensKeep">'+t('保留','Keep')+'</button><button id="lensDiscardOK">'+t('确认丢弃','Discard now')+'</button>';
    $('lensKeep').onclick=()=>{discardOptions();$('lensDiscard').focus()};
    $('lensKeep').focus();
    $('lensDiscardOK').onclick=()=>write(async()=>{
      const result=await api('captures/discard',{capture_id:capture},request.signal);
      if(!result.ok)throw Error(t('请刷新待核对列表。','Refresh your review list.'));
    },t('已丢弃这张画面。','Frame discarded.'));
  }
  function resume(item){
    if(!validSpace()||dialog.open||saving||!item)return;
    if(Date.parse(item.at)+86400000<=Date.now()){refresh();return}
    clear();
    request=new AbortController();
    capture=item.capture_id;scene=item.kind;at=item.at;
    draft=candidate(item);
    if(scene==='glucose')draft.relation=item.data.relation||'';
    if(scene==='meal')draft.portion=String(item.data.portion||'');
    $('lensTitle').innerHTML=icon('glasses')+t('核对眼镜画面','Review a capture');
    $('lensMode').textContent=t('示例日记 · 待核对。确认后按拍摄时间记录。','Sample journal · Confirm to log at capture time.');
    cancel.textContent=t('关闭','Close');
    frame();
    $('lensEngine').textContent=stamp(at)+' · '+t('香港时间','HKT');
    discardOptions();
    dialog.showModal();
    if(complete(draft))review();
    else edit();
    dialog.scrollTop=0;
  }
  function renderQueue(host,items){
    host.hidden=!items.length;
    if(!items.length){host.replaceChildren();return}
    const n=items.length;
    const row=(item,i)=>'<button data-capture="'+i+'" aria-haspopup="dialog">'+
      (i?'':icon('glasses'))+'<span>'+
      (i?'':'<b>'+t(n+' 张待核对',n+' to review')+'</b>')+
      '<span>'+scenes[item.kind].label+' · '+esc(stamp(item.at))+'</span>'+
      (i?'':'<small>'+t('未计入日记 · 暂存 24 小时','Not logged · kept for 24 hours')+'</small>')+
      '</span>'+icon('right')+'</button>';
    const expanded=host.querySelector('details')?.open;
    host.innerHTML=row(items[0],0)+(n===1?'':'<details'+(expanded?' open':'')+'><summary>'+
      t('其他 '+(n-1)+' 张画面',(n-1)+' more to review')+'</summary>'+
      items.slice(1).map((item,i)=>row(item,i+1)).join('')+'</details>');
    host.querySelectorAll('[data-capture]').forEach(btn=>btn.onclick=()=>{
      if(host.contains(btn))resume(items[Number(btn.dataset.capture)]);
    });
  }
  async function refresh(){
    clearTimeout(expiry);
    queueRequest?.abort();
    const host=$('reviewQueue');
    if(!validSpace()){
      if(host)renderQueue(host,[]);
      if(dialog.open){clear();dialog.close()}
      return;
    }
    if(!host)return;
    const token=queueRequest=new AbortController();
    try{
      const result=await api('captures',undefined,token.signal);
      if(!validSpace()||token.signal.aborted)return;
      const items=result.scope==='showcase'&&Array.isArray(result.items)?result.items.filter(item=>
        item&&Object.hasOwn(scenes,item.kind)&&typeof item.capture_id==='string'&&item.capture_id&&item.data&&
        typeof item.at==='string'&&Date.parse(item.at)+86400000>Date.now()):[];
      renderQueue(host,items);
      if(items.length)expiry=setTimeout(refresh,Math.min(...items.map(i=>Date.parse(i.at)))+86400000-Date.now()+100);
    }catch{
      if(!token.signal.aborted&&validSpace()){
        host.hidden=false;
        host.innerHTML='<button type="button" id="retryReview">'+t('待核对列表暂不可用，点此重试','Review list unavailable. Tap to retry.')+'</button>';
        $('retryReview').onclick=refresh;
      }
    }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&validSpace())refresh()});
  return {open,close,refresh};
})();
