"""Use fresh temporary databases. Never open a user's diary in these tests."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import agent
import app
import showcase


class Showcase(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        data = patch.object(app, 'DATA', Path(tmp.name))
        data.start()
        self.addCleanup(data.stop)
        self.clock = datetime(2026, 12, 25, 16, 0, tzinfo=agent.ZONE)
        clock = patch.object(agent, 'now', side_effect=lambda: self.clock)
        clock.start()
        self.addCleanup(clock.stop)
        self.client = TestClient(app.app, headers={'x-glass': 'showcase'})
        self.addCleanup(self.client.close)

    def entries(self):
        result = self.client.get('/api/export')
        self.assertEqual(result.status_code, 200)
        return result.json()['events']

    def test_only_fictional_data_and_three_sources_match_photos(self):
        rows = agent.annotate(self.entries())
        self.assertTrue(400 < len(rows) < 620)
        self.assertEqual(len(rows), len({e['id'] for e in rows}))
        self.assertFalse(any(e['alert'] for e in rows))
        self.assertEqual({e['source'] for e in rows}, {'glass-photo', 'glass-voice', 'phone', 'browser'})
        self.assertTrue(all(e['at'] <= self.clock.isoformat() for e in rows))
        today = [e for e in rows if e['at'][:10] == '2026-12-25']
        self.assertEqual({e['kind'] for e in today}, {'meal', 'med', 'note', 'bp', 'glucose'})
        self.assertEqual(sum(bool(e['due']) for e in rows), 1)
        images = {e['device']: e['data'] for e in today if e['device']}
        self.assertEqual(images['demo:bp'], dict(sys='124', dia='78', pulse='69', unit='mmHg'))
        self.assertEqual(images['demo:glucose'], dict(value='5.6', unit='mmol/L', relation='餐前'))
        self.assertEqual(images['demo:meal']['portion'], '')
        self.assertEqual(images['demo:meal']['foods'], 'Rice, chicken and broccoli')
        self.assertEqual(self.client.get('/api/state').json()['today'], 6)
        for span in ('day', 'week', 'long'):
            out = self.client.post('/api/brief', json={'span': span}).json()
            self.assertTrue(out['facts'])
            self.assertFalse(out['alert'])
            self.assertGreater(out['previous'], 0)
            if span == 'long':
                self.assertTrue(70 <= out['coverage'] < 90)
                self.assertGreater(out['coverage'], out['previous'])
                self.assertGreater(len(set(d['energy'] for d in out['series'] if d['energy'])), 1)

    def test_edits_feedback_and_deletions_survive_reloads(self):
        rows = self.entries()
        self.assertEqual(rows, self.entries())
        note, meal, med = rows[:3]
        edit = dict(id=note['id'], rev=note['rev'], source=note['source'], kind='note',
                    at=note['at'], confirmed=True, data={'text':'Changed by the viewer'})
        self.assertEqual(self.client.post('/api/confirm', json=edit).status_code, 200)
        reply = dict(id=meal['id'], rev=meal['rev'], rating='helpful', portion='Half')
        self.assertEqual(self.client.post('/api/feedback', json=reply).status_code, 200)
        remove = dict(id=med['id'], rev=med['rev'])
        self.assertEqual(self.client.post('/api/remove', json=remove).status_code, 200)
        for delta in (0, 1, 5):
            self.clock += timedelta(days=delta)
            by_id = {e['id']:e for e in self.entries()}
            self.assertNotIn(med['id'], by_id)
            self.assertEqual(by_id[meal['id']]['data']['portion'], 'Half')
            self.assertEqual(by_id[note['id']]['data']['text'], 'Changed by the viewer')
            self.assertEqual(sum(bool(e['due']) for e in by_id.values()), int(delta != 0))

    def test_overnight_cursor_without_future_entries(self):
        self.clock = self.clock.replace(hour=0)
        for h, minute, count in ((0, 0, 0), (7, 9, 1), (8, 8, 4), (14, 17, 6), (23, 50, 7)):
            self.clock = self.clock.replace(hour=h, minute=minute)
            rows = self.entries()
            self.assertTrue(all(e['at'] <= self.clock.isoformat() for e in rows))
            self.assertEqual(sum(e['at'][:10] == '2026-12-25' for e in rows), count)
        self.clock += timedelta(minutes=10)
        self.assertFalse(any(e['due'] for e in self.entries()))
        self.clock += timedelta(hours=16)
        self.assertEqual(sum(bool(e['due']) for e in self.entries()), 1)

    def test_personal_and_demo_are_never_seeded(self):
        self.entries()
        for space in ('personal', 'demo'):
            req = SimpleNamespace(state=SimpleNamespace(space=space))
            with app.db(req) as c:
                with self.assertRaises(ValueError):
                    showcase.ensure(c, self.clock)
                self.assertEqual(c.execute('SELECT count(*) FROM events').fetchone()[0], 0)
                self.assertIsNone(c.execute("SELECT 1 FROM sqlite_master WHERE name='story_cursor'").fetchone())

    def test_replay_and_calendar_respect_the_selected_diary(self):
        p = dict(kind='glucose', at=self.clock.isoformat(), source='glass-photo',
                 device='demo:glucose', confirmed=True,
                 data=dict(value='5.6', unit='mmol/L', relation='餐前'))
        url = '/api/week?start=2026-12-21'
        for space in ('personal', 'demo'):
            headers = {'x-glass': space}
            self.assertEqual(self.client.post('/api/confirm', json=p, headers=headers).status_code, 422)
            self.assertEqual(self.client.get(url, headers=headers).json()['events'], [])
        event = self.client.post('/api/confirm', json=p).json()['event']
        self.assertEqual(event['device'], p['device'])
        self.assertEqual(event['source'], p['source'])
        self.assertEqual(self.client.post('/api/confirm', json=p).status_code, 422)
        week = self.client.get(url).json()['events']
        self.assertEqual(sum(row['id'] == event['id'] for row in week), 1)
        self.assertTrue(all('2026-12-21' <= row['at'] <= self.clock.isoformat() for row in week))
        earlier = self.client.get('/api/week?start=2026-12-14').json()['events']
        self.assertTrue(earlier and all('2026-12-14' <= row['at'] < '2026-12-21' for row in earlier))
        self.assertEqual(self.client.get('/api/week?start=bad').status_code, 422)

    def test_concurrent_initial_reads(self):
        req = SimpleNamespace(state=SimpleNamespace(space='showcase'))
        def counts(_):
            with app.db(req) as c:
                return c.execute('SELECT count(*) FROM events').fetchone()[0]
        with ThreadPoolExecutor(5) as pool:
            loads = list(pool.map(counts, range(8)))
        self.assertEqual(set(loads), {len(self.entries())})

    def test_reply_is_not_a_vote_or_a_second_meal(self):
        state = self.client.get('/api/state').json()
        meal = state['next']
        request = {'id':meal['id'], 'rev':meal['rev'], 'rating':'update'}
        self.assertEqual(self.client.post('/api/feedback', json=request).status_code, 422)
        reply = dict(request, portion='Half')
        self.assertEqual(self.client.post('/api/feedback', json=reply).status_code, 200)
        self.assertEqual(self.client.post('/api/feedback', json=reply).status_code, 422)
        after = self.client.get('/api/state').json()
        self.assertEqual(after['plans'],state['plans'])
        self.assertEqual(after['total'],state['total'])
        self.assertEqual(after['feedback'],state['feedback'])
        self.assertEqual(after['pending'],0)
        item = self.client.post('/api/ask', json={'q':'今天吃了什么'}).json()['items'][0]
        self.assertEqual(item['id'], meal['id'])
        self.assertEqual(item['rev'], meal['rev']+1)
        self.assertIn('Half', item['title'])

    def test_next_sample_only_in_showcase(self):
        self.clock = self.clock.replace(hour=6, minute=0)
        first = self.client.get('/api/state').json()
        self.assertEqual(first['today'],0)
        self.assertEqual(first['latest']['at'][:10],'2026-12-24')
        self.assertEqual(first['refresh_at'],'2026-12-25T07:09:00+08:00')
        self.clock = datetime.fromisoformat(first['refresh_at'])
        self.assertEqual(self.client.get('/api/state').json()['today'],1)
        self.clock = self.clock.replace(hour=20)
        self.assertIsNone(self.client.get('/api/state').json()['refresh_at'])
        clean = self.client.get('/api/state', headers={'x-glass':'personal'}).json()
        self.assertIsNone(clean['latest'])
        self.assertIsNone(clean['refresh_at'])


if __name__ == '__main__':
    unittest.main()
