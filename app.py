"""Pip Doctor. Local journals with a separate review queue for built-in samples."""
import os
import sqlite3
import json
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

import agent as a
import vision
import simulator
import reflections
import showcase
import captures

ROOT=Path(__file__).resolve().parent
DATA=Path(os.environ.get('GLASS_DATA',ROOT/'local'))
PORT=int(os.environ.get('GLASS_PORT','8770'))
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')

@app.middleware('http')
async def boundary(req:Request,call_next):
    host=req.headers.get('host','')
    origin=req.headers.get('origin')
    if host.split(':')[0] not in ('127.0.0.1','localhost','testserver') or (origin and origin!='http://'+host):
        return JSONResponse({'error':'仅允许本机页面。'},403)
    if req.url.path.startswith('/api/'):
        if req.headers.get('x-glass') not in ('personal','demo','showcase'):
            return JSONResponse({'error':'缺少本地工作区标记。'},403)
        req.state.space=req.headers['x-glass']
        if req.method=='POST':
            cap=10*1024*1024 if req.url.path=='/api/photo' else 16384
            length=req.headers.get('content-length','')
            if not length.isdigit() or len(length)>10 or int(length)>cap:
                return JSONResponse({'error':'上传过大，图片限制 10 MB。'},413)
    resp=await call_next(req)
    resp.headers.update({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        'Permissions-Policy':'camera=(), microphone=(self), geolocation=()','Referrer-Policy':'no-referrer'})
    return resp

@app.exception_handler(ValueError)
async def bad(req,exc):return JSONResponse({'error':str(exc)[:180]},422)

@contextmanager
def db(req,write=False):
    DATA.mkdir(exist_ok=True,parents=True)
    conn=sqlite3.connect(DATA/(req.state.space+'.sqlite3'),timeout=6)
    conn.row_factory=sqlite3.Row
    try:
        conn.execute('PRAGMA secure_delete=ON')
        conn.execute('''CREATE TABLE IF NOT EXISTS events (
            id TEXT PRIMARY KEY,kind TEXT NOT NULL,at TEXT NOT NULL,created TEXT NOT NULL,
            source TEXT NOT NULL, device TEXT, data TEXT NOT NULL, due TEXT,
            rating TEXT NOT NULL DEFAULT '', outcome TEXT NOT NULL DEFAULT '', edited TEXT, rev INTEGER DEFAULT 1)''')
        conn.execute('CREATE INDEX IF NOT EXISTS event_time ON events(at)')
        if req.state.space=='showcase':
            showcase.ensure(conn,a.now())
        if write:conn.execute('BEGIN IMMEDIATE')
        yield conn
        conn.commit()
    finally:conn.close()

def read(conn,since=None,until=None):
    rows=[]
    clause=' WHERE at BETWEEN ? AND ?' if since else ''
    for obj in conn.execute('SELECT * FROM events'+clause+' ORDER BY at DESC, rowid DESC',
                            (since,until) if since else ()):
        e=dict(obj)
        e['data']=json.loads(e['data'])
        rows.append(e)
    return rows

def lookup(conn,p):
    row=conn.execute('select * from events where id=?',(a.clean(p.get('id'),50,True),)).fetchone()
    if not row or row['rev']!=p.get('rev'):raise ValueError('记录已更新或已删除，请刷新。')
    return dict(row)

def measured(s):
    try:t=datetime.fromisoformat(s)
    except (ValueError,TypeError):raise ValueError('请确认实际发生时间。') from None
    if t.tzinfo is None:t=t.replace(tzinfo=a.ZONE)
    if t>a.now()+timedelta(minutes=2) or t.year<1900:raise ValueError('不能预先记入未来的健康事件。')
    return t.astimezone(a.ZONE).replace(microsecond=0)

@app.get('/')
def index():return FileResponse(ROOT/'static/index.html')

@app.get('/api/health')
def health():return {'app':'glass1-memory','food':vision.food_ready()}

@app.post('/api/replay')
def replay(p:dict):
    return simulator.replay(p.get('scene'),p.get('rating',''))

@app.get('/sample/{name}')
def sample(name:str):
    if name not in ('pressure','sugar'):raise ValueError('样图不存在。')
    return FileResponse(ROOT/'examples'/(name+'.jpg'))

