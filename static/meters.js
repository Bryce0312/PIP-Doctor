'use strict';
window.Meters=(()=>{
  let period='',kind='energy',choices={},picked={};
  const context={上午:'Morning',下午:'Afternoon',晚间或凌晨:'Evening / night',空腹:'Fasting',餐前:'Before a meal',餐后:'After a meal',未标注:'Unspecified',其他:'Other'};
  const groupId=g=>[g.kind,g.unit,g.context].join('|');
  function reset(){
    period='';kind='energy';choices={};picked={};
  }
  function bind(out){
    const picker=$('meterPick'),energy=$('energyPlot'),plot=$('meterPlot');
    if(!picker||!energy||!plot)return;
    const t=window.tr;
    const key=[out.span,out.start,out.end,out.sample].join('|');
    if(key!==period){reset();period=key}
    const days=out.series.map(d=>d.day);
    const groups=(out.meters||[]).filter(g=>['bp','glucose'].includes(g.kind)).map(g=>({
      ...g,points:g.points.filter(p=>days.includes(p.at.slice(0,10))&&p.values.length===(g.kind==='bp'?2:1)&&
        p.values.every(v=>String(v).trim()!==''&&Number.isFinite(Number(v))))
    })).filter(g=>g.points.length);
    const labels={energy:t('精力','Energy'),bp:t('血压','Blood pressure'),glucose:t('血糖','Glucose')};
    const kinds=Object.keys(labels).filter(k=>k==='energy'||groups.some(g=>g.kind===k));
    if(!kinds.includes(kind))kind='energy';
    picker.hidden=kinds.length<2;
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label',t('查看指标','Choose a measure'));
    picker.innerHTML=kinds.map(k=>'<button type="button" id="meter-'+k+'" data-meter="'+k+'">'+labels[k]+'</button>').join('');
    picker.onclick=e=>{
      const b=e.target.closest('[data-meter]');
      if(b&&b.dataset.meter!==kind){kind=b.dataset.meter;render()}
    };
    function render(){
      for(const b of picker.children)b.setAttribute('aria-pressed',String(b.dataset.meter===kind));
      energy.hidden=kind!=='energy';
      plot.hidden=kind==='energy';
      if(plot.hidden){plot.replaceChildren();return}
      const list=groups.filter(g=>g.kind===kind);
      const group=list.find(g=>groupId(g)===choices[kind])||list[0];
      const options=list.map((g,i)=>{
        const name=t(g.context,context[g.context]||g.context)+' · '+g.unit;
        return '<option value="'+i+'"'+(group===g?' selected':'')+'>'+esc(name)+'</option>';
      }).join('');
      plot.innerHTML='<div class="meterHead"><select id="meterGroup" aria-label="'+t('时段和单位','Timing and unit')+'">'+options+
        '</select><small id="meterDays"></small></div><div id="meterChart"></div>';
      $('meterGroup').onchange=e=>chart(list[Number(e.target.value)]);
      chart(group);
    }
    function chart(group){
      const {points,unit}=group,id=groupId(group),bp=kind==='bp';
      choices[kind]=id;
      const n=points.length;
      let i=points.findIndex(p=>p.id===picked[id]);
      if(i<0)i=n-1;
      const values=points.flatMap(p=>p.values.map(Number));
      const step=unit==='mmol/L' ? 0.5 : 10;
      const low=Math.floor(Math.min(...values)/step)*step;
      const high=Math.max(low+step,Math.ceil(Math.max(...values)/step)*step);
      const x=p=>(days.indexOf(p.at.slice(0,10))+.5)*100/days.length;
      const y=v=>(high-Number(v))*100/(high-low);
      const short=d=>t(Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日',
        new Date(d+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}));
      plot.classList.toggle('dense',days.length>31);
      const dots=points.map(p=>'<span class="meterDay" style="left:'+x(p)+'%">'+
        p.values.map(v=>'<i style="top:'+y(v)+'%"></i>').join('')+'</span>').join('');
      $('meterDays').textContent=t(n+' / '+days.length+' 天有记录',n+' / '+days.length+' days logged');
      $('meterChart').innerHTML='<div id="meterScale" role="slider" tabindex="0" aria-label="'+labels[kind]+
        '" aria-valuemin="1" aria-valuemax="'+n+'"><div class="meterFrame" aria-hidden="true">'+
        '<span class="meterTop">'+high+'</span><span class="meterBottom">'+low+'</span>'+dots+
        '</div></div><div class="meterDates"><span>'+short(days[0])+'</span><span>'+short(days[days.length-1])+'</span></div>'+
        (bp?'<div class="meterKey"><span>'+t('收缩压','Systolic')+'</span><span>'+t('舒张压','Diastolic')+'</span></div>':'')+
        '<div class="pointLine"><div class="readNav"><button type="button" id="meterPrev" aria-label="'+t('上一条','Previous reading')+'">'+icon('left')+
        '</button><span id="meterReading" aria-live="polite"></span><button type="button" id="meterNext" aria-label="'+t('下一条','Next reading')+'">'+icon('right')+'</button></div>'+
        (out.sample?'':'<button type="button" id="meterOpen">'+t('查看记录','View entry')+icon('right')+'</button>')+
        '</div><small>'+t('每组每天只显示最后一次读数，空白处无记录。','Last reading per day in this group. Gaps mean no entry.')+'</small>';
      const scale=$('meterScale'),frame=scale.querySelector('.meterFrame'),marks=frame.querySelectorAll('.meterDay');
      function select(index){
        marks[i].classList.remove('chosenReading');
        i=Math.min(n-1,Math.max(0,index));
        const point=points[i],time=point.at.slice(0,16).replace('T',' '),value=point.values.join(' / ')+' '+unit;
        picked[id]=point.id;
        marks[i].classList.add('chosenReading');
        scale.setAttribute('aria-valuenow',String(i+1));
        scale.setAttribute('aria-valuetext',time+' · '+value);
        $('meterReading').innerHTML='<strong>'+esc(value)+'</strong><small>'+esc(time)+'</small>';
        $('meterPrev').disabled=i===0;
        $('meterNext').disabled=i===n-1;
      }
      scale.onclick=e=>{
        const rect=frame.getBoundingClientRect(),pos=(e.clientX-rect.left)*100/rect.width;
        const index=points.reduce((best,p,j)=>Math.abs(x(p)-pos)<Math.abs(x(points[best])-pos)?j:best,0);
        select(index);
      };
      scale.onkeydown=e=>{
        const to={ArrowLeft:i-1,ArrowRight:i+1,ArrowDown:i-1,ArrowUp:i+1,Home:0,End:n-1}[e.key];
        if(Number.isInteger(to)){e.preventDefault();select(to)}
      };
      $('meterPrev').onclick=()=>select(i-1);
      $('meterNext').onclick=()=>select(i+1);
      if(!out.sample)$('meterOpen').onclick=()=>Journal.selectDate(points[i].at.slice(0,10),points[i].id);
      select(i);
    }
    render();
  }
  return {bind,reset};
})();
