"""Deterministic, inspectable coaching. Observations are never prescriptions."""
from datetime import datetime, timedelta, timezone
import re
import signals

ZONE=timezone(timedelta(hours=8))
NAMES={'bp':'血压','glucose':'血糖','meal':'餐食','med':'用药','note':'随记','signal':'短测'}
UNITS=('mg/dL','mmol/L')
REL=('未标注','空腹','餐前','餐后','其他')
STATUS=('仅看到包装','已服用','未服用','不确定')
EMERGENCY='若突发言语不清、单侧无力、胸痛、气促或意识异常，请立即联系当地急救。不要等应用或复测。'
PROMPT={
    'bp':'如果做了第二次测量，请另记一次。两次记录均可保留。',
    'glucose':'这次和吃饭的时间关系记对了吗？需要时补上餐前、餐后或空腹。',
    'meal':'这顿实际吃了多少？请补上剩余、饮料或酱料。',
    'med':'请核对记录与实际服用情况。拿不准时先咨询药师，不要据此补服。',
    'note':'现在感觉怎么样？可以留下一句近况。',
    'signal':'刚才的环境和感受如何？可以记下疲劳、分心或其他情况。'}
DEFAULT={'bp':5,'glucose':10,'meal':20,'med':10,'note':30,'signal':10}

def now():return datetime.now(ZONE).replace(microsecond=0)
def clean(s,limit=150,required=False):
    if not isinstance(s,str) or len(s)>limit or (required and not s.strip()):
        raise ValueError(f'请填写有效文字，最多 {limit} 个字。')
    return s.strip()

def option(s,choices):
    if s not in choices:raise ValueError('请核对所选类别或单位。')
    return s

def numeric(v,decimal=False):
    s=str(v).strip()
    if not re.fullmatch(r'\d{1,3}(?:\.\d{1,2})?' if decimal else r'\d{1,3}',s) or float(s)<=0:
        raise ValueError('请核实原仪表读数，输入正数。')
    return s

ENERGY=('偏低','一般','充沛')

def normalize(kind,p):
    info=_normalize(kind,p)
    if kind!='signal' and p.get('energy'):
        info['energy']=option(p['energy'],ENERGY)
    return info

def _normalize(kind,p):
    if not isinstance(p,dict):raise ValueError('记录格式不正确。')
    if kind=='bp':
        sys,dia=numeric(p.get('sys')),numeric(p.get('dia'))
        if int(sys)<=int(dia):raise ValueError('收缩压不高于舒张压，请核对显示及上下行。')
        return dict(sys=sys,dia=dia,pulse=numeric(p['pulse']) if p.get('pulse') not in (None,'') else '',unit=option(p.get('unit'),['mmHg']))
    if kind=='glucose':
        val=str(p.get('value','')).strip().upper()
        flag=val in ('HI','LO')
        return dict(value=val if flag else numeric(val,True),unit='' if flag else option(p.get('unit'),UNITS),
                    relation=option(p.get('relation') or '未标注',REL))
    if kind=='meal':
        foods=clean(p.get('foods'),180,True)
        return dict(foods=foods,portion=clean(p.get('portion',''),100))
    if kind=='med':return dict(name=clean(p.get('name'),80,True),status=option(p.get('status'),STATUS))
    if kind=='note':return dict(text=clean(p.get('text'),400,True))
    if kind=='signal':return signals.summarize(p)
    raise ValueError('记录类别无效。')

def describe(k,p):
    if k=='bp':return f"{p['sys']} / {p['dia']} mmHg" + (f" · 脉搏 {p['pulse']} 次/分" if p.get('pulse') else '')
    if k=='glucose':return f"{p['value']} {p['unit']} · {p['relation']}"
    if k=='med':return f"{p['name']} · {p['status']}"
    if k=='meal':return p['foods']+' · '+(p['portion'] or '实际摄入待确认')
    if k=='signal':return f"反应 {p['reaction']} ms" + (f" · 静音占比 {p['pause']:.0%}" if p['pause'] is not None else '') + (' · 有干扰' if p['context']=='noisy' else ' · 安静')
    return p['text']

def attention(k,p):
    if k=='bp' and (int(p['sys'])>180 or int(p['dia'])>120):
        return '如为当前读数，伴胸痛、气促、无力、视力或言语变化等请立即联系急救。非孕成年人无上述症状时，至少隔 1 分钟复测，仍很高请立即联系医护。孕期或儿童请立即寻求专业帮助。'
    if k=='glucose':
        if p['value'] in ('HI','LO'):
            return '若为当前显示，可能超出量程。立即按仪器说明和个人医嘱处理并联系医护，严重不适立即呼救。'
        if float(p['value']) < (70 if p['unit']=='mg/dL' else 3.9):
            return '若为当前血糖，读数偏低。立即按个人低血糖处理方案行动并及时求助。意识异常、抽搐或无法自理请立即联系急救。'
    if k=='note' and re.search('言语不清|说不清话|单侧无力|半边无力|口角歪|胸痛|呼吸困难|喘不过气|意识不清|昏厥|抽搐',p['text']):return EMERGENCY
    return ''