@app.get('/api/state')
def state(req:Request,offset:int=0):
    with db(req) as c:events=a.annotate(read(c))
    dt=a.now()
    tasks=sorted([e for e in events if e['due']],key=lambda e:e['due'])
    offset=max(0,offset)
    return dict(now=dt.isoformat(),scope=req.state.space,events=events[offset:offset+25],total=len(events),
        latest=dict(id=events[0]['id'],at=events[0]['at']) if events else None,
        refresh_at=showcase.next_entry(dt) if req.state.space=='showcase' else None,
        today=sum(e['at'][:10]==str(dt.date()) for e in events),pending=len(tasks),next=tasks[0] if tasks else None,
        feedback=sum(bool(e['rating']) for e in events),plans={k:a.plan(k,events) for k in a.NAMES},
        food=vision.food_ready())

@app.get('/api/week')
def calendar_week(req:Request,start:str):
    try:
        begin=datetime.strptime(start,'%Y-%m-%d').date()
        end=begin+timedelta(days=7)
    except (ValueError,OverflowError):
        raise ValueError('请确认实际发生时间。') from None
    with db(req) as c:
        # One bounded read instead of paging through every newer record.
        rows=read(c,begin.isoformat(),end.isoformat())
    return dict(scope=req.state.space,events=a.annotate(rows))

@app.post('/api/photo')
async def photo(req:Request,kind:str,field:str=''):
    blob=await req.body()
    if len(blob)>10*1024*1024:raise ValueError('图片超过 10 MB。')
    result=await run_in_threadpool(vision.analyze,kind,blob,field)
    if not field:
        dt=a.now()
        with db(req) as c:
            rows=read(c,str(dt.date()-timedelta(days=90)),dt.isoformat())
        result['context']=reflections.immediate(rows,kind,dt)
    return result

def brief_window(req,p,span,clock):
    sample=p.get('sample') is True
    anchor=None
    end=clock
    if sample:
        rows=reflections.example(clock)
    else:
        with db(req) as c:
            c.execute('BEGIN')
            if span=='now' and p.get('id'):
                anchor=lookup(c,p)
            elif span=='now':
                last=c.execute('SELECT * FROM events WHERE at<=? ORDER BY at DESC, rowid DESC LIMIT 1',
                               (clock.isoformat(),)).fetchone()
                if last:anchor=dict(last)
            if anchor:end=datetime.fromisoformat(anchor['at'])
            back={'now':90,'day':7,'week':13,'long':179}[span]
            rows=read(c,str(end.date()-timedelta(days=back)),end.isoformat())
            # Same-minute entries are ordered by creation. Don't use later entries in a replay.
            if anchor:rows=rows[next(i for i,e in enumerate(rows) if e['id']==anchor['id']):]
    focus=rows[0] if span=='now' and rows else None
    return rows,end,focus

@app.post('/api/brief')
def brief(req:Request,p:dict):
    span=a.option(p.get('span'),tuple(reflections.SPANS))
    clock=a.now()
    rows,end,focus=brief_window(req,p,span,clock)
    out=reflections.make(rows,span,end,focus)
    out['sample']=p.get('sample') is True
    if p.get('generate') is True and out['facts'] and not out['alert']:
        reflections.compose(out,vision.generate)
        if not out['sample']:
            fresh,_,_=brief_window(req,p,span,clock)
            if rows!=fresh or clock.date()!=a.now().date():
                raise ValueError('回顾期间记录或日期有变化，请重新查看。')
    return out

@app.post('/api/preview')
def preview(p:dict):
    k=p.get('kind')
    info=a.normalize(k,p.get('data'))
    return {'alert':a.attention(k,info),'title':a.describe(k,info),'groups':a.groups(info['foods']) if k=='meal' else []}

@app.get('/api/captures')
def pending_captures(req:Request):
    captures.check_space(req.state.space)
    with db(req,True) as c:
        return {'scope':req.state.space,'items':captures.pending(c)}

@app.post('/api/captures')
def save_capture(req:Request,p:dict):
    captures.check_space(req.state.space)
    with db(req,True) as c:
        return {'item':captures.save(c,p)}

@app.post('/api/captures/discard')
def discard_capture(req:Request,p:dict):
    captures.check_space(req.state.space)
    with db(req,True) as c:
        captures.discard(c,p)
    return {'ok':True}

