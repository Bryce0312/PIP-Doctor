"""Ephemeral reports. Only confirmed events can become evidence, never previous reports."""
from collections import Counter
from datetime import datetime,timedelta
from statistics import median
from threading import Lock
import re
import agent as a

SPANS={'now':1,'day':1,'week':7,'long':90}
WRITER=Lock()


def example(now):
    """Synthetic timeline relative to HK date, never joined with an actual timeline."""
    rows=[]
    for i in range(165):
        if i in (2,5) or (i>8 and i%4==0):continue
        t=now-timedelta(days=i)
        d={'foods':'米饭、鸡肉、西兰花' if i%2==0 else '面条、番茄、鸡蛋',
           'portion':'一碗' if i%3 else '',
           'energy':'偏低' if i in (0,1,4) or (i>6 and i%8==1) else '充沛' if i%3==0 else '一般'}
        rows.append(dict(id='example-m'+str(i),at=t.isoformat(),data=d,kind='meal',rev=1,
                         source='sample',rating='later' if i in (1,3) else '',outcome=''))
        if i%3==1:
            rows.append(dict(id='example-g'+str(i),at=t.replace(minute=0,second=0).isoformat(),
                             data={'value':str(5.2+i%5/10),'relation':'餐前','unit':'mmol/L'},
                             kind='glucose',source='sample',rating='',outcome='',rev=1))
    return rows


def date(e):return e['at'][:10]


def energy(events):
    # Last explicit input each day. No estimate from an image, from silence or from a missing day.
    out={}
    for e in events:
        if e['data'].get('energy') in a.ENERGY:
            out.setdefault(date(e),e['data']['energy'])
    return out


def matching(rows,k):
    return [e for e in rows if e['kind']==k]


def meter_key(e):
    d=e['data']
    if e['kind']=='bp':
        h=int(e['at'][11:13])
        return ('bp', 'mmHg', '上午' if 5<=h<12 else '下午' if h<18 and h>=12 else '晚间或凌晨')
    if e['kind']=='glucose' and d['value'] not in ('HI','LO') and d.get('relation') in ('空腹','餐前','餐后'):
        return ('glucose',d['unit'],d['relation'])
    return None


def meter_series(rows):
    """Newest-first input gives group recency and the last reading per local day."""
    groups={}
    for e in rows:
        key=meter_key(e)
        if not key:continue
        kind,unit,_=key
        d=e['data']
        if d.get('unit')!=unit or (kind=='glucose' and unit not in a.UNITS):continue
        days=groups.setdefault(key,{})
        day=date(e)
        if day in days:continue
        fields=('sys','dia') if kind=='bp' else ('value',)
        days[day]={'id':e['id'],'at':e['at'],'values':[str(d[k]) for k in fields]}
    return [{'kind':kind,'unit':unit,'context':context,'points':list(reversed(days.values()))}
            for (kind,unit,context),days in groups.items()]


def reference(rows,key,minimum):
    # Each day contributes once. Results are descriptive, not clinical target ranges.
    samples={}
    for e in rows:
        if meter_key(e)==key:samples.setdefault(date(e),e['data'])
    if len(samples)<minimum:return ''
    keys=['sys','dia'] if key[0]=='bp' else ['value']
    vals=[format(round(median(float(d[k]) for d in samples.values()),3),'g') for k in keys]
    return f"{len(samples)} 天的中位数 {'/'.join(vals)} {key[1]}"


def short_meter(rows,key,minimum):
    return reference(rows,key,minimum) if key else ''


def energy_line(rows):
    checkins=energy(rows)
    n=len(checkins)
    if not n:return ''
    if n==1:return '最近一次自评精力'+next(iter(checkins.values()))
    parts='、'.join(f'{key} {val} 天' for key,val in Counter(checkins.values()).most_common())
    return f'有 {n} 天自评精力，{parts}'


def energy_compare(here,there,period):
    low=lambda d:sum(v=='偏低' for v in d.values())
    return (f'只看有自评的日子，这段时间有 {low(here)}/{len(here)} 天标注精力偏低，'
            f'{period}有 {low(there)}/{len(there)} 天。未自评的日期不参与比较')


