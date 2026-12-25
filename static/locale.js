'use strict';
// Change only the UI language. Stored entries, API enum values and OCR evidence stay intact.
window.english=true;
try{window.english=localStorage.getItem('glass.lang')!=='zh'}catch{}
window.tr=(zh,en)=>window.english?en:zh;
// Only localize exact model labels before review. Never rewrite an entered note or saved meal.
window.foodCandidate=value=>{
 const raw=String(value||'').trim();
 if(!window.english||!raw)return raw;
 const labels={'炒饭':'fried rice','米饭':'rice','白饭':'white rice','鸡肉':'chicken','鸡块':'chicken pieces','鸡胸肉':'chicken breast','西兰花':'broccoli','西蓝花':'broccoli','米':'rice','鸡蛋':'egg','面条':'noodles','蔬菜':'vegetables','胡萝卜':'carrot','西红柿':'tomato','番茄':'tomato','豆腐':'tofu','黄瓜':'cucumber','土豆':'potato','牛肉':'beef','鱼肉':'fish','面包':'bread','牛奶':'milk','酸奶':'yogurt','苹果':'apple','香蕉':'banana'};
 const items=raw.split(/[、,，;；\n]/).map(k=>k.trim());
 if(!items.every(k=>Object.hasOwn(labels,k)))return raw;
 const readable=items.map(k=>labels[k]).join(', ');
 return readable.length<=180?readable[0].toUpperCase()+readable.slice(1):raw
};
document.documentElement.lang=window.tr('zh-CN','en');
window.lex=Object.assign(Object.create(null),{
 '血压':'Blood pressure','血糖':'Glucose','饮食':'Meal','餐食':'Meal','用药':'Medication','随记':'Note','短测':'Reaction test',
 '手动记录':'Manual entry','七段码':'Digit scan','本地视觉模型':'Local scan','视频选帧':'Video frame','演练素材':'Practice file','本机短测':'Reaction test','眼镜模拟':'Simulated glasses',
 '有帮助':'Helpful','下次晚点':'Later next time','已跳过':'Skipped',
 '偏低':'Low','一般':'Usual','充沛':'High','精力自评':'Energy check-in','仅看到包装':'Package only','已服用':'Taken','未服用':'Not taken','不确定':'Not sure',
 '未标注':'Unspecified','空腹':'Fasting','餐前':'Before a meal','餐后':'After a meal','其他':'Other',
 '如果做了第二次测量，请另记一次。两次记录均可保留。':'If you measured again, save it as a separate reading. You can keep both.',
 '这次和吃饭的时间关系记对了吗？需要时补上餐前、餐后或空腹。':'Was this before or after a meal, or were you fasting?',
 '这顿实际吃了多少？请补上剩余、饮料或酱料。':'How much did you eat? Include any leftovers, drinks or sauces.',
 '这顿还有没记下的饮料、配料或剩余吗？':'Any drinks, extras or leftovers to add?',
 '请核对记录与实际服用情况。拿不准时先咨询药师，不要据此补服。':'Does the log reflect what you took? If you’re unsure, ask a pharmacist. Don’t take another dose based on this log.',
 '现在感觉怎么样？可以留下一句近况。':'How are you feeling now? Add an update if you like.',
 '刚才的环境和感受如何？可以记下疲劳、分心或其他情况。':'How did the test feel? Note any tiredness or distractions.',
 '请确认实际发生时间。':'Check the time of this entry.',
 '请核对所选类别或单位。':'Check the category and unit.',
 '请核实原仪表读数，输入正数。':'Check the original reading. Enter a positive number.',
 '收缩压不高于舒张压，请核对显示及上下行。':'Check both rows. The systolic reading must be higher than the diastolic reading.',
 '不能预先记入未来的健康事件。':'Use a time from 1900 up to now.',
 '这条记录已存在，请核对时间。':'This entry already exists. Check the time.',
 '记录已更新或已删除，请刷新。':'This entry changed or was deleted. Refresh to continue.',
 '请先核对数据并确认归属。':'Check and confirm the details before saving.',
 '优先查看安全提示，未安排普通提醒。':'Review the safety message. No routine reminder was set.',
 '历史补录不安排即时回访。':'No immediate follow-up for a past entry.',
 '这条回访已结束。':'This follow-up is already closed.',
 '回顾期间记录或日期有变化，请重新查看。':'Your entries or the date changed. Open Insights again.',
 '邀你描述当下感受':'Ask how you feel right now','不主动追问':'No follow-up',
 '本次环境有干扰，仅记录，不做比较。':'Interference detected. Saved without a comparison.',
 '已记录本次任务。结果仅供个人回顾，不能判断健康状况。':'Saved for your own review. These results cannot assess your health.',
 '若突发言语不清、单侧无力、胸痛、气促或意识异常，请立即联系当地急救。不要等应用或复测。':'For sudden trouble speaking, weakness on one side, chest pain, shortness of breath or changes in consciousness, call local emergency services now. Do not wait for the app or retest.',
 '如为当前读数，伴胸痛、气促、无力、视力或言语变化等请立即联系急救。非孕成年人无上述症状时，至少隔 1 分钟复测，仍很高请立即联系医护。孕期或儿童请立即寻求专业帮助。':'If this is a current reading with chest pain, shortness of breath, weakness, changes in vision or speech, call emergency services now. Nonpregnant adults without these symptoms should recheck after at least one minute and contact a clinician immediately if still very high. Seek immediate professional help for children or during pregnancy.',
 '若为当前显示，可能超出量程。立即按仪器说明和个人医嘱处理并联系医护，严重不适立即呼救。':'If this is the current reading, it may be outside the meter range. Follow the device instructions and your care plan, and contact a clinician now. For severe symptoms, call emergency services immediately.',
 '若为当前血糖，读数偏低。立即按个人低血糖处理方案行动并及时求助。意识异常、抽搐或无法自理请立即联系急救。':'If this is your current glucose, it is low. Follow your personal plan for low glucose immediately and get help promptly. Call emergency services immediately for changes in consciousness, seizures or inability to care for yourself.',
 '只能回顾记录。诊断或用药调整请联系医生或药师。':'Search only looks up entries. Ask a doctor or pharmacist about diagnoses or medication changes.',
 '无法确定你指哪种药。请用记录中的完整药名查询，不能由此推断是否服过。':'Search with the full medication name. This result cannot tell you whether you took it.',
 '没有匹配的已确认记录。':'No matching confirmed entries.',
 '演练素材无法加载':'Could not load the sample.','Failed to fetch':'Couldn’t reach the local service. Check that it is running.'
});
window.say=function(value){
 const s=String(value??'');
 if(!window.english)return s;
 if(Object.hasOwn(window.lex,s))return window.lex[s];
 if(!/[\u3400-\u9fff]/.test(s))return s;
 if(/^这次按键用时|^这次停顿占比/.test(s))return (s.includes('按键')?'Taps took longer than usual. ':'')+(s.includes('停顿')?'There were more pauses. ':'')+'How do you feel? You can skip this.';
 return s.replace(/^本次之前有 (\d+) 次可用的安静环境记录，至少需要 (\d+) 次才能比较。$/,'You have $1 previous quiet tests. At least $2 are needed for a comparison.')
 .replace(/^请填写有效文字，最多 (\d+) 个字。$/,'Enter up to $1 characters.')
 .replace(/^匹配 (\d+) 条，显示最近 (\d+) 条。仅供回顾，未记录的情况未知。$/,(_,n,shown)=>n==='1'?'1 matching entry. Unlogged events are unknown.':n+' matches. Showing the latest '+shown+'. Unlogged events are unknown.')
 .replace(/^反应 (\d+ ms)/,'Reaction $1').replace(' · 静音占比 ',' · Quiet time ').replace(' · 有干扰',' · Noisy').replace(' · 安静',' · Quiet')
 .replace(/ · 脉搏 (\d+) 次\/分$/,' · Pulse $1 bpm').replace(/ · 实际摄入待确认$/,' · Portion unconfirmed')
 .replace(/( · |　)(已服用|未服用|不确定|仅看到包装|未标注|空腹|餐前|餐后|其他)$/,(_,a,b)=>' · '+window.lex[b]);
};

