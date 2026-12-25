import tempfile
from pathlib import Path
from datetime import timedelta
from unittest.mock import patch
import unittest
from fastapi.testclient import TestClient
import agent, app, vision

class Workflow(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        override=patch.object(app,'DATA',Path(tmp.name))
        override.start()
        self.addCleanup(override.stop)
        self.client=TestClient(app.app,headers={'x-glass':'personal'})
        self.t=agent.now()
    def payload(self,k='bp',**changes):
        p=dict(kind=k,confirmed=True,at=self.t.isoformat(),source='manual',remind=True,
              data={'sys':'124','dia':'78','unit':'mmHg'})
        p.update(changes)
        return p
    def post(self,url,p,status=200):
        r=self.client.post('/api/'+url,json=p)
        self.assertEqual(r.status_code,status,r.text)
        return r.json()
    def state(self):
        return self.client.get('/api/state').json()
    def test_access(self):
        self.assertEqual(TestClient(app.app).get('/api/state').status_code,403)
        self.assertEqual(self.client.get('/api/state',headers={'origin':'http://other.test'}).status_code,403)
        self.assertEqual(self.client.get('/api/state',headers={'host':'other.test'}).status_code,403)
        self.assertEqual(self.client.get('/local/personal.sqlite3').status_code,404)
        self.assertEqual(self.client.get('/').status_code,200)
    def test_candidates_not_saved(self):
        for kind,expected in [('bp',{'sys':'124','dia':'78','pulse':'69'}),('glucose',{'value':'5.6','unit':'mmol/L'})]:
            b=(app.ROOT/'static'/(kind+'.png')).read_bytes()
            r=self.client.post('/api/photo?kind='+kind,content=b)
            self.assertEqual(r.json()['data'],expected)
        self.assertEqual(self.state()['total'],0)
        self.assertEqual(self.client.post('/api/photo?kind=meal',content=b'foo').status_code,422)
        self.assertFalse(list(app.DATA.glob('*.png')))
    def test_consent(self):
        self.post('confirm',self.payload(confirmed=False),422)
        self.post('confirm',self.payload(source='sample'),422)
        self.post('confirm',self.payload(at=(self.t+timedelta(days=1)).isoformat()),422)
        self.post('confirm',self.payload(data=dict(sys=82,dia=130,unit='mmHg')),422)
        self.post('confirm',self.payload(data=dict(sys=119,dia=70,unit='kPa')),422)
        self.post('confirm',self.payload('glucose',data=dict(value='5.9')),422)
        self.post('confirm',self.payload('med',data=dict(name='标签')),422)
        self.assertEqual(self.state()['total'],0)
    def test_followup_and_isolation(self):
        self.client.headers['x-glass']='demo'
        p=self.payload('meal',data=dict(foods='米饭、西兰花、鸡肉'),source='sample')
        e=self.post('confirm',p)['event']
        self.assertEqual(len(e['groups']),3)
        self.assertIn('待确认',e['title'])
        self.post('confirm',p,422)
        reply=dict(id=e['id'],rev=e['rev'],rating='later',portion='半碗饭',outcome='记录完整了')
        first=self.post('feedback',reply)
        self.assertEqual(first['plan']['minutes'],30)
        self.post('feedback',reply,422)
        self.assertEqual(self.state()['pending'],0)
        self.assertIn('半碗饭',self.post('ask',{'q':'今天吃了什么'})['items'][0]['title'])
        self.client.headers['x-glass']='personal'
        self.assertEqual(self.state()['total'],0)
        self.assertEqual(self.state()['plans']['meal']['minutes'],20)
        self.assertEqual(self.client.get('/api/export').json()['events'],[])
    def test_high_bp_low_glucose_no_nudge(self):
        for kind,d in [('bp',dict(sys=181,dia=98,unit='mmHg')),('bp',dict(sys=177,dia=121,unit='mmHg')),
                        ('glucose',dict(value=69,unit='mg/dL')),('glucose',dict(value='3.8',unit='mmol/L')),
                        ('glucose',dict(value='LO')),('glucose',dict(value='HI')),('note',dict(text='突发言语不清'))]:
            r=self.post('confirm',self.payload(kind,data=d))['event']
            self.assertTrue(r['alert'])
            self.assertIsNone(r['due'])
        self.assertEqual(self.state()['pending'],0)
        self.assertIn('急救',self.post('ask',{'q':'突然单侧无力'})['answer'])
    def test_correct_delete(self):
        e=self.post('confirm',self.payload())['event']
        r={'id':e['id'],'rev':1}
        self.post('feedback',dict(r,rating='later'))
        self.assertEqual(self.state()['plans']['bp']['minutes'],15)
        self.post('remove',r,422)
        e=self.post('confirm',self.payload(**dict(r,rev=2),data=dict(sys=119,dia=78,unit='mmHg')))['event']
        self.assertFalse(e['rating'])
        self.assertEqual(self.state()['plans']['bp']['minutes'],5)
        self.assertTrue(e['title'].startswith('119'))
        self.post('remove',dict(r,rev=e['rev']))
        self.assertEqual(self.state()['total'],0)
        self.assertEqual(self.post('ask',{'q':'最近血压'})['items'],[])
    def test_relations_and_history(self):
        for i,(u,v,rel,expect) in enumerate([('mmol/L','5.8','餐前',False),('mg/dL','100','餐前',False),('mmol/L','5.8','餐后',False),('mmol/L','5.6','餐前',True)]):
            item=self.payload('glucose',data=dict(unit=u,value=v,relation=rel),at=(self.t-timedelta(days=5-i)).isoformat())
            e=self.post('confirm',item)['event']
            self.assertEqual('previous' in e,expect)
            self.assertFalse(e['due'])
    def test_signals_by_device(self):
        for i in range(12):
            p=self.payload('signal',device='a' if i<11 else 'b',source='browser',
                data=dict(reaction_ms=[300+i if i<10 else 750]*5,context='quiet'),
                at=(self.t-timedelta(hours=12-i)).isoformat())
            e=self.post('confirm',p)['event']
            self.assertEqual(i==10,e['comparison']['changed'])
            self.assertEqual(i==10,bool(e['due']))
            self.assertNotIn('reaction_ms',e['data'])
    def test_glasses_feedback_without_writes(self):
        for scene in ('quiet','noisy','usual'):
            report=self.post('replay',dict(scene=scene,rating='later'))
            self.assertEqual(scene=='quiet',report['comparison']['changed'])
            self.assertEqual(report['delay'],20 if scene=='quiet' else 10)
        self.assertEqual(self.state()['total'],0)
    def test_bounded_recall(self):
        for i in range(7): self.post('confirm',self.payload('note',data=dict(text='信息'+str(i))))
        self.assertEqual(len(self.post('ask',{'q':'最近随记'})['items']),5)
        self.assertIn('药师',self.post('ask',{'q':'要补服多少药'})['answer'])
    def test_med_no_auto(self):
        e=self.post('confirm',self.payload('med',data=dict(name='样品',status='仅看到包装')))['event']
        self.post('feedback',dict(id=e['id'],rev=1,rating='skip',status='已服用'))
        self.assertEqual(self.state()['events'][0]['data']['status'],'仅看到包装')
    def test_med_query_doesnt_mix(self):
        for name,st in [('药品甲','已服用'),('药品乙','仅看到包装')]:
            self.post('confirm',self.payload('med',data=dict(name=name,status=st)))
        self.post('confirm',self.payload('meal',data=dict(foods='米饭')))
        self.assertEqual(self.post('ask',{'q':'上次吃药'})['items'][0]['title'],'药品甲 · 已服用')
        self.assertEqual(self.post('ask',{'q':'上次吃了药品乙吗'})['items'],[])
        self.assertEqual(self.post('ask',{'q':'上次吃了别的药吗'})['items'],[])

class VisionRules(unittest.TestCase):
    def test_blocked_no_model(self):
        blob=(app.ROOT/'static'/'glucose.png').read_bytes()
        for rows in [['MEM','88 mg/dL'],['E1','50'],['SYS 110','DIA 88'],['AVG'],['M01'],['5.6'],['5.6','4.8','mmol/L'],['56 mmol/L']]:
            with patch.object(vision,'ocr_rows',return_value=rows),patch.object(vision,'generate') as model:
                result=vision.analyze('glucose',blob)
                self.assertNotIn('value',result['data'])
                self.assertIn(result['data'].get('unit',''),('','mmol/L','mg/dL'))
                if rows==['56 mmol/L']:
                    self.assertEqual(result['data'],{'unit':'mmol/L'})
                model.assert_not_called()
    def test_no_guess(self):
        for rows in [['5.6'],['56 mmol/L'],['6.3','5.7','mmol/L'],['5.2 mmol/L','mg/dL'],['E-2','98 mg/dL']]:
            self.assertNotIn('value',vision.parse_meter('glucose',rows)[0])
        self.assertEqual(vision.parse_meter('glucose',['HI'])[0]['value'],'HI')
        for rows in [['78','128','60'],['SYS 111','SYS 112','DIA 74'],['SYS 80','DIA 120']]:
            self.assertFalse(vision.parse_meter('bp',rows)[0])
    def test_disagreement(self):
        with patch.object(vision,'generate',return_value=dict(value='5.7',unit='mmol/L')):
            self.assertFalse(vision.meter_candidates(None,'glucose',[],{'unit':'mg/dL'}))
        with patch.object(vision,'generate',return_value={'sys':'133','dia':'85'}):
            self.assertFalse(vision.meter_candidates(None,'bp',['SYS 139','DIA 85'],{}))
    def test_food_rejection(self):
        with patch.object(vision,'generate',return_value={'foods':['鸡肉','糖','酱油','<img>','鸡肉']}):
            self.assertEqual(vision.food(None),['鸡肉'])