def kind_line(rows,kind):
    items=matching(rows,kind)
    n=len(items)
    if not n:return ''
    if kind=='meal':
        amount=sum(bool(e['data']['portion']) for e in items)
        return f'{n} 条餐食记录中，{amount} 条填写了实际份量'
    if kind=='med':
        counts=Counter(e['data']['status'] for e in items)
        return f'{n} 条用药记录中，'+'、'.join(f'{k} {v} 条' for k,v in counts.items())
    if kind=='glucose':
        known=sum(bool(meter_key(e)) for e in items)
        return f'{n} 条血糖记录中，{known} 条有数字、单位和明确的进餐时点'
    if kind=='signal':
        quiet=sum(e['data']['context']=='quiet' for e in items)
        return f'{n} 条短测中，{quiet} 条来自安静环境'
    return f'{a.NAMES[kind]}记录 {n} 条，分布在 {len(set(map(date,items)))} 天'


def food_context(rows,anchor):
    # Only count names that overlap a confirmed meal. Never infer consumption.
    names=lambda e:set(s.strip() for s in re.split('[,，、;；]',e['data']['foods']) if s.strip())
    common=names(anchor)
    n=sum(bool(common.intersection(names(e))) for e in matching(rows,'meal'))
    if n:return f'{n} 条餐食记录出现过这次标注的食物名称'
    return ''


def gap_question(event):
    k=event['kind']
    d=event['data']
    if k=='meal' and not d.get('portion'):return '这顿实际吃了多少，有没有剩下的？'
    if k=='med' and d.get('status') in ('不确定','仅看到包装'):return '这条先保留当前状态。能确认是否服过时再补记。'
    if k=='glucose' and d['value'] not in ('HI','LO') and not meter_key(event):return '这次是空腹、餐前还是餐后？拿不准可以留空。'
    return ''


def safety(e):
    return a.attention(e['kind'],e['data']) or a.attention('note',{'text':e.get('outcome','')})


