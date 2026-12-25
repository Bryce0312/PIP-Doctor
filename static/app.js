'use strict';
const $=id=>document.getElementById(id), show=(key,yes=true)=>$(key).hidden=!yes;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 home:'M3 10l9-7 9 7v10H15v-7H9v7H3z',book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',
 chart:'M4 4v16h17M8 15l4-5 3 2 5-7',bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',
 down:'M6 9l6 6 6-6',right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',plus:'M5 12h14M12 5v14',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M7 3v4m10-4v4',
 bp:'M2 12h5l3-9 4 18 3-9h5',glucose:'M12 2C10 6 5 11 5 15a7 7 0 0014 0c0-4-5-9-7-13z M8 15q0 3 3 3',
 meal:'M5 3v6m3-6v6m3-6v6q0 3-3 3t-3-3m3 3v9M19 3c-4 2-4 7-4 10h4m0-10v18',
 med:'M5 19q-4-4 0-8l6-6q4-4 8 0t0 8l-6 6q-4 4-8 0zM8 8l8 8',note:'M14 4H5v16h14v-8M10 14l1-4 8-8 3 3-8 8-4 1z',
 signal:'M4 10v4M8 5v14M12 2v20M16 6v12M20 9v6',camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 11-8 0 4 4 0 018 0z',
 cross:'M12 3a9 9 0 100 18 9 9 0 100-18zM8 12h8m-4-4v8',check:'M4 12l5 5L20 6',
 play:'M5 4a1 1 0 011.5-.8l13 8a1 1 0 010 1.6l-13 8A1 1 0 015 20z',
 glasses:'M2 10q5-1 9 0 0 8-4 8t-5-8M13 10q5-1 9 0-1 8-5 8t-4-8M11 11h2M2 10l2-5M22 10l-2-5',
 search:'M18 10a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0zM16 16l5 5',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i));
const names={bp:'血压',glucose:'血糖',meal:'饮食',med:'用药',note:'随记',signal:'短测'},
 srcNames={manual:'手动记录',rapidocr:'RapidOCR',seven:'七段码',qwen:'本地视觉模型',clip:'视频选帧',sample:'演练素材',browser:'本机短测','rokid-sim':'眼镜模拟'},
 ratings={helpful:'有帮助',later:'下次晚点',skip:'已跳过'},statusList=['仅看到包装','已服用','未服用','不确定'],times=['未标注','空腹','餐前','餐后','其他'];
