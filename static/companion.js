'use strict';
// Demonstration media is a strict allowlist of built-in public examples.
// Personal uploads and snippets never acquire a thumbnail or a sample origin.
const Companion=(()=>{
 const samples={meal:'/static/meal.jpg',bp:'/static/bp.png',glucose:'/static/glucose.png'};
 const phrasing={
  'Oats, berries and yogurt':'燕麦、莓果和酸奶','One bowl':'一碗','Demo tablet A':'示例药品 A',
  'Confirmed by voice.':'已通过语音确认。','Rice, chicken and broccoli':'米饭、鸡肉和西兰花',
  'Walked by the harbour after lunch.':'午饭后在海边散步。','Noodles with tomato and egg':'番茄鸡蛋面',
  'Salmon, rice and green beans':'三文鱼、米饭和四季豆','Tofu, mushrooms and rice':'豆腐、蘑菇和米饭',
  'Chicken and avocado sandwich':'鸡肉牛油果三明治','Soup with sourdough toast':'汤和酸面包片',
  'Pasta with roasted vegetables':'烤蔬菜意面','Spinach dumplings and tea':'菠菜饺子和茶',
  'Most':'大部分','All':'全部','Half':'一半','A little':'少量','One plate':'一盘','Six dumplings':'六个饺子',
  'Took the stairs to class.':'今天走楼梯去上课。','A quiet walk before the rain.':'下雨前散了一会儿步。',
  'Met a friend for tea.':'和朋友喝了茶。','Took a short break between meetings.':'会议间隙休息了一会儿。',
  'Read outside for a while.':'在户外读了一会儿书。','Stayed in the library until dinner.':'在图书馆待到晚饭时间。',
  'Got off one stop early and walked.':'提前一站下车，走了一段路。','Lunch in the park today.':'今天在公园吃午餐。',
  'A busy morning. Glad to be outside.':'忙了一上午，出来走走挺好。','Went for a swim with friends.':'和朋友一起游泳。'
 };
 const active=()=>space==='showcase';
 const narrow=matchMedia('(max-width:760px)');
 function placePhotos(){
  const strip=$('fromLens');
  if(narrow.matches)$('reviewQueue').before(strip);
  else document.querySelector('.energyBox').prepend(strip);
 }
 narrow.addEventListener('change',placePhotos);
 placePhotos();
 function text(e,s){
  if(!active()||english||!e.id?.startsWith('story-'))return s;
  // A portion reply revises the meal without changing its built-in food name.
  // Never run free text notes or feedback through this dictionary after editing.
  if(e.rev>1 && !(['meal','餐食'].includes(e.kind)&&Object.hasOwn(phrasing,s.split(' · ')[0])))return s;
  return s.split(' · ').map(part=>Object.hasOwn(phrasing,part)?phrasing[part]:part).join(' · ');
 }
 const viaLens=e=>e.source==='glass-photo'||e.source==='glass-voice';
 const origin=e=>active()?' · '+(srcNames[e.source]||tr('手机','Phone')):'';
 const photo=e=>active()&&e.source==='glass-photo'&&e.device==='demo:'+e.kind&&Object.hasOwn(samples,e.kind)?samples[e.kind]:'';
 function inspect(e){
  const src=photo(e);if(!src)return;
  modal(tr('查看原图','Review photo'),
    '<figure class="sourceFrame"><img alt="'+esc(names[e.kind])+'" src="'+src+'"><figcaption>'+
    esc(stamp(e.at))+' · '+esc(names[e.kind])+' · '+tr('眼镜拍摄模拟图','Simulated glasses capture')+'</figcaption></figure>'+
    '<p class="sourceFact">'+esc(logTitle(e))+'</p><small>'+tr('你可以修订记录，原图保持不变。','You can edit the entry without changing the photo.')+'</small>'+
    '<div class="actions"><button class="primary" id="sourceDetail">'+tr('本次回顾','View insights')+'</button><button id="sourceCorrect">'+tr('修订记录','Edit entry')+'</button></div>',false);
  $('sourceDetail').onclick=()=>{$('modal').close();GlassBrief.confirmed(e)};
  $('sourceCorrect').onclick=()=>{$('modal').close();Journal.entry(e.kind,e)};
 }
 function clear(){
  $('filmstrip').replaceChildren();show('fromLens',false);
  $('arrivalCount').replaceChildren();show('arrivalCount',false);
 }
 function render(selected,events,now){
  clear();show('follow',!!state?.next&&now);
  if(!active())return;
  const captures=events.filter(viaLens).length;
  const date=now?tr('今天','Today'):selected.slice(5).replace('-','/');
  $('arrivalCount').textContent=tr(date+' · 共 '+events.length+' 条，'+captures+' 条来自眼镜',
   date+' · '+events.length+(events.length===1?' entry':' entries')+' · '+captures+' via glasses');
  show('arrivalCount');
  const photos=events.filter(photo);
  if(!photos.length)return;
  show('fromLens');
  const shownPhotos=photos.filter((e,i)=>photos.findIndex(other=>other.kind===e.kind)===i);
  for(const e of shownPhotos){
   const button=document.createElement('button');
   const compact=e.kind==='glucose'?e.data.value+' '+e.data.unit:e.kind==='bp'?e.data.sys+'/'+e.data.dia+' mmHg':text(e,e.data.foods);
   const label=e.kind==='bp'?tr('血压','BP'):names[e.kind];
   button.innerHTML='<img src="'+photo(e)+'" alt=""><span><small>'+esc(e.at.slice(11,16))+' · '+esc(label)+'</small><strong>'+esc(compact)+'</strong></span>'+icon('right');
   button.onclick=()=>inspect(e);
   $('filmstrip').append(button)
  }
 }
 function sync(){
  document.body.classList.toggle('isStory',active());
  show('showcaseBar',active());show('lensStart',active());show('toShowcase',!active());
  show('briefSample',!active());
  for(const item of ['personal','demo','showcase'])$(item).classList.toggle('selected',space===item);
  $('logOpen').querySelector('[data-zh]').textContent=active()?tr('手填','Add'):tr('记一笔','Add entry');
  $('upload').querySelector('[data-zh]').textContent=active()?tr('拍照','Scan'):tr('拍照识别','Scan');
  $('lensStart').disabled=active()&&state?.scope!=='showcase';
  window.Lens.refresh();
 }
 $('showcase').onclick=()=>{if(!active())location.assign('/?showcase=1#today');else Journal.go('today')};
 $('lensStart').onclick=()=>window.Lens.open();
 window.addEventListener('popstate',()=>{if(isShowcaseURL()!==active())location.reload()});
 sync();
 return {sync,clear,render,origin,text,photo,inspect};
})();