def make(rows,span,end,focus=None):
    """Input is ordered by occurrence, newest first. end uses UTC+8."""
    days=SPANS[span]
    head=focus if span=='now' else None
    last=end.date()
    first=last-timedelta(days=days-1)
    lo=str(first)
    recent_start=str(first-timedelta(days=7 if days==1 else days))
    cutoff=end.isoformat()
    eligible=[e for e in rows if e['at']<=cutoff]
    current=[e for e in eligible if date(e)>=lo]
    prev=[e for e in eligible if recent_start<=date(e)<lo]
    old=[e for e in eligible if str(last-timedelta(days=90))<=date(e)<recent_start] if days==1 else []
    checked=energy(current)
    tally=Counter(map(date,current))
    chart=[]
    for i in range(days):
        day=str(first+timedelta(days=i))
        chart.append({'day':day,'n':tally[day],'energy':checked.get(day,'')})
    out={'span':span,'start':lo,'end':str(last),'n':len(current),'coverage':len(tally),
         'days':days,'previous':len(set(map(date,prev))),'series':chart,
         'meters':meter_series(current) if span in ('week','long') else [],
         'facts':[],'focus':[],'engine':'本机统计','question':'','alert':'','mode':'facts',
         'examples':[{'id':e['id'],'at':e['at'],'rev':e.get('rev',1),'kind':a.NAMES[e['kind']],
                      'title':a.describe(e['kind'],e['data'])[:110],'energy':e['data'].get('energy','')}
                      for e in current[:6]]}
    if not current:return out
    recent= head or current[0]
    k=recent['kind']
    out['alert']=safety(recent) if date(recent)==str(a.now().date()) else ''
    priority=gap_question(recent)
    if not head and days>1:priority=''
    facts=out['facts']
    def add(tag,s):
        if s:facts.append(dict(id=chr(65+len(facts)),label=tag,text=s+'。'))
    def past(period,items,minimum):
        if not items:return
        key=meter_key(recent)
        matched=short_meter(items,key,minimum)
        checkins=energy(items)
        if matched:
            add(period,f"{period}，同为{key[2]}的{a.NAMES[k]}，{matched}")
        elif recent['data'].get('energy') and checkins:
            add(period,f'{period}，'+energy_line(items))
        elif k=='meal' and food_context(items,recent):
            add(period,f'{period}，'+food_context(items,recent))
        elif matching(items,k):
            add(period,f'{period}，'+kind_line(items,k))
        elif checkins:
            add(period,f'{period}，'+energy_line(items))
        else:
            add(period,f'{period}有 {len(set(map(date,items)))} 天留下了其他记录，没有同类记录')
    if head:
        detail=a.describe(k,head['data']) if k in ('bp','glucose') else a.NAMES[k]+'记录已确认'
        if head['data'].get('energy'):detail+='，自评精力'+head['data']['energy']
        add('本次',f"{head['at'][5:16].replace('T',' ')}，{detail}")
        past('此前 7 天',prev,3)
        past('再往前 83 天',old,7)
        if not prev and not old:add('记录范围','过去 90 天没有其他日期的记录可供对照')
        same=[e for e in current if e['id']!=head['id'] and e['kind']==k]
        if same:add('当日',f'当天此前还有 {len(same)} 条{a.NAMES[k]}记录')
        if k=='meal':add('本次份量','已填写本次份量' if head['data'].get('portion') else '本次实际份量还没填写')
        if k=='med':add('本人标注','本次用药状态为“'+head['data']['status']+'”')
    else:
        label={'day':'今天','week':'近 7 天','long':'近 90 天'}[span]
        prior=energy(prev)
        limit={'day':1,'week':3,'long':10}[span]
        if checked:add('精力',label+'，'+energy_line(current))
        if len(checked)>=limit and len(prior)>=max(limit,3):
            add('对照','此前 7 天，'+energy_line(prev) if days==1 else energy_compare(checked,prior,f'前一个 {days} 天'))
        elif checked:
            add('可比性',f'当前窗口有 {len(checked)} 天精力自评，对照期有 {len(prior)} 天，暂不比较变化')
        if days==90:
            for offset in [60,30,0]:
                group=[e for e in current if offset<=(last-datetime.fromisoformat(e['at']).date()).days<offset+30]
                if group:
                    since=last-timedelta(days=offset+29)
                    add('分段',f'{since.month} 月 {since.day} 日起的 30 天，'+(energy_line(group) or f'{len(set(map(date,group)))} 天有记录'))
        for m in ['bp','glucose']:
            latest=next((e for e in current if e['kind']==m and meter_key(e)),None)
            if not latest:continue
            key=meter_key(latest)
            recent_value=reference(current,key,limit)
            if days==1:recent_value='最近一条 '+a.describe(m,latest['data'])
            if recent_value:
                before=reference(prev,key,max(3,limit))
                add(a.NAMES[m],label+f'的{key[2]}{a.NAMES[m]}，'+recent_value+
                    (('。'+('此前 7 天' if days==1 else f'前一个 {days} 天')+'同组，'+before) if before else '，缺少足够的同组对照'))
        for item in ['meal','med','glucose','bp','note','signal']:
            line=kind_line(current,item)
            if line:add(a.NAMES[item],label+'，'+line)
        if days==1 and not checked and not meter_key(recent):past('此前 7 天',prev,3)
        if days==7 and not checked:
            add('对照',f'近 7 天有 {len(tally)} 天留下记录，前一个 7 天有 {out["previous"]} 天')
    rated=[e for e in current if e.get('rating') in ('later','helpful')]
    if rated:add('回访',f'{len(rated)} 次明确评价里，有 {sum(e["rating"]=="later" for e in rated)} 次希望晚点再问')
    out['question']=priority or ('想补一句当时的感受吗？' if checked else '想记录一下自己的精力吗？')
    out['fixed']=bool(priority)
    out['focus']=[f['id'] for f in facts[:3]]
    if out['alert']:out['question']=''
    return out

def immediate(rows,kind,end):
    """No candidate values or user text enter the history until confirmation."""
    by_kind=[e for e in rows if e['kind']==kind and str(end.date()-timedelta(days=90))<=e['at']<=end.isoformat()]
    same_day=sum(date(e)==str(end.date()) for e in by_kind)
    recent=sum(1<=(end.date()-datetime.fromisoformat(e['at']).date()).days<=7 for e in by_kind)
    older=len({date(e) for e in by_kind if 7<(end.date()-datetime.fromisoformat(e['at']).date()).days<=90})
    return f'今天已确认 {same_day} 条{a.NAMES[kind]}，此前 7 天有 {recent} 条，再往前 83 天有 {older} 天留过同类记录。' if by_kind else f'过去 90 天没有可参考的{a.NAMES[kind]}记录。'