def groups(foods):
    patterns=[('谷物和薯类','饭|面|粥|米|馒头|饼|粉|土豆|薯|麦|玉米|包子|面包'),
              ('肉蛋奶和豆类','鸡|肉|牛|鱼|虾|豆|奶|蛋|鸭|羊|猪|蟹'),
              ('蔬果','菜|西兰花|萝卜|番茄|瓜|果|苹果|橙|蕉|柿|梨|莓|葡萄|生菜|茄子|菠菜|白菜|芹|笋|椒|菇|菌'),
              ('饮品','咖啡|茶|果汁|饮料|汽水|可乐|豆浆|水')]
    return [label for label,pattern in patterns if re.search(pattern,foods)]

def plan(k,events):
    recent=[e for e in events if e['kind']==k and e['rating']][:8]
    n_late=sum(e['rating']=='later' for e in recent)
    n_help=sum(e['rating']=='helpful' for e in recent)
    minutes=min(120,DEFAULT[k]+10*max(0,n_late-n_help))
    return dict(minutes=minutes,helpful=n_help,later=n_late,base=DEFAULT[k])

def annotate(events):
    """Recompute personal comparisons after deletions. Input ordered newest first."""
    seen={}
    for e in reversed(events):
        k,p=e['kind'],e['data']
        e['title']=describe(k,p)
        e['alert']=attention(k,p)
        e['prompt']=PROMPT[k]
        if k=='signal':
            seq=seen.setdefault(('signal',e['device']),[])
            e['comparison']=signals.compare(p,seq)
            seq.append(p)
            if e['comparison']['changed']:e['prompt']=e['comparison']['message']
        if k=='meal':
            e['groups']=groups(p['foods'])
            if p['portion']:e['prompt']='这顿还有没记下的饮料、配料或剩余吗？'
        if k in ('bp','glucose') and p.get('value') not in ('HI','LO'):
            key=(k,p['unit'],p.get('relation'))
            if key in seen:
                last=seen[key]
                e['previous']=dict(title=last['title'],at=last['at'])
            seen[key]=e
    return events

def recall(q,events):
    q=clean(q,90,True)
    if attention('note',{'text':q}):return dict(answer=EMERGENCY,items=[])
    if re.search('服几|剂量|停药|换药|补服|加药|减药|诊断|治疗|得了什么',q):
        return dict(answer='只能回顾记录。诊断或用药调整请联系医生或药师。',items=[])
    cats={'bp':'血压|脉搏','glucose':'血糖','meal':'吃|餐|饮食|饭','med':'药','note':'随记|笔记|感受','signal':'反应|短测|停顿'}
    wanted=[k for k,v in cats.items() if re.search(v,q)]
    med_names={e['data']['name'] for e in events if e['kind']=='med' and e['data']['name'] in q}
    taken=bool(re.search('吃.*药|服用|服药|吃过|吃了.*吗',q)) and ('药' in q or bool(med_names))
    if '药' in q or med_names:wanted=['med']
    day=now().date()
    when=(day if '今天' in q else day-timedelta(days=1) if '昨天' in q else None)
    rows=[e for e in events if (not wanted or e['kind'] in wanted) and (not when or e['at'][:10]==str(when))]
    if med_names:rows=[e for e in rows if e['data']['name'] in med_names]
    if taken:
        generic=re.fullmatch(r'(上次|最近一次|最后一次|今天|昨天|我|什么时候|有没有|是否|几时|几点|是|了|吗|[?？\s]|吃药|服药|吃了药|吃过药|服用药物)+',q)
        if not generic and not med_names:
            return dict(answer='无法确定你指哪种药。请用记录中的完整药名查询，不能由此推断是否服过。',items=[])
        rows=[e for e in rows if e['data']['status']=='已服用']
    if not wanted and not re.search('今天|昨天|最近|全部|记录',q):
        rows=[e for e in rows if q.lower() in (e['title']+' '+e['outcome']).lower()]
    if re.search('上次|最近一次|最后一次',q):rows=rows[:1]
    items=[dict(id=e['id'],rev=e.get('rev',1),at=e['at'],type=NAMES[e['kind']],title=e['title'][:140],outcome=e['outcome'][:55]) for e in rows[:5]]
    return dict(answer=f'匹配 {len(rows)} 条，显示最近 {len(items)} 条。仅供回顾，未记录的情况未知。' if items else '没有匹配的已确认记录。',items=items)

