'use strict';
const GlassBrief=(()=>{
 let serial=0,scope='day',sample=false,anchor=null;
 let running=null;
 const t=(zh,en)=>window.tr?.(zh,en)??zh;
 const english=()=>t('zh','en')==='en';
 const labels={now:['本次反馈','This entry'],day:['今天','Today'],week:['近 7 天','Last 7 days'],long:['近 90 天','Last 90 days']};
 const tokens={
   充沛:'High',一般:'Usual',偏低:'Low',今天:'Today',当日:'Same day',本次:'This entry',
   '近 7 天':'Last 7 days','近 90 天':'Last 90 days','此前 7 天':'Previous 7 days','再往前 83 天':'Earlier 83 days',
   '前一个 7 天':'Previous 7 days','前一个 90 天':'Previous 90 days',
   '晚间或凌晨':'night',上午:'morning',下午:'afternoon',空腹:'fasting',餐前:'before meals',餐后:'after meals',未标注:'unspecified',其他:'other',
   仅看到包装:'Package only',已服用:'Taken',未服用:'Not taken',不确定:'Unsure',
   记录范围:'History',本人标注:'Your status',本次份量:'Portion',对照:'Comparison',可比性:'Coverage',分段:'Period',
   精力:'Energy',回访:'Check-ins',短测:'Self-check',血糖:'Glucose',血压:'Blood pressure',餐食:'Meal',用药:'Medication',随记:'Note',
   '本机统计':'Local summary','本机统计 · AI 暂不可用':'Local summary. AI is unavailable.',
   '本机统计 · 模型忙，请稍后重试':'Local summary. The model is busy.',
   'Qwen3-VL 2B · 本机':'Qwen3-VL 2B on this device',
   '本次实际份量还没填写':'You haven’t logged a portion yet.',
   '已填写本次份量':'Your portion was recorded.',
   '过去 90 天没有其他日期的记录可供对照':'No other days were logged in the previous 90 days.',
   '这顿实际吃了多少，有没有剩下的？':'How much did you eat? Did you leave anything?',
   '这条先保留当前状态。能确认是否服过时再补记。':'Leave the status as it is until you can confirm whether you took it.',
   '这次是空腹、餐前还是餐后？拿不准可以留空。':'Was this fasting, before a meal or after a meal? Leave it blank if you’re unsure.',
   '想补一句当时的感受吗？':'How did you feel at the time?',
   '想记录一下自己的精力吗？':'Want to check in on your energy?',
   '这段时间你给过不同的精力自评，想选两天写下当时的感受吗？':'Your energy varied. Want to think back to two different days?',
   '这段时间还没有精力自评，想从今天开始记一次吗？':'No energy check-ins during this period. Would you like to start today?',
   '回想最近的提醒，哪个时段更适合你？':'When would a check-in be most helpful?'
 };
 const word=s=>Object.hasOwn(tokens,s)?tokens[s]:s;
 const count=(n,singular,plural=singular+'s')=>n+' '+(+n===1?singular:plural);
 const dayCount=n=>count(n,'day');
 const date=(s,year=false)=>english()?new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{
   timeZone:'UTC',month:'short',day:'numeric',...(year?{year:'numeric'}:{})
 }):s;
 const levels={'充沛':'high','一般':'usual','偏低':'low'};
 function entryTitle(e,synthetic){
   if(!english())return Companion.text(e,e.title);
   // Translate structural markers only. Keep free text, medicine and food names intact.
   const s=e.title;
   if(e.kind==='随记')return s==='精力自评'?'Energy check-in':s;
   if(e.kind==='餐食')return (synthetic?s.replace('米饭、鸡肉、西兰花','Rice, chicken, broccoli').replace('面条、番茄、鸡蛋','Noodles, tomato, egg').replace(/一碗$/,'One bowl'):s)
     .replace(/ · 实际摄入待确认$/,' · Portion pending');
   if(e.kind==='短测')return s.replace('反应','Reaction').replace('静音占比','Silence').replace('有干扰','Noisy').replace('安静','Quiet');
   return s.replace(/ · 脉搏 (\d+) 次\/分/,' · $1 bpm').replace(/ · ([^·]+)$/,(_,value)=>' · '+word(value));
 }
 // Localize the backend's restricted, machine-authored templates only. Never parse the user's note.
 function fact(s,span){
   if(!english())return s.replace('随记记录已确认','已保存随记').replace('当前窗口有','这段时间有')
     .replace('对照期有',({week:'前一周',long:'此前 90 天',day:'此前 7 天'}[span]||'对照期')+'有')
     .replace('暂不比较变化','还看不出变化').replace('前一个 7 天','前一周').replace('前一个 90 天','此前 90 天');
   if(Object.hasOwn(tokens,s))return word(s);
   const raw=s.replace(/。$/,'');
   if(Object.hasOwn(tokens,raw))return word(raw);
   const m=raw.match(/^(\d+) 月 (\d+) 日你标注了精力偏低/);
   if(m)return 'You reported low energy on '+date('2000-'+m[1]+'-'+m[2])+'. What were you doing that day?';
   if(raw.endsWith('？')||raw.endsWith('?'))return /精力/.test(raw)?'What do you remember about your energy?':'Would you like to add how you felt?';
   const status=(s)=>s.replace(/(偏低|充沛|一般|仅看到包装|已服用|未服用|不确定) (\d+) (?:天|条)/g,(_,v,n)=>n+' '+word(v).toLowerCase()).replaceAll('、',', ');
   const result=raw
     .replace(/^只看有自评的日子，这段时间有 (\d+\/\d+) 天标注精力偏低，(前一个 \d+ 天)有 (\d+\/\d+) 天。未自评的日期不参与比较$/,(_,n,period,p)=>'Low energy on '+n+' check-in days, compared with '+p+' in the '+word(period).toLowerCase())
     .replace(/^当前窗口有 (\d+) 天精力自评，对照期有 (\d+) 天，暂不比较变化$/,(_,n,p)=>'Energy logged on '+dayCount(n)+' vs. '+dayCount(p)+' in the previous period. Too few check-ins to compare')
     .replace(/^(\d+) 月 (\d+) 日起的 30 天，/,(_,mo,day)=>'30 days from '+date('2000-'+mo.padStart(2,'0')+'-'+day.padStart(2,'0'))+' · ')
     .replace(/^近 7 天有 (\d+) 天留下记录，前一个 7 天有 (\d+) 天$/,(_,n,p)=>'Entries on '+dayCount(n)+' this week and '+dayCount(p)+' the week before')
     .replace(/^(\d+) 次明确评价里，有 (\d+) 次希望晚点再问$/,'You asked for a later check-in $2 out of $1 times')
     .replace(/^当天此前还有 (\d+) 条(.+?)记录$/,(_,n,k)=>word(k)+' · '+count(n,'earlier entry','earlier entries')+' that day')
     .replace(/^本次用药状态为“(.+)”$/,(_,v)=>'Medication status · '+word(v))
     .replace(/(再往前 83 天|此前 7 天|今天|近 7 天|近 90 天)有 (\d+) 天留下了其他记录，没有同类记录/,(_,v,n)=>word(v)+' · Other entries on '+dayCount(n)+', none of this type')
     .replace(/^(再往前 83 天|此前 7 天|今天|近 7 天|近 90 天)[，的]/,(_,v)=>word(v)+' · ')
     .replace(/有 (\d+) 天自评精力，(.+)$/,(_,n,items)=>dayCount(n)+' of energy check-ins ('+status(items)+')')
     .replace(/最近一次自评精力(偏低|充沛|一般)/,(_,v)=>'Latest energy check-in · '+word(v))
     .replace(/(\d+) 条餐食记录中，(\d+) 条填写了实际份量/,(_,n,p)=>+n===1?(+p?'Portion recorded for your meal':'Your meal is missing a portion'):'Portions recorded for '+p+' of '+n+' meals')
     .replace(/(\d+) 条用药记录中，(.+)$/,(_,n,items)=>count(n,'medication entry','medication entries')+' ('+status(items)+')')
     .replace(/(\d+) 条血糖记录中，(\d+) 条有数字、单位和明确的进餐时点/,(_,n,p)=>+n===1?(+p?'Glucose reading includes a number, unit and meal timing':'Glucose entry is missing a numeric value, unit or meal timing'):p+' of '+n+' glucose entries have a number, unit and meal timing')
     .replace(/(\d+) 条短测中，(\d+) 条来自安静环境/,(_,n,p)=>p+' of '+count(n,'self-check')+' in a quiet place')
     .replace(/(\d+) 条餐食记录出现过这次标注的食物名称/,(_,n)=>count(n,'meal entry','meal entries')+' with matching food names')
     .replace(/(血压|随记)记录 (\d+) 条，分布在 (\d+) 天/,(_,k,n,d)=>word(k)+' · '+count(n,'entry','entries')+' on '+dayCount(d))
     .replace(/(\d+) 天有记录/,(_,n)=>'Entries on '+dayCount(n))
     .replace(/(同为)?(上午|下午|晚间或凌晨|空腹|餐前|餐后)的?(血糖|血压)，/,(_,b,k,v)=>word(v)+' ('+word(k)+') · ')
     .replace(/。((?:前一个|此前) \d+ 天)同组，/,(_,p)=>'. '+word(p)+' in the same group · ')
     .replace(/(\d+) 天的中位数 /g,'$1-day median ')
     .replace('，缺少足够的同组对照','. Not enough comparable readings')
     .replace('最近一条 ','Latest reading ')
     .replace(/(Glucose \([^)]+\) · Latest reading [\d.]+ (?:mmol\/L|mg\/dL)) · (空腹|餐前|餐后)/,'$1')
     .replace(/ · 脉搏 (\d+) 次\/分/,' · $1 bpm')
     .replace(/ · (空腹|餐前|餐后|其他|未标注)/,(_,v)=>' · '+word(v))
     .replace(/，自评精力(一般|偏低|充沛)/,(_,v)=>' · Energy '+word(v).toLowerCase())
     .replace(/(随记|餐食|用药|短测)记录已确认/,(_,v)=>word(v)+' saved')
     .replace(/^(\d\d-\d\d) (\d\d:\d\d)，/,(_,d,time)=>date('2000-'+d)+' · '+time+' · ');
   return result+'.';
 }

 function dayLabel(d) {
   const qty=d.n?t(d.n+' 条记录',count(d.n,'entry','entries')):t('没有记录','No entries');
   return date(d.day)+' · '+qty+(d.n?' · '+(d.energy?t('精力'+d.energy,word(d.energy)+' energy'):t('未自评','No check-in')):'');
 }
 function timeline(out,selected) {
   const days=out.series,week=out.span==='week';
   const fmt=d=>{
     const dt=new Date(d.day+'T00:00:00Z');
     return '<small>'+t('周'+'日一二三四五六'[dt.getUTCDay()],dt.toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'}))+'</small><b>'+dt.getUTCDate()+'</b>';
   };
   const buttons=days.map((d,i)=>{
     const key=d.n?levels[d.energy]||'none':'empty';
     const sel=i===selected,label=esc(dayLabel(d));
     return '<button type="button" data-point="'+i+'" title="'+label+'" aria-label="'+label+'" aria-pressed="'+sel+'" tabindex="'+(week||sel?'0':'-1')+'">'+
       (week?fmt(d):'')+'<i class="energyMark '+key+'" aria-hidden="true"></i></button>';
   }).join('');
   const legend=[['high','充沛','High'],['usual','一般','Usual'],['low','偏低','Low'],['none','未自评','No check-in'],['empty','无记录','No entry']]
    .map(([k,zh,en])=>'<span><i class="energyMark '+k+'"></i>'+t(zh,en)+'</span>').join('');
   const rated=days.filter(d=>d.energy).length;
   return '<section class="briefPlot"><div id="meterPick"></div><div id="energyPlot"><div class="line"><h3>'+t('每日精力','Daily energy')+'</h3><small>'+t('已自评 '+rated+' 天',dayCount(rated)+' rated')+'</small></div>'+
     '<div class="points '+(week?'seven':'ninety')+'" role="group" aria-label="'+t('按日期查看精力','Check energy by day')+'">'+buttons+'</div>'+
     (week?'':'<div class="line axis"><span>'+date(out.start)+'</span><span>'+t('从左到右，逐行阅读','Read each row left to right')+'</span><span>'+date(out.end)+'</span></div>')+
     '<div class="legend">'+legend+'</div><div class="pointLine"><div class="readNav">'+
     '<button type="button" id="pointPrev" aria-label="'+t('前一天','Previous day')+'">'+icon('left')+'</button>'+
     '<span id="readPoint" aria-live="polite">'+dayLabel(days[selected])+'</span>'+
     '<button type="button" id="pointNext" aria-label="'+t('后一天','Next day')+'">'+icon('right')+'</button></div>'+
     (out.sample?'':'<button type="button" id="pointDay">'+t('打开这天','Open day')+icon('right')+'</button>')+'</div></div><div id="meterPlot" hidden></div></section>';
 }
 function bindChart(out,selected){
   const group=document.querySelector('#brief .points');
   if(!group)return;
   const points=Array.from(group.children);
   const boundaries=()=>{
     $('pointPrev').disabled=selected===0;
     $('pointNext').disabled=selected===points.length-1;
   };
   boundaries();
   $('pointPrev').onclick=()=>choose(selected-1,false);
   $('pointNext').onclick=()=>choose(selected+1,false);
   if($('pointDay'))$('pointDay').onclick=()=>Journal.selectDate(out.series[selected].day);
   function choose(i,focus){
     if(i<0||i>=points.length)return;
     const current=points[selected];
     current.setAttribute('aria-pressed','false');
     if(out.span==='long')current.tabIndex=-1;
     selected=i;
     const b=points[i];b.tabIndex=0;b.setAttribute('aria-pressed','true');
     if(focus)b.focus();
     $('readPoint').textContent=dayLabel(out.series[i]);
     boundaries();
   }
   group.onclick=e=>{const b=e.target.closest('[data-point]');if(b)choose(+b.dataset.point,false)};
   group.onkeydown=e=>{
     const cols=getComputedStyle(group).gridTemplateColumns.split(' ').length;
     const i=+e.target.dataset.point;
     const next=({ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:points.length-1})[e.key];
     if(Number.isInteger(next)){e.preventDefault();choose(Math.max(0,Math.min(next,points.length-1)),true)}
   };
 }
 function evidence(out){
   const rows=out.examples.map((e,i)=>{
     const text='<time datetime="'+esc(e.at)+'">'+(out.days>1?date(e.at.slice(0,10))+' · ':'')+e.at.slice(11,16)+'</time>'+
       '<span><small>'+esc(t(e.kind,word(e.kind)))+(e.energy?' · '+t('精力'+e.energy,word(e.energy)+' energy'):'')+'</small>'+esc(entryTitle(e,out.sample))+'</span>';
     return '<li>'+(out.sample?text:'<button type="button" data-origin="'+i+'" aria-label="'+esc(t('打开这天的日记','Open journal for')+' '+date(e.at.slice(0,10))+' '+e.at.slice(11,16))+'">'+text+icon('right')+'</button>')+'</li>';
   }).join('');
   const heading=out.days===1?t('当天记录','That day'):t('最近记录','Recent entries');
   return '<div class="briefEvidence"><h3>'+heading+'</h3><ol>'+rows+'</ol>'+(out.n>out.examples.length?'<small>'+t('仅显示最新 6 条','Showing the most recent 6 entries')+'</small>':'')+'</div>';
 }
 function paint(out){
   // A late AI response must not reset a date, a focused action or the disclosure.
   const root=$('briefBody'),prevFocus=root.contains(document.activeElement)?document.activeElement:null;
   const prevSelector=prevFocus?.id?'#'+prevFocus.id:prevFocus?.matches('summary')?'.moreFacts summary':
     prevFocus?.matches('[data-point]')?'[data-point="'+prevFocus.dataset.point+'"]':
     prevFocus?.matches('[data-origin]')?'[data-origin="'+prevFocus.dataset.origin+'"]':null;
   const selected=Number(root.querySelector('[data-point][aria-pressed=true]')?.dataset.point??out.series.length-1);
   const expanded=root.querySelector('.moreFacts')?.open;
   const focus=out.focus.map(id=>out.facts.find(f=>f.id===id)).filter(Boolean);
   const other=out.facts.filter(f=>!out.focus.includes(f.id));
   const period=out.days>1;
   const range=(period?date(out.start,true)+' – ':'')+date(out.end,true);
   const origin=out.sample?t('虚构示例，不会写入日记','Fictional sample. Your journal stays unchanged.'):space==='showcase'?t('示例日记 · 虚构记录','Sample journal · Fictional entries'):space==='demo'?t('演练日记','Practice journal'):t('个人日记','Personal journal');
   const qty=t(out.n+' 条记录',count(out.n,'entry','entries'));
   const meta='<div class="briefMeta"><span'+(out.sample?' class="exampleLabel"':'')+'>'+origin+'</span><span>'+range+'</span></div>';
   const more=other.length||period?'<details class="moreFacts" '+(expanded?'open':'')+'><summary>'+t('查看依据与其他记录','Sources and other entries')+'</summary>'+
      other.map(f=>'<p><strong>'+esc(t(f.label,word(f.label)))+'</strong>'+esc(fact(f.text,out.span))+'</p>').join('')+
      (period?evidence(out):'')+
      '<small>'+t('同组每天只取最后一条。血糖按单位和进餐时点分组，血压按时段分组。缺少记录时不推测身体情况。',
         'Readings use the last entry per day in each group. Glucose is grouped by unit and meal timing, blood pressure by time of day. Missing days stay blank.')+'</small></details>':'';
   const primary=focus.map(f=>'<p>'+esc(fact(f.text,out.span))+'</p>').join('');
   const editable=out.fixed&&anchor&&['glucose','meal','med'].includes(anchor.kind);
   const action=out.fixed&&anchor?.due?t('补充回访','Check in'):editable?t('现在补充','Add details'):out.fixed?t('查看记录','View entry'):t('写下感受','Add a note');
   const question=out.question?'<div class="briefQuestion">'+esc(fact(out.question,out.span))+
      (out.sample?'':' <button id="briefReply">'+action+icon('right')+'</button>')+'</div>':'';
   const total=period?'<strong>'+out.coverage+'</strong><span> / '+out.days+' '+t('天有记录','days logged')+'</span>':
      '<strong>'+out.n+'</strong><span>'+t(' 条记录',out.n===1?' entry':' entries')+'</span>';
   const caption=period?qty+t(' · 全部类别',' across all categories'):out.span==='now'?t('当天截至这次记录','Up to this entry that day'):t('今日已确认','Confirmed today');
   const event=out.span==='now'&&!out.sample?anchor:null;
   const related=event?'<div class="relatedActions"><button id="relatedLog">'+icon('search')+t('查找同类记录','Find similar entries')+'</button>'+
     (event.kind==='signal'?'':'<button id="correctLog">'+icon('note')+t('修订本条','Edit entry')+'</button>')+'</div>':'';
   root.innerHTML=meta+(!out.n?'<div class="briefEmpty">'+icon('book')+'<h3>'+t('这段时间还没有记录','No entries for these dates')+'</h3><button id="backToLog">'+t('去记一笔','Log an entry')+icon('right')+'</button></div>':
      '<div class="briefGrid"><div class="story"><h3 class="countType">'+total+'</h3><small>'+caption+'</small>'+
      (out.alert?'<div class="alert">'+esc(window.say?.(out.alert)??out.alert)+'</div>':'')+primary+question+related+'</div>'+
      (period?timeline(out,selected):evidence(out))+'</div>'+more);
   if($('backToLog'))$('backToLog').onclick=()=>{Journal.go('today');$('logOpen')?.click()};
   if($('correctLog'))$('correctLog').onclick=()=>Journal.entry(event.kind,event);
   if($('relatedLog'))$('relatedLog').onclick=()=>{
     Journal.go('history');
     $('q').value=names[event.kind];
     $('search').requestSubmit();
     $('q').focus();$('q').select();
   };
   $('briefState').textContent=!out.n?'':out.mode==='facts'?t(out.engine,word(out.engine)):t('Pip 已在本机整理回顾，请以原始记录为准。','Pip summarized these entries on this device. Check the originals for accuracy.');
   $('briefState').title=t(out.engine,word(out.engine));
   show('briefWrite',!!out.n&&!out.alert&&out.mode==='facts');
   if($('briefReply'))$('briefReply').onclick=()=>{
     if(out.fixed&&anchor?.due){feedback(anchor);return}
     if(editable){Journal.entry(anchor.kind,anchor);return}
     if(out.fixed){Journal.selectDate(out.end,out.examples[0]?.id);return}
     Journal.entry('note');
   };
   for(const b of root.querySelectorAll('[data-origin]'))b.onclick=()=>{
     const e=out.examples[+b.dataset.origin];Journal.selectDate(e.at.slice(0,10),e.id)
   };
   bindChart(out,selected);
   if($('meterPick'))window.Meters.bind(out);
   if(prevSelector)root.querySelector(prevSelector)?.focus({preventScroll:true});
 }

 function sampleLabel(){
   const label=space==='demo'?t('回到演练记录','Back to practice'):t('回到个人记录','Back to my entries');
   $('briefSample').textContent=sample?label:t('体验 90 天样例','See a 90-day sample');
 }
 async function open(range,write=true,event=null,example=false){
   window.Meters.reset();
   const token=++serial;
   scope=range;sample=example;anchor=event;
   const payload={span:scope,sample,...(event?{id:event.id,rev:event.rev}:{})};
   sampleLabel();
   document.querySelectorAll('#periods button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.range===scope)));
   $('briefBody').replaceChildren();
   $('briefState').textContent=t('正在整理已确认的记录…','Reading confirmed entries…');
   $('briefState').title='';show('briefWrite',false);
   let ready=false;
   try{
     const out=await api('brief',payload);if(token!==serial)return;
     paint(out);ready=true;
     if(write&&out.n&&!out.alert){
       $('briefState').textContent=t('正在整理重点，首次打开可能需要约一分钟…','Preparing your summary. The first one can take about a minute…');show('briefWrite',false);
       // Rapid changes between time ranges should show only the final selection
       // and never compete for the local model's single writer slot.
       const before=running;
       if(before)await before.catch(()=>{});
       if(token!==serial||$('brief').hidden)return;
       const task=running=api('brief',{...payload,generate:true});
       let result;
       try{result=await task}finally{if(running===task)running=null}
       if(token===serial)paint(result);
     }
   }catch(e){
     if(token!==serial)return;
     if(/记录已更新|记录或日期/.test(e.message)){if(event||write)return open(range,false,null,example);ready=false}
     if(!ready)$('briefBody').replaceChildren();
     $('briefState').textContent=ready?t('暂时无法整理重点，已保留统计。','Summary unavailable. Your counts are still shown.'):t('暂时无法回顾。'+e.message,'Couldn’t load your entries. Please try again.');
     show('briefWrite',true);
   }
 }
 function bind(){
   $('briefTitle').textContent=t('近况回顾','Insights');
   $('periods').setAttribute('aria-label',t('回顾范围','Review period'));
   const note=document.querySelector('#brief > small');
   if(note)note.textContent=t('每天取最后一次精力自评。读数按时段或用餐关系和单位分组，缺记录的日期不参与比较。','Daily energy uses your last check-in. Readings are grouped by timing and unit. Days without data are excluded from comparisons.');
   for(const b of $('periods').querySelectorAll('[data-range]'))b.textContent=t(...labels[b.dataset.range]);
   $('briefWrite').textContent=t('重新整理','Try again');
   $('periods').onclick=e=>{const r=e.target.closest('[data-range]')?.dataset.range;if(r)open(r,true,r==='now'?anchor:null,sample)};
   $('briefWrite').onclick=()=>open(scope,true,anchor,sample);
   $('briefSample').onclick=()=>open(sample?'day':'long',true,null,!sample);
   sampleLabel();
 }
 document.addEventListener('DOMContentLoaded',bind);
 return {
   reset:()=>{serial++;scope='day';anchor=null;sample=false;$('briefBody').replaceChildren();$('briefState').textContent='';$('briefState').title='';show('briefWrite',false);sampleLabel()},
   refresh:active=>{if(active&&!sample&&state)open(scope,false,null,false)},
   visit:()=>{if(state)open(scope,true,scope==='now'?anchor:null,sample)},
   confirmed:e=>{Journal.go('brief',true,false);open('now',true,e)}
 };
})();
