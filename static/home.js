'use strict';
(()=>{
 const menu=$('addMenu');
 const art={
  meal:'<path fill="#f7c185" d="M6 28h52q-2 21-26 21T6 28Z"/><path d="M13 28c-3-7 5-13 12-8 9-14 24-10 25 8" fill="#adcf88"/><path d="M36 28 56 6M42 28 60 14M20 51h24M14 35q4 6 12 7"/>',
  glucose:'<rect x="14" y="6" width="36" height="43" rx="11" fill="#c5bdef"/><rect x="21" y="14" width="22" height="16" rx="3" fill="#fffdf6"/><path d="M32 17q-8 9 0 9t0-9Z" fill="#fa845f"/><circle cx="32" cy="39" r="3" fill="#fffdf6"/><path fill="#fffdf6" d="M28 49h8v10h-8z"/>',
  bp:'<path d="M17 36v8q0 12 16 10t16-19"/><rect x="4" y="12" width="33" height="34" rx="8" fill="#abd9cc"/><rect x="10" y="19" width="21" height="14" rx="2" fill="#fffdf6"/><path d="M13 27h4l2-4 3 6 2-3h4M20 39h2"/><path d="M43 14q6-7 15 0v22q-6 6-15 0z" fill="#f8cc72"/><path d="M43 20q6 5 15 0"/>',
  med:'<g transform="rotate(38 32 32)"><rect x="18" y="6" width="28" height="52" rx="14" fill="#fffdf6"/><path d="M18 32V20A14 14 0 0 1 46 20V32z" fill="#fa9374"/><path d="M24 20q0-6 6-7" stroke="white" stroke-width="3.5"/></g>',
  note:'<path d="M11 9h37v46H11z" fill="#f3d77e"/><path d="M7 17h8m-8 9h8m-8 9h8m-8 9h8M22 19h16m-16 9h9"/><path d="m31 40 19-23 7 6-19 23-10 4Z" fill="#a3cc94"/><path d="m31 40 7 6m9-25 6 6"/>',
  signal:'<circle cx="32" cy="32" r="24" fill="#dff16e"/><path d="M13 33h10l5-13 8 24 5-12h10"/>'
 };
 menu.querySelectorAll('.glyph').forEach(el=>{
  const k=el.parentElement.dataset.add||'signal';
  el.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true" stroke="#213b31" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" fill="none">'+art[k]+'</svg>';
 });
 window.openLogMenu=(scan=false)=>{
  if(menu.open)return;
  menu.dataset.scan=String(!!scan);
  $('chooseTitle').textContent=scan?tr('要识别什么？','What are you scanning?'):tr('记一笔','Add an entry');
  menu.querySelector('[data-add=note]').hidden=$('self').hidden=!!scan;
  menu.showModal();
 };
 $('logOpen').onclick=()=>window.openLogMenu();
 $('closeLog').onclick=()=>menu.close();
 menu.addEventListener('click',e=>{
  const add=e.target.closest('[data-add]');
  if(add)$('editor').dataset.mode=menu.dataset.scan==='true'?'scan':'manual';
  if(e.target.closest('#shortcuts button,#example'))menu.close();
  if(e.target===menu){
   const r=menu.getBoundingClientRect();
   if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)menu.close();
  }
 },true);
 $('editor').addEventListener('close',()=>{if(!$('editor').open)delete $('editor').dataset.mode});
 $('testLink').onclick=()=>$('self').click();
 $('language').onclick=()=>{
  try{localStorage.setItem('glass.lang',english?'zh':'en');location.reload()}
  catch{notice(tr('需要允许浏览器保存语言偏好。','Enable local storage to change language.'))}
 };
})();
