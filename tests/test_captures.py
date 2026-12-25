"""The queue and all three journals live in per-test temporary files."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

import agent
import app
import captures


class CaptureTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.now = datetime(2026, 12, 25, 17, 0, 0, tzinfo=agent.ZONE)
        for setting in (patch.object(app, 'DATA', self.folder),
                        patch.object(agent, 'now', side_effect=lambda: self.now)):
            setting.start()
            self.addCleanup(setting.stop)
        self.client = TestClient(app.app, headers={'x-glass': 'showcase'})
        self.addCleanup(self.client.close)
        self.draft = dict(capture_id=str(uuid4()), kind='meal', at=self.now.isoformat(),
                          data={'foods': 'Fictional salad'})

    def save(self, item=None, status=200):
        response = self.client.post('/api/captures', json=self.draft if item is None else item)
        self.assertEqual(response.status_code, status, response.text)
        if status == 200:
            return response.json()['item']

    def pending(self):
        result = self.client.get('/api/captures').json()
        self.assertEqual(result['scope'], 'showcase')
        return result['items']

    def confirmation(self, **changes):
        return {**self.draft, 'source': 'glass-photo', 'confirmed': True,
                'device': 'demo:meal', 'remind': False, **changes}

    def test_no_private_queue_or_cross_space_writes(self):
        self.save()
        key = {'capture_id': self.draft['capture_id']}
        for space in ('personal', 'demo'):
            headers = {'x-glass': space}
            self.assertEqual(self.client.get('/api/captures', headers=headers).status_code, 422)
            for route, body in [('captures', self.draft), ('captures/discard', key),
                                ('confirm', self.confirmation(source='manual', device=''))]:
                r = self.client.post('/api/' + route, headers=headers, json=body)
                self.assertEqual(r.status_code, 422)
            self.assertEqual(self.client.get('/api/export', headers=headers).json()['events'], [])
            conn = sqlite3.connect(self.folder / (space + '.sqlite3'))
            self.addCleanup(conn.close)
            self.assertFalse(conn.execute("SELECT name FROM sqlite_master WHERE name LIKE '%captures'").fetchall())
        self.assertEqual(self.pending(), [self.draft])

    def test_queue_is_not_memory_and_accepts_incomplete_candidates(self):
        def memory():
            return [self.client.get('/api/' + path).json()
                    for path in ['export', 'state', 'week?start=2026-12-21']] + [
                self.client.post('/api/brief', json={'span': span}).json() for span in ['day', 'week', 'long']]
        before = memory()
        early = dict(self.draft, capture_id=str(uuid4()), kind='bp', data={'sys': '124'},
                     at=(self.now-timedelta(minutes=5)).isoformat())
        late = dict(self.draft, capture_id=str(uuid4()), kind='glucose', data={'value': '5.6', 'unit': ''})
        self.save()
        self.save(early)
        self.save(late)
        self.assertEqual(self.pending(), [late, self.draft, early])
        self.assertEqual(memory(), before)
        self.assertEqual(self.client.post('/api/ask', json={'q': 'Fictional salad'}).json()['items'], [])

    def test_idempotency_including_when_full(self):
        item = self.save()
        self.assertEqual(item, self.draft)
        self.assertEqual(self.save(dict(item, at='2026-12-25T09:00:00Z')), item)
        self.save(dict(item, data={'portion': 'Half'}), 422)
        self.save(dict(item, at='2026-12-25T16:59:59+08:00'), 422)
        self.assertEqual(self.pending(), [item])
        for _ in range(captures.LIMIT - 1):
            self.save(dict(item, capture_id=str(uuid4())))
        self.save(dict(item, capture_id=str(uuid4())), 422)
        self.assertEqual(self.save(), item)
        self.assertEqual(len(self.pending()), captures.LIMIT)

    def test_strict_sample_contract(self):
        for change in [
            {'kind': 'med'}, {'kind': []}, {'capture_id': 'a' * 36}, {'capture_id': None},
            {'capture_id': uuid4().hex}, {'at': '2026-12-25T15:00:00'},
            {'at': '2026-12-25T17:00:01+08:00'}, {'at': '2026-12-24T17:00:00+08:00'},
            {'media': 'file'}, {'data': None}, {'data': {'foods': ['a']}},
            {'data': {'foods': 'x' * 181}}, {'data': {'portion': 'x' * 101}},
            {'data': {'image': 'blob'}}, {'kind': 'glucose', 'data': {'value': 5.6}},
            {'kind': 'glucose', 'data': {'value': '1' * 7}}, {'kind': 'bp', 'data': {'sys': '1234'}},
            {'kind': 'bp', 'data': {'unit': 'mmHg', 'relation': '餐前'}},
        ]:
            with self.subTest(change=change):
                self.save(dict(self.draft, **change), 422)
        self.assertEqual(self.pending(), [])

    def test_optional_meal_timing_survives_review(self):
        raw = {'value':'5.60','unit':'mmol/L'}
        item = dict(self.draft, kind='glucose', data=dict(raw, relation='午睡'))
        self.save(item, 422)
        for relation in ('', '餐前', '餐后', '空腹'):
            item.update(capture_id=str(uuid4()), data=dict(raw, relation=relation))
            self.save(item)
            self.assertEqual(self.pending()[0]['data'], item['data'])
            post = dict(item, confirmed=True, device='demo:glucose', source='glass-photo')
            saved = self.client.post('/api/confirm',json=post).json()['event']
            self.assertEqual(saved['data']['relation'], relation or '未标注')
            self.assertEqual(self.pending(), [])

    def test_discard_is_idempotent_even_if_cancel_arrives_first(self):
        for put_first in (True, False):
            self.draft['capture_id'] = str(uuid4())
            if put_first:
                self.save()
            key = {'capture_id': self.draft['capture_id']}
            for _ in range(2):
                self.assertEqual(self.client.post('/api/captures/discard', json=key).json(), {'ok': True})
            self.save(status=422)
            self.assertEqual(self.client.post('/api/confirm', json=self.confirmation()).status_code, 422)
        self.assertEqual(self.pending(), [])

    def test_expiry_from_capture_time(self):
        self.save()
        self.now += timedelta(hours=23, minutes=59, seconds=59)
        self.assertEqual(self.pending(), [self.draft])
        self.now += timedelta(seconds=1)
        self.assertEqual(self.client.post('/api/confirm', json=self.confirmation()).status_code, 422)
        self.assertEqual(self.pending(), [])
        self.save(status=422)
        self.save(dict(self.draft, at=self.now.isoformat()), 422)

    def test_only_original_identity_can_confirm_with_corrections(self):
        self.save()
        before = self.client.get('/api/state').json()['total']
        for change in [
            {'at': '2026-12-25T17:00:01+08:00'}, {'at': '2026-12-25T17:00:00'},
            {'source': 'manual'}, {'device': 'demo:bp'}, {'confirmed': False},
            {'kind': 'glucose', 'device': 'demo:glucose', 'data': {'value': '5.6', 'unit': 'mmol/L'}},
            {'capture_id': str(uuid4())}, {'capture_id': ''}, {'id': 'story-2026-12-25-12:34', 'rev': 1},
            {'data': {}}, {'data': {'foods': 'salad', 'media': 'file'}},
        ]:
            r = self.client.post('/api/confirm', json=self.confirmation(**change))
            self.assertEqual(r.status_code, 422)
        self.assertEqual(self.pending(), [self.draft])
        self.now += timedelta(minutes=30)
        post = self.confirmation(data={'foods': 'Carrots', 'portion': 'Half'})
        event = self.client.post('/api/confirm', json=post).json()['event']
        self.assertEqual(event['data'], post['data'])
        self.assertEqual(event['at'], self.draft['at'])
        self.assertEqual(event['created'], self.now.isoformat())
        self.assertEqual(self.pending(), [])
        self.assertEqual(self.client.get('/api/state').json()['total'], before + 1)
        self.client.post('/api/remove', json={'id': event['id'], 'rev': event['rev']}).raise_for_status()
        self.assertEqual(self.client.post('/api/confirm', json=post).status_code, 422)
        self.save(status=422)

    def test_duplicate_event_rolls_back_pending_deletion(self):
        post = self.confirmation()
        del post['capture_id']
        self.client.post('/api/confirm', json=post).raise_for_status()
        self.save()
        self.assertEqual(self.client.post('/api/confirm', json=self.confirmation()).status_code, 422)
        self.assertEqual(self.pending(), [self.draft])

    def test_concurrent_writers_cannot_double_save(self):
        with ThreadPoolExecutor(4) as pool:
            writes = list(pool.map(lambda _: self.save(), range(4)))
            self.assertEqual(writes, [self.draft] * 4)
            self.assertEqual(self.pending(), [self.draft])
            def confirm(i):
                post = self.confirmation(data={'foods': 'Meal ' + str(i)})
                return self.client.post('/api/confirm', json=post).status_code
            self.assertEqual(sorted(pool.map(confirm, range(4))), [200, 422, 422, 422])
        self.assertEqual(self.pending(), [])


if __name__ == '__main__':
    unittest.main()
