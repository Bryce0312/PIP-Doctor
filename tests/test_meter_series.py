"""Sparse, comparable meter readings from a confirmed diary only."""
from datetime import datetime, timedelta
import unittest

import agent
import reflections


END = datetime(2026, 1, 1, 21, tzinfo=agent.ZONE)


def reading(uid, age, hour, kind='glucose', **changes):
    fields = (dict(value='5.60', unit='mmol/L', relation='餐前') if kind == 'glucose'
              else dict(sys='120', dia='76', unit='mmHg', pulse='69'))
    fields.update(changes)
    return dict(id=uid, kind=kind, at=(END-timedelta(days=age)).replace(hour=hour).isoformat(),
                data=agent.normalize(kind, fields), rev=2)


def report(rows, span='week'):
    newest = sorted(rows, key=lambda row: row['at'], reverse=True)
    return reflections.make(newest, span, END, newest[0] if span == 'now' and newest else None)


class MeterSeries(unittest.TestCase):
    def test_groups_by_timing_and_unit_without_unmarked_or_flags(self):
        rows = [
            reading('a', 0, 7), reading('b', 0, 8, value='115', unit='mg/dL'),
            reading('c', 0, 9, relation='餐后'), reading('d', 0, 10, relation='空腹'),
            reading('e', 0, 11, relation='其他'), reading('f', 0, 12, relation='未标注'),
            reading('g', 0, 13, value='HI'), reading('h', 0, 14, value='LO'),
        ]
        meters = report(rows)['meters']
        self.assertEqual([(m['kind'], m['unit'], m['context']) for m in meters], [
            ('glucose', 'mmol/L', '空腹'), ('glucose', 'mmol/L', '餐后'),
            ('glucose', 'mg/dL', '餐前'), ('glucose', 'mmol/L', '餐前')])
        self.assertEqual([m['points'][0]['id'] for m in meters], list('dcba'))
        self.assertEqual(meters[-1]['points'], [dict(id='a', at=rows[0]['at'], values=['5.60'])])

    def test_bp_time_boundaries_one_pair_per_day_per_group(self):
        rows = [reading(str(h), 0, h, 'bp') for h in [4, 5, 11, 12, 17, 18]]
        rows.append(reading('older', 3, 3, 'bp', sys='119', dia='71'))
        out = report(rows)
        self.assertEqual([m['context'] for m in out['meters']], ['晚间或凌晨', '下午', '上午'])
        self.assertEqual(out['meters'][0], dict(kind='bp', unit='mmHg', context='晚间或凌晨',
            points=[dict(id='older', at=rows[-1]['at'], values=['119', '71']),
                    dict(id='18', at=rows[-2]['at'], values=['120', '76'])]))
        self.assertEqual([m['points'][-1]['id'] for m in out['meters']], ['18', '17', '11'])
        self.assertEqual(out['n'], 7)
        self.assertEqual(len(out['series']), 7)

    def test_sparse_windows_exclude_future_and_comparison_period(self):
        rows = [reading(str(days), days, 7) for days in (0, 6, 7, 89, 90)]
        rows.extend([reading('future', 0, 22), reading('early', 0, 6)])
        for span, expected in (('week', ['6', '0']), ('long', ['89', '7', '6', '0'])):
            meters = report(rows, span)['meters']
            self.assertEqual([p['id'] for p in meters[0]['points']], expected)
        for span in ('now', 'day'):
            self.assertEqual(report(rows, span)['meters'], [])
        for span in reflections.SPANS:
            self.assertEqual(report([], span)['meters'], [])

    def test_tie_uses_newest_insert_and_preserves_example_metadata(self):
        rows = [reading('newer', 0, 8), reading('older', 0, 8, value='5.55')]
        out = report(rows)
        self.assertEqual([p['id'] for p in out['meters'][0]['points']], ['newer'])
        self.assertEqual(out['examples'][0]['rev'], 2)
        sample = report(reflections.example(END), 'long')
        self.assertTrue(sample['meters'][0]['points'])
        self.assertTrue(all(p['id'].startswith('example-g') for p in sample['meters'][0]['points']))
        self.assertNotIn('example-g', reflections.prompt(sample))


if __name__ == '__main__':
    unittest.main()