@app.post('/api/confirm')
def confirm(req:Request,p:dict):
    if p.get('confirmed') is not True:raise ValueError('请先核对数据并确认归属。')
    identity=None
    if 'capture_id' in p:
        captures.check_space(req.state.space)
        identity=captures.review(p)
    kind=a.option(p.get('kind'),list(a.NAMES))
    sources=['manual','rapidocr','seven','qwen','browser','rokid-sim','sample','clip']
    if req.state.space=='showcase':
        sources+=['glass-photo','glass-voice','phone']
    source=a.option(p.get('source'),sources)
    if source in ('sample','rokid-sim') and req.state.space!='demo':raise ValueError('请切换到演练空间。')
    device=a.clean(p.get('device','browser'),64,True) if kind=='signal' else ''
    if not p.get('id') and source in ('glass-photo','glass-voice','phone'):
        if source!='glass-photo' or kind not in ('bp','glucose','meal') or p.get('device')!='demo:'+kind:
            raise ValueError('请核对所选类别或单位。')
        device='demo:'+kind
    if kind=='signal' and source not in ('browser','rokid-sim'):raise ValueError('短测来源有误。')
    at=measured(identity[2] if identity else p.get('at'))
    data=a.normalize(kind,p.get('data'))
    alert=a.attention(kind,data)
    dt=a.now()
    with db(req,True) as c:
        # A duplicate or failed insert rolls back the queue change as well.
        if identity:captures.consume(c,identity)
        edit=lookup(c,p) if p.get('id') else None
        if edit and (kind!=edit['kind'] or kind=='signal'):raise ValueError('短测或类别不能覆盖，请撤销后新建。')
        events=[e for e in read(c) if not edit or e['id']!=edit['id']]
        if any(e['kind']==kind and e['at']==at.isoformat() and e['data']==data for e in events):
            raise ValueError('这条记录已存在，请核对时间。')
        delay=a.plan(kind,events)['minutes']
        recent=dt-at<timedelta(hours=4)
        due=None
        if recent and not alert and p.get('remind') is True:
            due=(dt+(timedelta(seconds=8) if req.state.space=='demo' else timedelta(minutes=delay))).isoformat()
        raw=json.dumps(data,ensure_ascii=False)
        if edit:
            uid=edit['id']
            c.execute("""UPDATE events SET data=?, at=?,edited=?,rev=rev+1, due=?,rating='',outcome='' WHERE id=?""",
                      (raw,at.isoformat(),dt.isoformat(),due,uid))
        else:
            uid=uuid.uuid4().hex
            c.execute('INSERT INTO events(id,kind,at,created,source,device,data,due) VALUES(?,?,?,?,?,?,?,?)',
                      (uid,kind,at.isoformat(),dt.isoformat(),source,device,raw,due))
        event=next(e for e in a.annotate(read(c)) if e['id']==uid)
        if kind=='signal' and due and not event['comparison']['changed']:
            c.execute('UPDATE events SET due=NULL WHERE id=?',(uid,))
            event['due']=None
    return {'event':event,'delay':delay,'reason':'优先查看安全提示，未安排普通提醒。' if alert else
            '历史补录不安排即时回访。' if not recent else ''}

@app.post('/api/feedback')
def feedback(req:Request,p:dict):
    rating=a.option(p.get('rating'),('helpful','later','skip','update'))
    outcome=a.clean(p.get('outcome',''),120)
    with db(req,True) as c:
        e=lookup(c,p)
        if not e['due'] or e['rating']:raise ValueError('这条回访已结束。')
        kind=e['kind']
        raw=json.loads(e['data'])
        if kind=='meal' and p.get('portion') and rating!='skip':
            raw['portion']=a.clean(p['portion'],100,True)
        if kind=='med' and p.get('status') and rating!='skip':
            raw['status']=a.option(p['status'],a.STATUS)
        if kind=='glucose' and p.get('relation') and rating!='skip':
            raw['relation']=a.option(p['relation'],a.REL)
        if rating=='skip':outcome=''
        if rating=='update':
            # Answering Pip does not imply a vote on the timing of a prompt.
            if not outcome and not p.get({'meal':'portion','med':'status','glucose':'relation'}.get(kind)):
                raise ValueError('请先补充内容，或选择跳过。')
            rating=''
        c.execute("UPDATE events SET rating=?,outcome=?,due=NULL,rev=rev+1,data=?,edited=? WHERE id=?",
            (rating,outcome,json.dumps(raw,ensure_ascii=False),a.now().isoformat(),e['id']))
        schedule=a.plan(kind,read(c))
    return dict(plan=schedule,alert=a.attention('note',{'text':outcome}))

@app.post('/api/remove')
def remove(req:Request,p:dict):
    with db(req,True) as c:
        e=lookup(c,p)
        c.execute('DELETE FROM events WHERE id=?',(e['id'],))
    return {'removed':True}

@app.post('/api/ask')
def ask(req:Request,p:dict):
    with db(req) as c:return a.recall(p.get('q'),a.annotate(read(c)))

@app.get('/api/export')
def export(req:Request):
    with db(req) as c:return {'space':req.state.space,'tz':'+08:00','events':read(c)}

if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='127.0.0.1',port=PORT,access_log=False,log_level='warning')

