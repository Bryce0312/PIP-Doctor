'use strict';

// Only completion flags are persisted. No media, draft text or record IDs.
document.addEventListener('DOMContentLoaded',()=>{
  const home=$('today'), editor=$('editor'), start=$('logOpen');
  if(!home||!editor||!start)return;
  const t=(zh,en)=>window.tr?.(zh,en)??zh;
  const hints={
    today:t('我是 Pip。拍张照或写一句，我来帮你整理。','I’m Pip. Start with a photo or a note, and I’ll help you keep track.'),
    sample:t('点回放，选张样图让我读一读。核对后只会记入示例日记。','Replay a capture and pick a photo for me to scan. What you confirm stays in this sample journal.'),
    meal:t('拍下整份餐食，再选出自己吃的食物。份量可以餐后补。','Fit the whole meal in the frame. Keep what you ate and add portions later.'),
    bp:t('拍全 SYS 和 DIA 两行。避开反光，核对时别把心率当成低压。','Keep SYS and DIA in frame. Avoid glare and check that the pulse stays separate.'),
    glucose:t('让数字和单位一起入镜。保存前，对照原表检查小数点。','Keep the number and unit in frame. Check the decimal point against your meter.'),
    med:t('照片只帮助读取药名。服用状态需要你单独确认。','A photo helps with the name only. Choose what happened to this dose yourself.'),
    note:t('先写下想记住的事。精力自评可以留空。','Write what you want to remember. You can leave energy blank.')
  };
  const prefix='glass.tips.v1.';
  const seen=new Set();
  function read(key){
    if(seen.has(key))return true;
    try{return localStorage.getItem(prefix+key)==='1'}catch{return false}
  }
  function mark(key){
    seen.add(key);
    try{localStorage.setItem(prefix+key,'1')}catch{}
  }
  let active=null;
  function dismiss(refocus=false) {
    if(!active)return;
    const {el,key,host}=active;
    active=null;
    el.remove();
    if(host)host.hidden=true;
    if(!refocus)return;
    const target=key==='sample'?$('lensStart'):key==='today'?start:editor.querySelector('#fields textarea')||
      (!$('visual').hidden?$('pick'):editor.querySelector('#fields input'))||$('editorClose');
    target?.focus({preventScroll:true});
  }
  function showTip(key) {
    const isHome=key==='today'||key==='sample';
    const host=isHome?$('tourAnchor'):null;
    const el=document.createElement('div');
    el.className='glassTip '+(isHome?'tipIntro':'tipEditor');
    el.setAttribute('role','status');
    el.setAttribute('aria-atomic','true');
    const dismissLabel=t('关闭提示','Dismiss tip');
    el.innerHTML='<svg viewBox="0 0 26 24" fill="none" aria-hidden="true" class="guideMark">'+
      '<path d="M3 13C3 7 8 4 14 4s10 4 10 9-5 9-11 9H5l1-3q-3-2-3-6Z" fill="currentColor"/>'+
      '<path d="M10 11v2m7-2v2m-6 3q2 2 5 0" stroke="#202620" stroke-width="1.65" stroke-linecap="round"/></svg>'+
      '<span>'+hints[key]+'</span><button type="button" aria-label="'+dismissLabel+'" title="'+dismissLabel+'">'+
      '<svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">'+
      '<path d="m4 4 10 10M14 4 4 14"/></svg></button>';
    el.querySelector('button').onclick=()=>dismiss(true);
    if(isHome){
      if(host){host.hidden=false;host.append(el)}
      else start.insertAdjacentElement('afterend',el);
    }else{
      const header=editor.querySelector(':scope > .line');
      if(header)header.after(el);else editor.prepend(el);
    }
    active={key,el,host};
    if(key!=='sample')mark(key);
  }
  function reconcile(){
    const other=document.querySelector('dialog[open]:not(#editor)');
    let key='';
    if(!other&&!document.hidden) {
      if(editor.open){
        const k=editor.dataset.kind;
        if(editor.dataset.edit!=='true'&&Object.hasOwn(hints,k))key=k;
      }else if(!home.hidden&&start.getClientRects().length){
        // Only Replay tips can start a sample walkthrough. Keep it open on DOM updates.
        key=space!=='showcase'?'today':active?.key==='sample'?'sample':'';
      }
    }
    if(key===active?.key)return;
    dismiss();
    if(key&&!read(key))showTip(key);
  }
  // Do not watch the document subtree or the entry form. Typing never retriggers a hint.
  const watcher=new MutationObserver(reconcile);
  watcher.observe(home,{attributes:true,attributeFilter:['hidden']});
  watcher.observe(editor,{attributes:true,attributeFilter:['open','data-kind','data-edit']});
  document.querySelectorAll('dialog:not(#editor)').forEach(el=>watcher.observe(el,{attributes:true,attributeFilter:['open']}));
  document.addEventListener('visibilitychange',reconcile);
  window.addEventListener('pageshow',reconcile);
  start.addEventListener('click',()=>dismiss());
  document.addEventListener('keydown',e=>{
    if(!active||e.key!=='Escape'||e.defaultPrevented)return;
    if(document.querySelector('dialog[open]:not(#editor)'))return;
    e.preventDefault();
    dismiss(active.el.contains(document.activeElement));
  });
  editor.addEventListener('cancel',e=>{
    // Native back may issue "cancel" without a key event. Close just the
    // first-use hint before dispatching the editor's discard confirmation.
    if(active&&active.key!=='today'){
      e.preventDefault();
      e.stopImmediatePropagation();
      dismiss(active.el.contains(document.activeElement));
    }
  },true);
  $('restartTour')?.addEventListener('click',()=>{
    dismiss();
    if(space==='showcase'){
      Journal.go('today');
      showTip('sample');
      $('lensStart').focus();
      return;
    }
    for(const key of Object.keys(hints)){
      try{localStorage.removeItem(prefix+key)}catch{}
    }
    seen.clear();
    Journal.go('today');
    reconcile();
    start.focus();
  });
  reconcile();
});