def questions(out):
    today=[s for s in out['series'] if s['energy']]
    choices=[]
    if out['span'] in ('week','long') and today:
        low=[s for s in today if s['energy']=='偏低']
        if low:
            when=low[-1]['day'][5:].replace('-',' 月 ')+' 日'
            choices.append(f'{when}你标注了精力偏低，还记得那天在忙什么吗？')
        if len({s['energy'] for s in today})>=2:
            choices.append('这段时间你给过不同的精力自评，想选两天写下当时的感受吗？')
    if not today:choices.append('这段时间还没有精力自评，想从今天开始记一次吗？')
    if any(f['label']=='回访' for f in out['facts']):choices.append('回想最近的提醒，哪个时段更适合你？')
    return choices

def prompt(out):
    # Only program-authored sentences, validated numbers and enums. No text from notes, images or user feedback.
    facts='\n'.join(f['id']+' '+f['text'] for f in out['facts'])
    options=questions(out)
    request=('请从下列追问中选择最贴近精力变化的一句，逐字写入ask字段：'+' / '.join(options) if options else
             '写一个温和的中文追问，围绕精力和感受，不含数字、断言、诊断、用药或建议。')
    return ('你是 Pip Doctor 的 AI 健康记录助手，写一份简短的个人记录回顾。选取最有用且不重复的两到三条证据，'
            '优先精力自评与历史对照，再选一条最值得补充的记录。按讲述顺序给出字母。'
            '只输出JSON对象，格式 {"pick":["A","B"],"ask":"追问"}。'+request+
            '回顾类型：'+{'now':'刚确认的记录，必须从A开始','day':'今日','week':'近七天','long':'近九十天'}[out['span']]+'\n'+facts)

def compose(out,generate):
    """Extractive summary plus a bounded, generative follow-up. No arbitrary claims or model numbers."""
    if not out['facts'] or out['alert']:return out
    out['engine']='本机统计 · AI 暂不可用'
    if not WRITER.acquire(False):
        out['engine']='本机统计 · 模型忙，请稍后重试'
        return out
    try:
        result=generate(None,prompt(out))
        ids=result['pick']
        valid={f['id'] for f in out['facts']}
        if not isinstance(ids,list) or not 1<=len(ids)<=3 or not all(isinstance(i,str) and i in valid for i in ids):return out
        picks=list(dict.fromkeys(ids))
        essential=[f['id'] for f in out['facts'] if f['label'] in ('本次','此前 7 天','再往前 83 天')]
        if out['span']=='now':picks=list(dict.fromkeys(essential+picks+out['focus']))[:3]
        elif len(picks)<min(2,len(valid)):return out
        elif any(f['label']=='精力' for f in out['facts']) and any(f['label']=='对照' for f in out['facts']):
            picks=list(dict.fromkeys(['A','B']+picks))[:3]
        ask=result.get('ask')
        if not out['fixed'] and ask in questions(out):
            out['question']=ask
            out['mode']='curated'
        elif (not out['fixed'] and isinstance(ask,str) and len(ask)<=36 and
                re.fullmatch(r'(?:你|您)?(?:想不想|愿不愿意|愿意|想|可以|要不要|要|是否愿意)(?:再|多)?'
                             r'(?:补充|记录|写下|说说|回顾|记下|回忆|描述|分享)(?:一下|一点|一句|一些)?'
                             r'(?:你|您|自己)?(?:当时|那时|这段时间|今天|最近|这周|这几天)?的?'
                             r'(?:精力|感受|感觉|精力感受|精力状态|精力情况|心情|个人感受)(?:吗|呢|么)?[?？]',ask)):
            out['question']=ask
            out['mode']='written'
        else:out['mode']='selected'
        out['focus']=picks
        out['engine']='Qwen3-VL 2B · 本机'
    except Exception as exc:
        print('Report unavailable:',type(exc).__name__,flush=True)
    finally:WRITER.release()
    return out