// Localize static text once, before the app binds handlers or displays any user content.
(function(){
 const en={
 '健康记录':'Journal','导出 JSON':'Export JSON','搜索':'Search','返回':'Back','我的日记':'Profile','个人':'Personal','演练':'Practice',
 '我的提醒':'My reminders','提醒只在网页打开时显示。关闭后，下次打开可查待办。':'Reminders appear while this page is open. You can review pending items when you return.',
 'Pip Doctor 如何帮我记录':'How Pip Doctor works',
 'Pip 是你的 AI 健康管家。照片或视频选帧先在本机识别，确认后才记入日记。Pip 根据你的记录整理变化和回访问题，不能诊断或开药。':'Pip is your personal AI health companion. Pip reads photos and selected video frames on this device and saves only what you confirm. Pip can highlight changes and ask follow-up questions, but can’t diagnose conditions or prescribe medication.',
 '识别、记忆与回访规则':'Scans, memory and follow-ups','正在连接本机':'Connecting…',
 '仪表和药盒先用 RapidOCR 识别，Qwen3-VL 2B 协助读表、辨认餐食和整理回顾。短片最多 60 秒、80 MB，只识别选中画面，不分析音轨。实际摄入、服用情况和精力都由你确认。':'RapidOCR reads devices and labels. Qwen3-VL 2B helps with readings, food and reviews. Videos are limited to 60 seconds and 80 MB. Only the selected frame is read, never audio. Confirm portions, doses and energy yourself.',
 '本次反馈对照当天、此前 7 天及更早 83 天。周况比较相邻两周，长期比较两段 90 天。模型忙时会保留统计结果。搜索按日期、类别或文字匹配，最多列出 5 条。':'Entry feedback looks at today, the preceding 7 days and the 83 days before that. Reviews compare consecutive weeks or 90-day periods. Totals stay available if the model is busy. Search returns up to five results.',
 '同一类最近 8 次回访中，每多一次「下次晚点」相较「有帮助」，以后的回访推迟 10 分钟，最长 120 分钟。评价不用于训练模型。':'Across the last eight replies in a category, each excess “Later” over “Helpful” adds ten minutes to routine reminders, up to a total of 120 minutes. Feedback is not used for model training.',
 '重看引导':'Replay tips','体验样图和短片':'Try sample files','模拟眼镜回访':'Preview a follow-up','数据保存在这台电脑上':'Data on this computer',
 '日记使用本机未加密的 SQLite 文件保存。原片不会保存。个人日记、演练和之前的版本分别存放。可在「健康记录」修订、删除或导出。':'This single-user preview stores confirmed entries in an unencrypted SQLite file on this computer. Original media is not saved. Personal, practice, sample and older journals stay separate. Edit, delete or export entries from Journal.',
 '若突发言语不清、单侧无力、胸痛、气促或意识异常，请立即联系当地急救，不要等待应用或复测。':'For sudden speech changes, one-sided weakness, chest pain, shortness of breath or altered consciousness, call local emergency services immediately.',
 '方法与来源':'How it works','添加记录':'New entry','上传照片或短片':'Choose photo or video','点选或拖入 · 视频限 60 秒 · 仅在本机处理':'Choose or drop a file · 60 sec max · On device',
 '旋转':'Rotate','重读':'Scan again','更换':'Replace','移除':'Remove','框数字':'Select digits','记录时间':'When','香港时间':'Hong Kong time','此刻精力':'Energy','可选 · 按发生时的感受':'Optional · At the time','不填':'Leave blank',
 '偏低':'Low','一般':'Usual','充沛':'High','稍后回访':'Follow up later','手动记录':'Manual entry','取消修订':'Cancel edit','保存记录':'Save entry',
 '如突发言语不清、单侧无力、胸痛、气促或意识异常，立即联系当地急救，不要等待。':'For sudden speech changes, one-sided weakness, chest pain, shortness of breath or altered consciousness, call local emergency services now.',
 '搜索血糖、用药，或问问今天吃了什么':'Search entries or ask “What did I eat today?”','查询个人记录':'Search your journal','我的与设置':'Profile and settings','关闭记录窗口':'Close editor','待核对照片':'Photo to review','要识别的数字行':'Reading to scan','关闭':'Close','回顾范围':'Date range'
 };
 const zh={'Pip Doctor home':'Pip Doctor 首页','Main':'主要页面','Choose date':'选择日期','Today':'今天','Reminders':'回访提醒','Your profile':'我的与设置','Previous week':'上一周','Next week':'下一周','Choose day':'选择日期','Energy check-in':'记录精力','Close':'关闭'};
 if(window.english){
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
   const n=walker.currentNode,key=n.data.trim();
   if(Object.hasOwn(en,key))n.data=n.data.replace(key,en[key]);
  }
 }else{
  document.querySelectorAll('[data-zh]').forEach(n=>n.textContent=n.dataset.zh);
  document.title='Pip Doctor · AI 健康管家';
  const lang=document.getElementById('language');lang.lang='en';lang.textContent='EN';lang.title='Switch to English';
 }
 const dict=window.english?en:zh;
 for(const attr of ['aria-label','placeholder','title'])document.querySelectorAll('['+attr+']').forEach(n=>{
   const key=n.getAttribute(attr);if(Object.hasOwn(dict,key))n.setAttribute(attr,dict[key]);
 });
})();