if(window.english)for(const labels of [names,srcNames,ratings]){
 for(const key of Object.keys(labels))labels[key]=window.say(labels[key]);
}
Object.assign(srcNames,{'glass-photo':tr('眼镜拍摄','Glasses photo'),'glass-voice':tr('眼镜语音','Glasses voice'),phone:tr('手机记录','Phone')});
const isShowcaseURL=()=>new URLSearchParams(location.search).get('showcase')==='1';
let space=isShowcaseURL()?'showcase':'personal',kind='bp',state,edit=null,source='manual',busy=false,tick=0,noticeTimer,previewID=0,epoch=0,offset=0,searching=false;
let img=null,angle=0,cropMode=false,cropStart=null,stopAudio=()=>{},testTimer=null;
// Python 3.10's ISO parser accepts an explicit UTC offset.
const instant=()=>new Date().toISOString().replace(/Z$/,'+00:00');
const local=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
const stamp=s=>s.slice(5,16).replace('T',' ');
const shown=()=>space==='showcase'?tr('示例日记','Sample journal'):space==='demo'?tr('演练','Practice'):tr('个人','Personal');
function notice(t){clearTimeout(noticeTimer);$('toast').textContent=t;show('toast');noticeTimer=setTimeout(()=>show('toast',false),5000)}
function failure(e){let s=window.say(e.message||String(e));if($('modal').open&&$('modalError'))$('modalError').textContent=s;else if($('editor').open)$('editorError').textContent=s;else notice(s)}
async function api(route,body,signal){
 const opt={headers:{'X-Glass':space},cache:'no-store',signal};
 if(body!==undefined){opt.method='POST';if(body instanceof Blob)opt.body=body;else{opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}}
 const r=await fetch('/api/'+route,opt);let result=await r.json();if(!r.ok)throw Error(window.say(result.error||tr('请求未成功，请核对后重试。','Please check your entry and retry.')));return result;
}
function modal(title,html,safety=true){$('inside').onclick=null;show('modalSafety',safety);$('modalTitle').textContent=title;$('inside').innerHTML=html+'<p role="alert" id="modalError"></p>';$('modal').showModal()}
$('close').onclick=()=>$('modal').close();
$('modal').onclose=()=>{clearTimeout(testTimer);stopAudio();$('inside').replaceChildren()};
const et=window.tr;
Object.assign(window.lex??={},{
 '七段码':'Segment display','手动补录':'Manual entry',
 '请上传不超过 2400 万像素的单张照片。':'Choose one photo up to 24 megapixels.',
 '图片无法读取，请使用清晰的 JPG、PNG 或 WebP。':'Choose a clear JPG, PNG or WebP photo.',
 '疑似历史记录、平均值或错误码。请核对仪器模式与实测时间，手动录入。':'This may be a past reading, an average or an error code. Check the meter mode and time, then enter the reading yourself.',
 '仪表或单位可能不匹配，请核对类别和单位。':'Check that the meter and unit match this type of reading.',
 '发现多组标签，无法定位唯一读数。请只拍一台仪表或手动输入。':'Several sets of labels found. Photograph one meter or enter the reading yourself.',
 '检测到多组数字或单位，无法确定测量值。请只拍一个读数。':'Multiple values or units found. Photograph just one reading.',
 '未能唯一匹配 SYS 与 DIA，请保留字段标签重拍，或逐行框选数字。':'Could not match SYS and DIA. Include both labels or select one row of digits at a time.',
 '已按标签匹配。请确认是本次测量而非历史页，单位为 mmHg，脉搏和时间正确。':'Check that the reading is current and in mmHg. Verify the pulse and time.',
 '照片可能是血压计，请核对类别。':'This looks like a blood pressure monitor. Check the entry type.',
 '可能显示 HI / LO。请立即查看原仪表与说明，依据既有方案及时求助。严重不适立即联系急救。':'Possible HI or LO. Check the meter and its instructions now. Follow your care plan and get help promptly. If severely unwell, call emergency services immediately.',
 '数字或单位不明确。请仔细核实小数点和单位，保留原值，不自动换算。':'Reading or unit unclear. Check the decimal and original unit. No conversion is applied.',
 '未看清小数点，请从原仪表手动录入。':'Decimal unclear. Type the reading as shown on your meter.',
 '请核对血糖仪上的单位、小数点和测量时间。':'Verify the meter unit, decimal and measurement time.',
 '请逐位核对数字和小数点。':'Check each digit and the decimal.',
 '未读到单行七段码。请框紧数字或手动填写。':'No digit row found. Select a tighter area or type the reading.',
 '本地视觉模型暂不可用。请填写食物和实际吃下的量。':'The local model is unavailable. Enter the foods and how much you ate.',
 '已列出可见食物候选。请删掉没吃的，再补充实际份量。':'Check the suggested foods. Remove anything you did not eat and add your portions.',
 '未识别出明确食物，请手动填写。':'No clear food match. Enter your meal below.',
 '本地 OCR 暂不可用，请手动填写。':'Image reading is unavailable. Enter the details yourself.',
 '以下为包装文字。请核对药名，亲自选择是否服过。':'Check the medication name against the label and select the dose status yourself.',
 'OCR 不完整。以下为模型候选，可能误读单位、时间或历史模式，须逐项对照原图。':'Partial scan. Compare every suggestion to the photo, especially the unit, time and meter mode.',
 '可能超出量程，请立即查看原仪表和个人医嘱，严重不适立即联系急救。':'Possibly outside the meter range. Check the meter and your care plan now. If severely unwell, call emergency services immediately.',
 '谷物和薯类':'Grains and starches','肉蛋奶和豆类':'Meat, eggs, dairy and beans','蔬果':'Produce','饮品':'Drinks'
});
function captureContext(text){
 if(!window.english)return text;
 const counts=text.match(/^今天已确认 (\d+) 条.+，此前 7 天有 (\d+) 条，再往前 83 天有 (\d+) 天留过同类记录。$/);
 if(counts)return 'For this category, you logged '+counts[1]+' today, '+counts[2]+' over the previous 7 days and entries on '+counts[3]+' of the preceding 83 days.';
 if(text.startsWith('过去 90 天没有可参考的'))return 'No entries in this category over the past 90 days.';
 return window.say(text)
}
const optionLabels={
 '仅看到包装':'Package only','已服用':'Taken','未服用':'Not taken','不确定':'Not sure',
 '未标注':'Not specified','空腹':'Fasting','餐前':'Before a meal','餐后':'After a meal','其他':'Other'
};
const optionName=v=>et(v,optionLabels[v]||v);
const opts=(values,empty='')=>(empty?'<option value="">'+esc(empty)+'</option>':'')+values.map(v=>'<option value="'+esc(v)+'">'+esc(optionName(v))+'</option>').join('');
const field=(key,label,placeholder='',mode='text',required=true)=>'<label>'+label+'<input name="'+key+'" placeholder="'+esc(placeholder)+'" '+(mode==='numeric'?'inputmode="numeric" class="number" ':'')+(required?' required':'')+' maxlength="'+(key==='name'?80:100)+'"></label>';
const choice=(key,label,choices,empty='')=>'<label>'+label+'<select required name="'+key+'">'+opts(choices,empty)+'</select></label>';
// Values remain the API's canonical strings even when labels are translated.
const fieldNames={sys:et('收缩压','Systolic'),dia:et('舒张压','Diastolic'),pulse:et('脉搏','Pulse'),value:et('血糖读数','Glucose'),unit:et('单位','Unit'),foods:et('食物','Foods')};
const pressureField=key=>'<label><span>'+fieldNames[key]+'</span><input type="text" class="number" name="'+key+'" inputmode="numeric" placeholder="'+key.toUpperCase()+'" required><small>mmHg</small></label>';
const forms={
 bp:'<div class="pressurePair">'+pressureField('sys')+pressureField('dia')+'</div><input name="unit" type="hidden" value="mmHg">'+field('pulse',et('脉搏 · 可选','Pulse (optional)'),et('次 / 分','Beats per minute'),'numeric',false),
 glucose:'<div class="glucoseValue"><label>'+et('血糖读数','Reading')+'<input type="text" name="value" placeholder="0.0" maxlength="16" required></label>'+choice('unit',et('仪表原单位','Meter unit'),['mmol/L','mg/dL'],et('请选择','Select'))+'</div>'+choice('relation',et('与用餐的关系','Meal timing'),times),
 meal:'<label>'+et('这顿吃了什么？','What did you eat?')+'<textarea required name="foods" rows="2" maxlength="180" placeholder="'+et('例如 米饭、鸡肉、西兰花','Rice, chicken, broccoli')+'"></textarea></label><div id="mealItems"></div>'+field('portion',et('实际吃下的量 · 可稍后补','How much? (optional)'),et('例如 米饭半碗，鸡肉两块','Half a bowl of rice, two pieces of chicken'),'text',false),
 med:field('name',et('药品名称','Medication name'),et('对照药盒或处方填写','As written on the label'))+'<fieldset class="dose"><legend>'+et('这一次的用药情况','What happened this time?')+'</legend>'+statusList.map(v=>'<label><input required name="status" type="radio" value="'+esc(v)+'"><span>'+esc(optionName(v))+'</span></label>').join('')+'</fieldset>',
 note:'<label class="notePage"><textarea required aria-label="'+et('想记住的事','Your note')+'" name="text" maxlength="400" placeholder="'+et('今天有什么想留下来的？','What do you want to remember?')+'"></textarea><small id="noteLength">0 / 400</small></label>'
};
const headlines={
 meal:et('记下一餐','Log a meal'),bp:et('记录血压','Blood pressure'),glucose:et('记录血糖','Blood glucose'),
 med:et('记录用药','Medication'),note:et('写一则随记','Write a note')
};
const pickLabel={
 meal:et('上传餐食照片或短片','Add a meal photo or clip'),
 bp:et('上传血压计照片或短片','Add a monitor photo or clip'),
 glucose:et('上传血糖仪照片或短片','Add a meter photo or clip'),
 med:et('上传药盒照片或短片','Scan a label')
};
const hints={
 bp:et('保留 SYS、DIA 和单位。支持单行七段数字框选。','Include SYS, DIA and the unit. You can select one row of digits.'),
 glucose:et('核对小数点和单位。若显示 HI / LO，请立即查看原表和处理方案。','Check the decimal and unit. For HI or LO, check your meter and care plan now.'),
 meal:et('只保留你吃过的食物，份量可以稍后补。','Keep only what you ate. You can add portions later.'),
 med:et('照片只提取包装文字。用药情况由你确认。','Scanning reads the label only. Choose your status separately.')
};
const editNotice=et('修订会清除原回访和反馈，重新计算提醒偏好。','Editing clears the previous follow-up and feedback, then recalculates reminders.');
const cropLabel=et('框数字','Select digits');
// Illustrations belong only to the empty capture target, away from real numbers.
const captureArt={
 meal:'<ellipse cx="69" cy="70" rx="43" ry="6" fill="#ddb687"/><ellipse cx="67" cy="45" rx="49" ry="29" fill="#254f44"/><ellipse cx="66" cy="42" rx="49" ry="29" fill="#fffdf6"/><ellipse cx="66" cy="42" rx="38" ry="21" fill="#efdbb7"/><path fill="#46835a" d="M52 52Q19 46 34 33Q30 21 47 28Q54 17 62 28Q73 35 52 52Z"/><path d="M38 30L53 47M46 39L53 33" stroke="#d9ed8d" stroke-width="2" fill="none"/><circle cx="86" cy="40" r="11" fill="#ee684b"/><path d="M77 32L86 33L90 25L90 34L97 35L88 38Z" fill="#285441"/><path d="M50 41C52 27 69 25 76 38C81 44 94 52 80 59C63 70 40 56 50 41" fill="#fffdf5"/><ellipse cx="64" cy="46" rx="10" ry="8" fill="#ffb93c"/>',
 glucose:'<g transform="rotate(-12 68 44)"><rect x="57" y="2" width="15" height="25" rx="3" fill="#fff"/><rect x="60" y="4" width="9" height="7" fill="#ec9c67"/><rect x="39" y="19" width="55" height="60" rx="17" fill="#163e35"/><rect x="36" y="16" width="55" height="60" rx="17" fill="#3b735e"/><rect x="44" y="24" width="39" height="29" rx="7" fill="#deefb9"/><path d="M63 28Q49 47 63 48Q77 47 63 28" fill="#e47558"/><circle cx="63" cy="64" r="5" fill="#fff"/></g>',
 bp:'<path d="M45 60C22 72 17 40 31 28" stroke="#2d5947" stroke-width="4" fill="none"/><g transform="rotate(-14 82 35)"><rect x="72" y="14" width="44" height="49" rx="11" fill="#295345"/><rect x="80" y="15" width="24" height="48" fill="#578d79"/><path d="M101 20V58" stroke="#dcf1a2" stroke-width="2" stroke-dasharray="3 4"/></g><rect x="25" y="25" width="59" height="49" rx="11" fill="#8caf9c"/><rect x="25" y="21" width="59" height="49" rx="11" fill="#fff"/><rect x="33" y="28" width="43" height="23" rx="5" fill="#dff16e"/><path d="M37 40H48L51 34L55 46L59 39H71" fill="none" stroke="#214337" stroke-width="2"/><circle cx="55" cy="60" r="5" fill="#315f4e"/>',
 med:'<ellipse cx="70" cy="72" rx="42" ry="5" fill="#c4c9df"/><g transform="rotate(-15 58 43)"><rect x="37" y="17" width="43" height="53" rx="10" fill="#32614f"/><rect x="39" y="9" width="39" height="13" rx="4" fill="#fff"/><path d="M37 32H80V57H37Z" fill="#dff16e"/><path d="M59 36V53M51 44H67" stroke="#285240" stroke-width="5"/></g><g transform="rotate(32 93 57)"><rect x="85" y="39" width="16" height="34" rx="8" fill="#fff"/><path d="M85 56V47a8 8 0 0116 0v9Z" fill="#ef8257"/></g>'
};
const formValue=()=>Object.fromEntries(new FormData($('entry')));
function writeFields(d){
 for(const [key,value] of Object.entries(d)){
  const el=$('entry').elements.namedItem(key);
  if(el)el.value=value??''
 }
}
const userFields=new Set();
function syncExtras(){
 const form=$('entry');
 if(kind==='note')$('noteLength').textContent=form.elements.namedItem('text').value.length+' / 400';
 if(kind!=='meal')return;
 const foods=form.elements.namedItem('foods');
 const parts=foods.value.split(/[、,，;；\n]/).map(s=>s.trim()).filter(Boolean);
 const items=$('mealItems');
 items.replaceChildren();
 if(parts.length<2||parts.length>12)return;
 for(const [i,name] of parts.entries()){
  const remove=document.createElement('button');
  remove.type='button';remove.setAttribute('aria-label',et('移除 ','Remove ')+name);
  remove.textContent=name+' ×';
  remove.onclick=()=>{
   foods.value=parts.filter((_,index)=>index!==i).join(et('、',', '));
   foods.dispatchEvent(new Event('input',{bubbles:true}));
   foods.focus()
  };
  items.append(remove)
 }
}
// Only whitelisted, observed fields are eligible for automatic fill. A package
// never determines whether a dose was taken. A plate never implies a portion.
const observable={meal:['foods'],bp:['sys','dia','pulse'],glucose:['value','unit'],med:[],note:[]};
function clearMachineValues(line=''){
 const form=$('entry');
 for(const key of line?[line]:observable[kind]){
  if(!userFields.has(key))form.elements.namedItem(key).value=''
 }
 syncExtras()
}
function applyReadings(data,line){
 const conflicts=[];
 const form=$('entry');
 // If one part of a paired reading was edited, never silently pair it with
 // a different frame's number or unit. Each new candidate needs its own tap.
 const paired=(kind==='glucose'||kind==='bp')&&observable[kind].some(key=>userFields.has(key));
 for(const key of line?[line]:observable[kind]){
  if(!Object.hasOwn(data,key)||data[key]==null||data[key]==='')continue;
  const el=form.elements.namedItem(key);
  if(userFields.has(key)||paired){
   if(el.value!==String(data[key]))conflicts.push([key, String(data[key])])
  }else el.value=data[key]
 }
 if(!conflicts.length)return;
 const box=document.createElement('div');
 box.className='ocrConflict';
 const lead=document.createElement('strong');
 lead.textContent=et('已保留手动修改。要改用新识别的内容吗？','Your edits are intact. Use any of these new readings?');
 box.append(lead);
 for(const [key,value] of conflicts){
  const use=document.createElement('button');
  use.type='button';
  use.innerHTML='<span>'+fieldNames[key]+'</span> <b>'+esc(value)+'</b><span>'+et('采用','Use')+'</span>';
  use.onclick=()=>{
   form.elements.namedItem(key).value=value;
   userFields.delete(key);$('mine').checked=false;use.remove();
   if(!box.querySelector('button'))box.remove();
   updatePreview()
  };
  box.append(use)
 }
 $('evidence').append(box)
}
function setSource(s){source=s;$('source').textContent=srcNames[s]+(edit?et(' · 修订',' · Editing'):'')}
function resetPhoto(){
 GlassClips.reset();img?.close();
 epoch++;img=null;angle=0;cropMode=false;cropStart=null;$('file').value='';$('photo').width=1;$('photo').className='';
 $('drop').classList.remove('has');show('imageArea',false);show('pick');show('controls',false);show('crop',false);
 $('frame').textContent=cropLabel;$('evidence').textContent='';$('hint').textContent=hints[kind]||'';setBusy(false)
}
$('otherKind').onclick=()=>{
 const open=$('kinds').hidden;
 $('otherKind').setAttribute('aria-expanded',String(open));
 show('kinds',open);
 if(open)$('kinds').querySelector('.active').focus({preventScroll:true});
};
function fieldChoices(name,labels,anchor){
 const input=$('entry').elements.namedItem(name),row=document.createElement('div');
 row.className='fieldChoices';
 for(const label of labels){
  const button=document.createElement('button');button.type='button';button.textContent=label;
  button.onclick=()=>{
   input.value=label;input.dispatchEvent(new Event('input',{bubbles:true}));
   if(name==='name')for(const r of $('fields').querySelectorAll('[name=status]'))r.checked=false;
   $('mine').checked=false;updatePreview()
  };
  row.append(button)
 }
 anchor.after(row);
}
function arrangeForm(k,record){
 show('kinds',false);show('otherKind',!record);
 $('otherKind').setAttribute('aria-expanded','false');
 if(k==='meal')fieldChoices('portion',et(['少量','一半','大部分','全部'],['A little','Half','Most','All']),$('fields').lastElementChild);
 if(record)return;
 if(k==='med'&&state?.scope===space){
  const previous=[...new Set(state.events.filter(e=>e.kind==='med').map(e=>e.data.name).filter(Boolean))].slice(0,3);
  if(previous.length)fieldChoices('name',previous,$('fields').firstElementChild);
 }
 if($('editor').dataset.mode!=='manual'||!['glucose','bp','med'].includes(k))return;
 show('visual',false);
 const capture=document.createElement('button');capture.className='smallScan';capture.type='button';
 capture.innerHTML=icon('camera')+et(k==='med'?'识别药盒文字':'从仪表照片或短片读取',k==='med'?'Read a label':'Read a meter photo or video');
 capture.onclick=()=>{
  show('visual');capture.remove();$('editor').scrollTop=0;
  $('pick').focus({preventScroll:true});$('file').click()
 };
 if(k==='med')$('fields').querySelector('.dose').before(capture);else $('fields').firstElementChild.after(capture);
}
function setKind(k,record=null){
 $('editor').dataset.kind=k;$('editor').dataset.edit=String(Boolean(record));
 userFields.clear();
 $('mineTitle').textContent=space!=='personal'?et('我已核对内容，只保存到'+shown()+'。','I checked the details. Save only to '+shown()+'.'):et('已核对为本人的记录，数值与时间无误','I checked my entry and its time.');
 $('editorError').textContent='';show('draftInfo',false);show('kinds',!record);kind=k;edit=record;resetPhoto();previewID++;$('fields').innerHTML=forms[k];$('preview').textContent='';$('preview').className='';
 $('energy').value='';
 const category=window.english?{meal:'Meal',glucose:'Glucose',bp:'Pressure',med:'Meds',note:'Note'}:names;
 $('kinds').innerHTML=['meal','glucose','bp','med','note'].map(x=>'<button data-kind="'+x+'" aria-pressed="'+(x===k)+'" class="'+(x===k?'active':'')+'">'+icon(x)+category[x]+'</button>').join('');
 $('at').value=record?record.at.slice(0,16):local();$('mine').checked=false;$('remind').checked=record?!!record.due:true;
 show('visual',k!=='note'&&!record);$('entry').querySelector('.split').classList.toggle('wide',k==='note'||!!record);
 $('pick').querySelector('strong').textContent=pickLabel[k]||'';
 $('pick').querySelector('[data-i="camera"]').innerHTML='<svg viewBox="0 0 132 84" aria-hidden="true">'+(captureArt[k]||'')+'</svg>';
 $('field').innerHTML=(k==='bp'?['sys','dia','pulse']:['value']).map(key=>'<option value="'+key+'">'+fieldNames[key]+'</option>').join('');
 $('headline').textContent=edit?et('修订'+names[kind],'Edit '+names[kind].toLowerCase()):headlines[kind];$('save').innerHTML=(edit?et('保存修订','Save changes'):et('确认记录','Save entry'))+icon('check');show('cancelEdit',false);
 setSource(record?record.source:'manual');if(record){writeFields(record.data);$('preview').textContent=editNotice}
 arrangeForm(k,record);drawTask();updatePreview()
}
$('kinds').onclick=e=>{
 const b=e.target.closest('[data-kind]');if(!b||b.dataset.kind===kind||edit)return;
 if(!canDiscardEntry())return;
 const occurred=$('at').value,energy=$('energy').value,remind=$('remind').checked;
 setKind(b.dataset.kind);
 $('at').value=occurred;$('energy').value=energy;$('remind').checked=remind;
 $('editor').scrollTop=0;
 $('otherKind').focus({preventScroll:true});
};
function canDiscardEntry(){
 if(!img&&!busy&&!userFields.size)return true;
 return window.confirm(et('要放弃这条尚未保存的记录吗？','Discard this unsaved entry?'))
}
$('editorClose').addEventListener('click',e=>{if(!canDiscardEntry())e.stopImmediatePropagation()},true);
$('editor').addEventListener('cancel',e=>{if(!canDiscardEntry())e.preventDefault()});
$('cancelEdit').onclick=()=>setKind(kind);
function setBusy(val){busy=val;$('pick').setAttribute('aria-busy',String(val));$('save').disabled=val;['reread','rotate','frame','mine'].forEach(x=>$(x).disabled=val);
 $('clipStrip').inert=val;$('fields').inert=val;$('fields').style.opacity=val?'.62':'1'}
function paint(){
 const canvas=$('photo'),wide=angle%180===0;const f=Math.min(1,1800/Math.max(img.width,img.height));
 canvas.width=Math.round((wide?img.width:img.height)*f);canvas.height=Math.round((wide?img.height:img.width)*f);
 const ctx=canvas.getContext('2d');ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle*Math.PI/180);ctx.drawImage(img,-img.width*f/2,-img.height*f/2,img.width*f,img.height*f);ctx.resetTransform();
}
const toBlob=canvas=>new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.96));
async function startPhoto(file,sample=false){
 if(!file||edit||kind==='note')return;
 const clip=GlassClips.accepts(file);
 if(!clip&&file.size>10*1024*1024)throw Error(et('请选择 10 MB 以内的照片。','Choose a photo up to 10 MB.'));
 resetPhoto();previewID++;clearMachineValues();$('editorError').textContent='';
 $('mine').checked=false;$('preview').textContent='';setSource('manual');
 const ticket=epoch;
 const loadFrame=async blob=>{
   const id=epoch;setBusy(true);
   try{
     const pic=await createImageBitmap(blob);if(id!==epoch){pic.close();return}
     if(pic.width*pic.height>24000000){pic.close();throw Error(et('图片超过 2400 万像素，请先裁切。','Crop the photo to 24 megapixels or less.'))}
     img?.close();img=pic;angle=0;cropStart=null;frame(false);paint();
     show('pick',false);show('imageArea');show('controls');show('crop',kind==='bp'||kind==='glucose');$('drop').classList.add('has');
     setSource(sample?'sample':clip?'clip':'manual');await analyze(blob)
   }finally{if(id===epoch)setBusy(false)}
 };
 if(!clip)return loadFrame(file);
 setBusy(true);
 try{
   await GlassClips.load(file,{mount:$('clipStrip'),onFrame:loadFrame,onStatus:t=>$('evidence').textContent=t})
 }catch(e){if(ticket===epoch)$('evidence').textContent=e.message;throw e}
 finally{if(ticket===epoch)setBusy(false)}
}
async function analyze(blob,line=''){
 const id=++epoch;previewID++;setBusy(true);$('mine').checked=false;$('preview').textContent='';$('preview').className='';$('editorError').textContent='';
 clearMachineValues(line);
 $('evidence').textContent=et('正在本机识别… 首次载入模型可能需要约一分钟。','Reading on this device… The first scan may take a minute.');
 try{
 const res=await api('photo?kind='+kind+'&field='+line,blob);if(id!==epoch)return;
 $('mine').checked=false;if(!['sample','clip'].includes(source))setSource(res.engine.includes('Qwen')?'qwen':res.engine==='RapidOCR'?'rapidocr':res.engine==='七段码'?'seven':'manual');
 $('evidence').innerHTML='<b>'+esc(window.say(res.engine))+'</b> · '+esc(window.say(res.note))+(res.rows.length?'<details'+(kind==='med'?' open':'')+'><summary>'+et('查看 OCR 文字','Text from image')+'</summary>'+res.rows.map(esc).join(' / ')+'</details>':'');
 if(res.context)$('evidence').innerHTML+='<div class="context">'+esc(captureContext(res.context))+et(' 核对保存后生成本次回顾。',' Review and save to see your summary.')+'</div>';
 applyReadings(kind==='meal'&&res.data.foods?{...res.data,foods:window.foodCandidate(res.data.foods)}:res.data,line);
 }catch(err){
  if(id!==epoch)return;
  $('evidence').textContent=et('识别失败，请重试或手动填写。','Scan failed. Try again or enter the details manually.');
  throw err
 }finally{if(id===epoch){setBusy(false);updatePreview()}}
}
$('pick').onclick=$('replace').onclick=()=>$('file').click();$('file').onchange=e=>startPhoto(e.target.files[0]).catch(failure);
$('snapPhoto').onclick=()=>$('devicePhoto').click();
$('devicePhoto').onchange=e=>{
 const file=e.target.files[0];e.target.value='';
 if(file)startPhoto(file).catch(failure)
};
$('clear').onclick=()=>{resetPhoto();clearMachineValues();setSource('manual');$('mine').checked=false;$('editorError').textContent='';updatePreview()};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');startPhoto(e.dataTransfer.files[0]).catch(failure)};
$('rotate').onclick=()=>{angle+=90;paint();$('mine').checked=false;$('evidence').textContent=et('方向已调整，点“重读”重新识别。','Image rotated. Scan again to update the reading.')};
$('reread').onclick=async()=>{const seq=epoch;frame(false);const blob=await toBlob($('photo'));if(seq===epoch)analyze(blob).catch(failure)};
function frame(on){cropMode=on;$('photo').classList.toggle('draw',on);$('frame').textContent=on?et('取消框选','Cancel selection'):cropLabel;$('hint').textContent=on?et('在照片上拖出一个框，仅包含一行浅底深色七段数字，不含标签和单位。','Drag around a single row of dark digits on a light screen. Leave out labels and units.'):hints[kind];if(img)paint()}
$('frame').onclick=()=>frame(!cropMode);
function pt(e){const el=$('photo'),r=el.getBoundingClientRect();return [Math.min(el.width,Math.max(0,(e.clientX-r.left)*el.width/r.width)),Math.min(el.height,Math.max(0,(e.clientY-r.top)*el.height/r.height))]}
$('photo').onpointerdown=e=>{if(!cropMode)return;e.target.setPointerCapture(e.pointerId);cropStart=pt(e)};
$('photo').onpointermove=e=>{if(!cropStart)return;const [x,y]=pt(e),[a,b]=cropStart;paint();const c=$('photo').getContext('2d');c.strokeStyle='#00bd80';c.lineWidth=$('photo').width/120;c.strokeRect(a,b,x-a,y-b)};
$('photo').onpointerup=async e=>{
 if(!cropStart)return;let [x,y]=pt(e),[a,b]=cropStart;cropStart=null;frame(false);
 const c=document.createElement('canvas');c.width=Math.abs(x-a);c.height=Math.abs(y-b);
 if(Math.min(c.width,c.height)<20)return $('editorError').textContent=et('选框过小。','Select a larger area.');
 c.getContext('2d').drawImage($('photo'),-Math.min(x,a),-Math.min(y,b));
 const key=$('field').value,seq=epoch,blob=await toBlob(c);if(seq===epoch)analyze(blob,key).catch(failure)
};
$('photo').onpointercancel=()=>{cropStart=null;frame(false)};
function updatePreview(){
 syncExtras();
 if(kind==='glucose'){const flag=/^(hi|lo)$/i.test($('entry').elements.namedItem('value').value.trim());$('entry').elements.unit.disabled=flag}
 const p=formValue(),id=++previewID;
 if(!edit){$('preview').textContent='';$('preview').className=''}
 if(!Object.keys(p).length||$('entry').querySelector('#fields :invalid')){
 if(!busy)drawTask();return}
 api('preview',{kind,data:p}).then(v=>{
 if(id!==previewID||busy)return;
 const msg=v.alert?window.say(v.alert):(v.groups.length?et('食物类别线索 · '+v.groups.join('、')+'。仅按名称匹配，不代表已摄入。','Possible food groups from names only · '+v.groups.map(g=>window.say(g)).join(', ')):'');
 $('preview').className=v.alert?'alert':'';$('preview').textContent=msg||(edit?editNotice:'');
 }).catch(()=>{if(id===previewID&&!busy)drawTask()})
}
$('entry').oninput=e=>{
 if(e.target.type==='checkbox')return;
 if(e.target.name||e.target.id==='at')userFields.add(e.target.name||'at');
 $('mine').checked=false;$('editorError').textContent='';updatePreview()
};
const logText=window.tr;
const logTitle=e=>Companion.text(e,e.kind==='note'&&e.title!=='精力自评'?e.title:window.say(e.title));
const logEnergy=v=>logText('精力'+v,({'充沛':'High','一般':'Usual','偏低':'Low'}[v]||v)+' energy');
const foodNames={'谷物和薯类':'Grains and starchy foods','肉蛋奶和豆类':'Meat, eggs, dairy and legumes','蔬果':'Fruit and vegetables','饮品':'Drinks'};
const feedbackButtons='<button value="helpful" class="primary">'+logText('有帮助','Helpful')+'</button><button value="later" class="outline">'+logText('下次晚点','Later next time')+'</button><button value="skip">'+logText('跳过','Skip')+'</button>';
function drawTask(){
 if(!state)return;
 const p=state.plans[kind],n=state.next,demo=space==='demo';
 $('interval').textContent=demo?logText(' · 8 秒',' · 8 sec'):' · '+p.minutes+logText(' 分钟',' min');
 $('pending').textContent=state.pending?logText(state.pending+' 条待回访',state.pending+(state.pending===1?' pending follow-up':' pending follow-ups')):logText('暂无待办','No pending follow-ups');
 if(!n){$('task').replaceChildren();delete $('task').dataset.due;return}
 const due=Date.parse(n.due)<=Date.now();
 const label=due?logText('现在可回访','Ready now'):logText(stamp(n.due)+' 回访','Follow up '+stamp(n.due));
 $('task').dataset.due=String(due);
 $('task').innerHTML='<b>Pip · '+names[n.kind]+' · '+label+'</b><div>'+esc(window.say(n.prompt))+'</div><button id="respond">'+(due?logText('回答回访','Respond'):logText('提前回答','Respond now'))+' ›</button>';
 $('respond').onclick=()=>feedback(n)
}
function feedback(e){
 let extra='';
 const keep=logText('保持原记录','Keep current entry');
 if(e.kind==='meal')extra=field('portion',logText('实际摄入','Portion eaten'),logText('也可以直接写，例如半碗饭','Or type your own, e.g. half a bowl'),'text',false)+
   '<div class="pickPortion">'+[logText('少量','A little'),logText('一半','Half'),logText('大部分','Most'),logText('全部','All')].map(v=>'<button type="button" aria-pressed="false" data-portion="'+v+'">'+v+'</button>').join('')+'</div>';
 if(e.kind==='med')extra='<label>'+logText('更新实际状态','Update medication status')+'<select name="status">'+opts(statusList,keep)+'</select></label>';
 if(e.kind==='glucose')extra='<label>'+logText('用餐关系','Meal timing')+'<select name="relation">'+opts(times,keep)+'</select></label>';
 const photo=Companion.photo(e);
 modal('Pip · '+logText('回访','Check-in'),'<div class="replyContext">'+(photo?'<img src="'+photo+'" alt="">':'')+
 '<div><small>'+esc(stamp(e.at))+' · '+esc(names[e.kind])+'</small><strong>'+esc(logTitle(e))+'</strong></div></div>'+
 '<p>'+esc(window.say(e.prompt))+'</p><form id="reply">'+extra+
 '<label>'+logText('感受（选填）','Note (optional)')+'<input name="outcome" maxlength="120" placeholder="'+logText('补充一句','Anything to add?')+'"></label>'+
 '<details><summary>'+logText('评价这次提醒（选填）','Rate this reminder (optional)')+'</summary>'+
 '<select name="timing" aria-label="'+logText('回访时间偏好','Reminder preference')+'"><option value="update">'+logText('不评价','No rating')+'</option>'+
 '<option value="helpful">'+logText('有帮助','Helpful')+'</option><option value="later">'+logText('下次晚点提醒','Ask later next time')+'</option></select>'+
 '<small>'+logText('仅影响以后同类回访的时间。','Only affects future reminders of this kind.')+'</small></details>'+
 '<div class="actions"><button class="primary" value="save" disabled>'+logText('保存补充','Save update')+'</button><button value="skip">'+logText('跳过本次','Skip this time')+'</button></div></form>');
 const form=$('reply'),save=form.querySelector('[value=save]');
 function updateReply(){
   const fields=Object.fromEntries(new FormData(form));
   form.querySelectorAll('[data-portion]').forEach(b=>b.setAttribute('aria-pressed',String(fields.portion===b.dataset.portion)));
   const filled=Object.entries(fields).some(([k,v])=>k!=='timing'&&v.trim());
   save.disabled=!filled&&fields.timing==='update';
   save.textContent=filled?logText('保存补充','Save update'):fields.timing==='update'?logText('保存补充','Save update'):logText('保存评价','Save rating');
   form.querySelector('[value=skip]').hidden=filled||fields.timing!=='update';
   $('modalError').textContent='';
 }
 form.querySelectorAll('[data-portion]').forEach(b=>b.onclick=()=>{
   const f=form.elements.namedItem('portion');f.value=f.value===b.dataset.portion?'':b.dataset.portion;updateReply();
 });
 form.oninput=form.onchange=updateReply;
 form.onsubmit=async ev=>{ev.preventDefault();
 if(form.dataset.pending)return;
 const {timing,...fields}=Object.fromEntries(new FormData(form));
 const rate=ev.submitter?.value==='skip'?'skip':timing;
 if(rate!=='skip'&&save.disabled)return;
 const activeSpace=space;form.dataset.pending='1';
 form.querySelectorAll('button,select,input').forEach(b=>b.disabled=true);
 try{
   const result=await api('feedback',{id:e.id,rev:e.rev,rating:rate,...fields});
   if(space!==activeSpace)return;
   if(form.isConnected)$('modal').close();
   await reload();if(space!==activeSpace)return;
   const delay=space==='demo'?logText('演练仍为 8 秒。','Practice reminders stay at 8 seconds.'):logText('同类回访调整为 '+result.plan.minutes+' 分钟。','Reminder time updated to '+result.plan.minutes+' min.');
   notice(rate==='skip'?logText('已跳过本次回访。','Follow-up skipped.'):rate==='update'?logText('已补充到原记录。','Original entry updated.'):logText('反馈已保存。','Feedback saved. ')+delay);
   if(result.alert)modal(logText('请留意','Please review'),'<p>'+esc(window.say(result.alert))+'</p>')
 }catch(err){
   if(space!==activeSpace)return;
   if(form.isConnected){
     delete form.dataset.pending;
     form.querySelectorAll('button,select,input').forEach(b=>b.disabled=false);
     updateReply();
   }
   failure(err)
 }
 }
}
function renderRows(){
 const events=state.events;
 $('rows').innerHTML=events.map((e,i)=>{
 const desc=[stamp(e.at),srcNames[e.source],e.data.energy?logEnergy(e.data.energy):'',e.edited?logText('已更新','Edited'):'',e.due?logText('待回访','Follow-up pending'):ratings[e.rating],Companion.text(e,e.outcome||'')].filter(Boolean).map(esc).join(' · ');
 return '<div class="item"><div class="tag">'+icon(e.kind)+names[e.kind]+'</div><div class="detail"><strong>'+esc(logTitle(e))+'</strong><small>'+desc+'</small>'+
 (e.previous?'<small>'+logText('上次同单位、同类记录　','Previous comparable entry · ')+esc(window.say(e.previous.title))+' · '+stamp(e.previous.at)+'</small>':'')+
 (e.comparison?'<small>'+esc(window.say(e.comparison.message))+'</small>':'')+(e.groups?.length?'<small>'+logText('食物名称分类','Food groups')+' · '+e.groups.map(g=>esc(logText(g,foodNames[g]||g))).join(logText('、',', '))+'</small>':'')+
 (e.alert?'<div class="alert">'+esc(window.say(e.alert))+'</div>':'')+'</div><div class="actions" data-index="'+i+'">'+(e.due?'<button data-act="feedback">'+logText('回访','Follow up')+'</button>':'')+(e.kind!=='signal'?'<button data-act="edit">'+logText('修订','Edit')+'</button>':'')+'<button data-act="remove">'+logText('删除','Delete')+'</button></div></div>'
 }).join('')||'<p class="empty">'+logText('还没有已确认的记录。','No confirmed entries yet. ')+(space==='demo'?logText('可以载入一张样图试试。','Try a sample photo.'):logText('在「今天」中添加第一条记录，或先用示例体验。','Add one from Today or try a sample.'))+'</p>';
 $('pager').innerHTML=(offset?'<button id="previous">'+logText('上一页','Previous')+'</button>':'')+(offset+25<state.total?'<button id="more">'+logText('下一页','Next')+'</button>':'');
 if($('previous'))$('previous').onclick=()=>{offset-=25;reload().catch(failure)};
 if($('more'))$('more').onclick=()=>{offset+=25;reload().catch(failure)}
}
$('rows').onclick=ev=>{
 const b=ev.target.closest('[data-act]');if(!b)return;const e=state.events[+b.parentElement.dataset.index];
 if(b.dataset.act==='feedback')return feedback(e);
 if(b.dataset.act==='edit'){Journal.entry(e.kind,e);return}
 modal(logText('删除这条记录？','Delete this entry?'),'<p>'+esc(logTitle(e))+'</p><p>'+logText('会一并删除对应回访和偏好，无法撤销。','This also removes its follow-up and feedback. You can’t undo this.')+'</p><div class="actions"><button class="primary" id="erase">'+logText('确认删除','Delete entry')+'</button></div>');
 $('erase').onclick=async()=>{try{await api('remove',{id:e.id,rev:e.rev});$('modal').close();if(edit?.id===e.id)setKind(kind);await reload()}catch(err){failure(err)}}
};
async function reload(){
 const id=++tick;const s=await api('state?offset='+offset);if(tick!==id||s.scope!==space)return;
 if(!s.events.length&&offset){offset=0;return reload()}
 state=s;$('connection').textContent=s.food?logText('本地模型文件就绪','Local model files ready'):logText('本机记录模式','Local journal mode');
 $('count').textContent=logText('今日 '+s.today+' 条 · 总计 '+s.total+' 条',s.today+' today · '+s.total+' total');
 searching=false;show('resetQ',false);$('answer').textContent='';$('q').value='';drawTask();renderRows();Journal.refresh();Companion.sync()
}
async function switchTo(s,k='bp'){
 Journal.clear();state=null;space=s;offset=0;show('demobar',s==='demo');$('personal').classList.toggle('selected',s==='personal');$('demo').classList.toggle('selected',s==='demo')
 if(isShowcaseURL())history.replaceState({},'','/'+location.hash);
 Companion.sync();
 setKind(k);await reload()
}
$('personal').onclick=$('back').onclick=()=>switchTo('personal').then(()=>Journal.go('today')).catch(failure);
$('demo').onclick=()=>switchTo('demo').then(()=>Journal.go('today')).catch(failure);
$('example').onclick=()=>{
 const samples=[
   ['clip','血糖短片','Glucose clip'],['bp','血压样图','BP sample'],['glucose','血糖样图','Glucose sample'],
   ['meal','餐盘实拍','Meal photo'],['pressure','血压实拍','BP photo'],['sugar','血糖实拍','Glucose photo']
 ];
 modal(logText('用示例试一次','Try a sample'),'<p>'+logText('选择素材后进入演练，个人日记不会增加记录。','Choose a file to open the practice journal. Your personal journal stays unchanged.')+'</p><div class="samples">'+
 samples.map(([k,zh,en])=>'<button data-sample="'+k+'"><img alt="" src="'+({clip:'/static/glucose.png',pressure:'/sample/pressure',sugar:'/sample/sugar',meal:'/static/meal.jpg'}[k]||'/static/'+k+'.png')+'">'+logText(zh,en)+'</button>').join('')+'</div><p class="help">'+logText('短片由同一张模拟仪表图重复编码，用于验证选帧。实拍图来源见「方法与来源」。首次推理约需一分钟。','The clip repeats one simulated reading so you can try frame selection. Photo credits are in Methods and sources. The first scan can take about a minute.')+'</p>',false);
 $('inside').onclick=async e=>{const key=e.target.closest("[data-sample]")?.dataset.sample;if(!key)return;
 $('modal').close();try{const k=({pressure:'bp',sugar:'glucose',clip:'glucose'})[key]||key;
 await switchTo('demo',k);if(space!=='demo'||$('editor').open)return;Journal.go('today');Journal.entry(k);const seq=epoch;const r=await fetch(({pressure:'/sample/pressure',sugar:'/sample/sugar',meal:'/static/meal.jpg',clip:'/static/glucose.webm'})[key]||'/static/'+key+'.png');
 if(!r.ok)throw Error(logText('演练素材无法加载','Couldn’t load the sample.'));const media=await r.blob();if(space==='demo'&&kind===k&&seq===epoch)await startPhoto(media,true)
 }catch(err){failure(err)}}
};
async function saveEvent(p){
 const original=space;const result=await api('confirm',p);const e=result.event;if(original!==space)return;
 if($('checkin')&&$('modal').open)$('modal').close();Journal.saved(e);
 offset=0;setKind(kind);await reload();if(original!==space)return;
 const saved=result.reason?window.say(result.reason):e.due?logText('记录已确认，已安排回访。','Entry saved. Follow-up scheduled.'):logText('记录已确认。','Entry saved.');
 if(!e.alert&&!e.comparison)GlassBrief.confirmed(e);
 if(e.alert||e.comparison)Journal.go('today');
 notice(saved);
 if(e.alert)modal(logText('请立即留意','Review now'),'<p>'+esc(window.say(e.alert))+'</p>');
 else if(e.comparison)modal(logText('短测已记录','Check saved'),'<p>'+esc(logTitle(e))+'</p><p>'+esc(window.say(e.comparison.message))+'</p><p class="help">'+logText('仅比较本人同设备的简短任务，不能评估语言条理、意识状态或疾病。','Only your own checks on the same device are compared. This cannot assess speech coherence, consciousness or illness.')+'</p>')
}
$('entry').onsubmit=async e=>{
 e.preventDefault();if(busy)return;setBusy(true);
 try{await saveEvent({kind,at:$('at').value,data:formValue(),confirmed:$('mine').checked,remind:$('remind').checked,source,...(edit?{id:edit.id,rev:edit.rev}:{})})}catch(err){failure(err)}finally{setBusy(false)}
};
$('export').onclick=async()=>{try{const v=await api('export');const url=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'}));const link=document.createElement('a');link.download='Pip Doctor-'+shown()+'-'+local().slice(0,10)+'.json';link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}catch(err){failure(err)}};

// Translate only recognized search filters. Leave names, free text and Chinese
// questions intact for the existing recall API and its safety checks.
function journalQuery(raw){
 const normalized=raw.toLowerCase().replace(/\b(today|yesterday)['’]s\b/g,'$1').replace(/[?.,!]/g,' ').replace(/\s+/g,' ').trim();
 const categories=[
   [/\b(blood pressure|bp|pulse|heart rate)\b/,'血压'],
   [/\b((blood )?(sugar|glucose))\b/,'血糖'],
   [/\b(meals?|food|diet|eat|ate)\b/,'饮食'],
   [/\b(meds?|medications?|medicines?)\b/,'用药'],
   [/\b(notes?|journal)\b/,'随记'],
   [/\b(quick checks?|reaction( times?| tests?)?|taps?|tests?|pauses?|self[- ]checks?)\b/,'短测']
 ];
 const day=normalized.match(/\b(today|yesterday)\b/)?.[1];
 const last=/\b(last|latest|most recent)\b/.test(normalized);
 const category=categories.find(([re])=>re.test(normalized));
 if(!day&&!last&&!category)return raw;
 const otherWords=(category?normalized.replace(category[0],' '):normalized)
   .replace(/\b(today|yesterday|last|latest|most recent|show|find|list|my|me|the|i|from|for|what|when|was|is|did|were|have|had|readings?|entries|entry|logs?|logged|records?|results?)\b/g,'').trim();
 if(otherWords)return raw;
 return (day==='today'?'今天':day?'昨天':'')+(last?'上次':'')+(category?.[1]||'记录');
}
const searchNames={'血压':'bp','血糖':'glucose','餐食':'meal','用药':'med','随记':'note','短测':'signal'};
const quickLookups=[
 ['med',logText('今日用药','Today’s meds'),logText('今天的用药记录','Today’s medication entries')],
 ['bp',logText('上次血压','Last BP'),logText('上次血压记录','Latest blood pressure')],
 ['meal',logText('今日饮食','Today’s meals'),logText('今天吃了什么','What did I eat today?')]
];
const lookups=$('askPip');
lookups.setAttribute('role','group');
lookups.setAttribute('aria-label',logText('快速查找记录','Quick journal searches'));
for(const [category,label,question] of quickLookups){
 const button=document.createElement('button');
 button.type='button';button.dataset.lookup=category;
 button.title=question;
 button.innerHTML=icon(category)+'<span>'+esc(label)+'</span>';
 button.onclick=()=>{
   $('q').value=question;
   $('search').requestSubmit()
 };
 lookups.append(button)
}
let recallRequest=null;
function clearLookup(){
 recallRequest?.abort();recallRequest=null;
 if(!searching)return;
 searching=false;
 show('resetQ',false);$('answer').textContent='';
 if(state)renderRows();else $('rows').replaceChildren()
}
function recallRow(item){
 const k=searchNames[item.type],day=item.at.slice(0,10);
 const title=logTitle({...item,kind:k});
 const outcome=Companion.text(item,item.outcome||'');
 const time=day+' · '+item.at.slice(11,16);
 const button=document.createElement('button');
 button.type='button';button.className='recallHit';
 button.dataset.logId=item.id;
 button.innerHTML=icon(k||'book')+'<span><small>'+esc(names[k]||item.type)+' · <time datetime="'+esc(item.at)+'">'+esc(time)+'</time></small>'+
   '<strong>'+esc(title)+'</strong>'+(outcome?'<small>'+esc(outcome)+'</small>':'')+'</span>'+icon('right');
 button.onclick=()=>Journal.selectDate(day,item.id);
 return button
}
$('q').oninput=clearLookup;
$('search').onsubmit=async e=>{
 e.preventDefault();const q=$('q').value.trim();
 if(!q){clearLookup();return}
 recallRequest?.abort();
 const controller=recallRequest=new AbortController();
 const s=space,version=tick,query=journalQuery(q);
 const current=()=>controller===recallRequest&&s===space&&version===tick&&$('q').value.trim()===q;
 searching=true;show('resetQ');
 $('answer').textContent=logText('正在查找…','Searching…');
 $('rows').replaceChildren();$('pager').replaceChildren();
 try{
   const r=await api('ask',{q:query},controller.signal);
   if(!current())return;
   const noMedLog=r.answer==='没有匹配的已确认记录。'&&query.includes('药');
   $('answer').textContent=noMedLog?logText('没有匹配的用药记录，无法据此判断是否服药。','No matching medication entries. This doesn’t tell you whether a dose was taken.'):window.say(r.answer);
   $('rows').replaceChildren(...r.items.map(recallRow))
 }catch(err){
   if(current())$('answer').textContent=logText('暂时无法查找记录。请检查本机服务，再点搜索。','Can’t search right now. Check the local service and try again.')
 }finally{if(recallRequest===controller)recallRequest=null}
};
$('resetQ').onclick=()=>{$('q').value='';clearLookup();$('q').focus()};
setInterval(()=>{if(state?.next&&!busy&&Date.parse(state.next.due)<=Date.now()&&$('task').dataset.due!=='true'){drawTask();notice(logText('有一条记录到回访时间了。','A follow-up is ready.'))}},1000);
$('replay').onclick=()=>{
 modal(logText('模拟回访','Follow-up preview'),'<p>'+logText('用同一台虚拟眼镜的 10 次安静短测作参考。切换环境，观察同一组变化会不会触发回访。','Switch scenes to see how noise affects a follow-up. The comparison uses 10 checks in quiet conditions on the same simulated glasses.')+'</p>'+
 '<label>'+logText('场景','Scene')+'<select id="scenario"><option value="quiet">'+logText('安静，按键变慢、停顿增多','Quiet, slower taps and longer pauses')+'</option><option value="noisy">'+logText('相同变化，但周围嘈杂','Noisy, same changes')+'</option><option value="usual">'+logText('安静，接近平时表现','Quiet, close to usual')+'</option></select></label><div id="result" aria-live="polite"></div><p class="help">'+logText('合成数据，不写入个人记忆。只调整普通提示，不判断疾病或语言能力。','Simulated data stays out of your journal. This only models routine reminders and cannot evaluate illness or language ability.')+'</p>');
 const scene=$('scenario'),panel=$('result');
 let seq=0;
 async function run(rating=''){
  const id=++seq;
  try{
   const v=await api('replay',{scene:scene.value,rating});if(id!==seq||!panel.isConnected)return;
   panel.innerHTML='<p><b>'+logText('检测','Reading')+'</b> '+esc(window.say(v.measurement))+'</p><p><b>'+logText('干预','Action')+'</b> '+esc(logText(v.action,v.comparison.changed?'Ask how you feel':'No follow-up'))+'</p><div class="sim">'+esc(window.say(v.comparison.message))+'</div>'+
    (v.comparison.changed?'<div class="actions">'+feedbackButtons+'</div>':'')+
    (v.response?'<p><b>'+logText('反馈','Feedback')+'</b> '+ratings[v.response]+'</p><p><b>'+logText('下次回访','Next follow-up')+'</b> '+v.before+logText(' 分钟',' min')+' → '+v.delay+logText(' 分钟',' min')+'</p>':'');
  }catch(err){failure(err)}
 }
 panel.onclick=e=>{if(e.target.value)run(e.target.value)};
 scene.onchange=()=>run();run()
};
$('self').onclick=()=>{
 const progress=logText('完成 ','Completed ');
 modal(logText('状态短测','Reaction test'),'<p>'+logText('请坐稳，保持同一设备与输入方式。看到「点一下」就按键，完成 5 轮。不要在走路、开车或不舒服时测试。','Sit down and use the same device and input each time. Tap when you see “Tap now” for five rounds. Do not try this while walking, driving or feeling unwell.')+'</p>'+
 '<label>'+logText('环境','Environment')+'<select id="context"><option value="quiet">'+logText('安静','Quiet')+'</option><option value="noisy">'+logText('嘈杂或有干扰','Noisy or distracting')+'</option></select></label><button id="target">'+logText('开始按键测试','Start tap check')+'</button><small id="tapHint">'+progress+'0 / 5</small>'+
 '<div><button id="voice" class="outline">'+logText('可选 · 10 秒语音短测','Optional 10-second voice check')+'</button></div><p class="help" id="voiceHint">'+logText('主动授权后，用相同语速读一句固定短文。浏览器只计算静音时长，不保存录音、不转写、不评价表达。麦克风和噪声都会影响结果。','Allow microphone access and read the same passage at a steady pace. Your browser only estimates quiet time. It doesn’t save, transcribe or assess speech. Noise and microphones affect results.')+'</p>'+
 '<label class="tick"><input type="checkbox" id="selfMine">'+logText('我确认这是本人的测试，同意保存摘要，出现变化时可回访','This is my check. Save the summary and follow up if there’s a change.')+'</label><div class="actions"><button class="primary" id="commitTest" disabled>'+logText('确认保存','Save check')+'</button></div>');
 let taps=[],readyAt=0,running=false,voiceBusy=false,audio={},current=$('target');
 const enable=()=>{$('commitTest').disabled=taps.length!==5||voiceBusy||!$('selfMine').checked};
 $('selfMine').onchange=enable;
 function next(){
  running=true;current.textContent=logText('等待变绿…','Wait for green…');current.className='';readyAt=0;
  clearTimeout(testTimer);testTimer=setTimeout(()=>{current.textContent=logText('点一下','Tap now');current.className='go';readyAt=performance.now()},850+Math.random()*1700)
 }
 current.onclick=()=>{
 if(!running){taps=[];next();$('tapHint').textContent=progress+'0 / 5';enable();return}
 let v=Math.round(performance.now()-readyAt);
 if(!readyAt||v<80||v>10000){$('tapHint').textContent=logText('过早或超时，本轮重来','Too early or too late. Try that round again.');next();return}
 taps.push(v);$('tapHint').textContent=progress+taps.length+' / 5 · '+v+' ms';
 if(taps.length<5)next();else{running=false;readyAt=0;current.textContent=logText('中位数 ','Median ')+[...taps].sort((a,b)=>a-b)[2]+logText(' ms · 再测',' ms · Retry');current.className='';enable()}
 };
 $('voice').onclick=async()=>{
 const target=$('voice');target.disabled=true;voiceBusy=true;enable();
 let stream,ac,timer;
 const stop=()=>{clearInterval(timer);if(stream)stream.getTracks().forEach(t=>t.stop());if(ac&&ac.state!=='closed')ac.close().catch(()=>{});voiceBusy=false;
 if(target.isConnected){target.disabled=false;enable()}};
 stopAudio=stop;
 try{
 stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!target.isConnected){stop();return}
 ac=new AudioContext();await ac.resume();if(!target.isConnected){stop();return}
 const node=ac.createAnalyser();node.fftSize=2048;ac.createMediaStreamSource(stream).connect(node);
 const buf=new Float32Array(node.fftSize);let silent=0,total=0,start=performance.now();audio={};
 $('voiceHint').textContent=logText('请自然朗读，重复至结束。“今天是个普通的日子，我看着窗外的风景，想把这一刻记下来。”','Read naturally and repeat until the timer ends. “It’s an ordinary day. I’m looking out the window and I want to remember this moment.”');
 timer=setInterval(()=>{
 if(!target.isConnected){stop();return}
 node.getFloatTimeDomainData(buf);const level=Math.sqrt(buf.reduce((a,v)=>a+v*v,0)/buf.length);
 total++;if(level<.015)silent++;
 const t=performance.now()-start;target.textContent=logText('正在测量 · ','Measuring · ')+Math.ceil(Math.max(0,10000-t)/1000)+logText(' 秒',' sec');
 if(t>=10000){
 if(silent/total>.94||total<125){$('voiceHint').textContent=logText('有效声音不足，已丢弃本轮语音摘要。','Not enough sound. This voice summary was discarded.')}
 else{audio={speech_ms:10000,pause_ms:Math.round(10000*silent/total)};$('voiceHint').textContent=logText('静音占比约 ','About ')+Math.round(100*silent/total)+logText('%，仅表示低音量帧的比例。','% of samples had low volume.')}
 target.textContent=logText('重新测量语音','Repeat voice check');stop()}
 },40)
 }catch{stop();if(target.isConnected)$('voiceHint').textContent=logText('未能使用麦克风，可以只记录按键反应。','Microphone unavailable. You can still save the tap check.')}
 };
 $('commitTest').onclick=async()=>{
 try{
 const key='glass-device';let device=localStorage.getItem(key);if(!device){device=crypto.randomUUID();localStorage.setItem(key,device)}
 const p={kind:'signal',source:'browser',device,at:instant(),confirmed:$('selfMine').checked,remind:true,data:{reaction_ms:taps,context:$('context').value,...audio}};
 $('modal').close();await saveEvent(p)
 }catch(err){failure(err)}
 }
};
$('about').onclick=()=>modal(logText('方法与来源','Methods and sources'),
 '<p>'+logText('原型适合个人回顾。安全提示只覆盖少数情况，未出现提示不能排除危险。请勿依据识别结果改变用药。香港急救 999，内地急救 120。本应用不会自动联系他人。','This prototype is for personal review. Alerts cover only a few situations. Even without an alert, you may still need help. Do not change medication based on a scan. For emergencies, call your local emergency number (999 in Hong Kong, 120 in mainland China). This app cannot contact anyone for you.')+'</p>'+
 '<p>'+logText('RapidOCR 匹配字段，七段码可手动框选。本地 Qwen3-VL 2B 补读仪表或列出可见食物。请核实所有候选，尤其是小数点、单位、份量和药品状态。','RapidOCR matches fields. You can select a row of seven-segment digits. Local Qwen3-VL 2B helps read meters or identify visible foods. Review all suggestions, especially decimals, units, portions and medication status.')+'</p>'+
 '<p>'+logText('近 8 条已回访的同类记录中，每多一次「下次晚点」相较「有帮助」，就把默认回访推迟 10 分钟，最长 120 分钟。演练固定加速。短测至少有 10 次安静样本后才比较。','Across the last eight follow-ups of each type, each “Later next time” beyond the number of “Helpful” responses adds 10 minutes to the default delay, up to 120 minutes. Practice reminders are faster. Comparisons need at least 10 earlier quiet checks.')+'</p>'+
 '<p><a href="https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings/monitoring-your-blood-pressure-at-home" target="_blank" rel="noreferrer">'+logText('AHA 血压记录','AHA home blood pressure monitoring')+'</a> · <a href="https://diabetes.org/living-with-diabetes/hypoglycemia-low-blood-glucose" target="_blank" rel="noreferrer">'+logText('ADA 低血糖','ADA low blood sugar')+'</a> · <a href="https://www.heart.org/en/about-us/heart-attack-and-stroke-symptoms" target="_blank" rel="noreferrer">'+logText('急症警示','Emergency warning signs')+'</a></p>'+
 '<p class="help">'+logText('公开实拍样图来自 Wikimedia Commons，原图未修改。','Unmodified sample photos from Wikimedia Commons. ')+'<a href="https://commons.wikimedia.org/wiki/File:Grade_1_hypertension.jpg" target="_blank" rel="noreferrer">'+logText('血压计','BP monitor')+'</a> Steven Fruitsmaak, CC BY 3.0. <a href="https://commons.wikimedia.org/wiki/File:%2820250417%29_Blood_glucose_meter_09.jpg" target="_blank" rel="noreferrer">'+logText('血糖仪','Glucose meter')+'</a> Roy Zuo, CC BY-SA 4.0. <a href="https://commons.wikimedia.org/wiki/File:Chicken_And_Broccoli_@_Bamboo_Asian_Cuisine.jpg" target="_blank" rel="noreferrer">'+logText('餐盘','Meal')+'</a> Discover Lehigh Valley, PA, CC BY 2.0. '+logText('许可链接见项目 NOTICE.md。','See NOTICE.md for license links.')+'</p>');
document.addEventListener('DOMContentLoaded',()=>{
 setKind('meal');reload().catch(err=>{$('connection').textContent=logText('未连接','Offline');$('dayRows').textContent=logText('日记未连接，请检查本机服务后刷新页面。','Journal offline. Check the local service and refresh this page.');failure(err)});
});

