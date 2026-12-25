"""Fictional glasses diary. Only call ensure() on the dedicated showcase DB."""
import json
from datetime import date, datetime, time, timedelta
from pathlib import Path
from random import Random

import agent as a

# Match the supplied display photos exactly. The meal portion is intentionally
# unanswered: a photo is not evidence of how much someone ate.
_TODAY = (
    ('07:09', 'bp', 'glass-photo', 'demo:bp',
     dict(sys='124', dia='78', pulse='69', unit='mmHg')),
    ('07:21', 'glucose', 'glass-photo', 'demo:glucose',
     dict(value='5.6', unit='mmol/L', relation='餐前')),
    ('07:46', 'meal', 'phone', '',
     dict(foods='Oats, berries and yogurt', portion='One bowl', energy='一般')),
    ('08:08', 'med', 'glass-voice', '', dict(name='Demo tablet A', status='已服用')),
    ('12:34', 'meal', 'glass-photo', 'demo:meal',
     dict(foods='Rice, chicken and broccoli', portion='')),
    ('14:16', 'note', 'glass-voice', '',
     dict(text='Walked by the harbour after lunch.', energy='充沛')),
    ('19:25', 'signal', 'browser', 'demo:tap',
     dict(context='quiet', reaction_ms=[294, 315, 301, 322, 287])),
)
_FOODS = (
    ('Rice, chicken and broccoli', 'Most'),
    ('Noodles with tomato and egg', 'One bowl'),
    ('Salmon, rice and green beans', 'One plate'),
    ('Tofu, mushrooms and rice', 'Half'),
    ('Chicken and avocado sandwich', 'All'),
    ('Soup with sourdough toast', 'One bowl'),
    ('Pasta with roasted vegetables', 'Most'),
    ('Spinach dumplings and tea', 'Six dumplings'),
)
_NOTES = (
    'Took the stairs to class.',
    'A quiet walk before the rain.',
    'Met a friend for tea.',
    'Took a short break between meetings.',
    'Read outside for a while.',
    'Stayed in the library until dinner.',
    'Got off one stop early and walked.',
    'Lunch in the park today.',
    'A busy morning. Glad to be outside.',
    'Went for a swim with friends.',
)


def _row(day, hhmm, kind, source, data, device='', rating='', outcome='', due=None):
    stamp = datetime.combine(day, time.fromisoformat(hhmm), a.ZONE).isoformat()
    return (f'story-{day}-{hhmm}', kind, stamp, stamp, source, device,
            json.dumps(a.normalize(kind, data), ensure_ascii=False), rating, outcome, due)


def _history(day, age):
    """Sparse previous 90 days, then a fuller 90 days with genuine gaps."""
    prior = age >= 90
    if (age in (5, 12, 23, 26, 35, 48, 60, 62, 75, 83) or
            (prior and age % 5 in (0, 3))):
        return
    rng = Random(day.toordinal())
    if not prior or age % 2:
        yield _row(day, f'07:{rng.randrange(6,20):02}', 'bp', 'glass-photo',
                   dict(sys=rng.randrange(113, 127), dia=rng.randrange(70, 81),
                        pulse=rng.randrange(61, 77), unit='mmHg'))
    if not prior or age % 2 == 0:
        yield _row(day, f'07:{rng.randrange(20,39):02}', 'glucose', 'glass-photo',
                   dict(value=f'{rng.randrange(49,60)/10:.1f}', unit='mmol/L',
                        relation='空腹' if age % 6 == 0 else '餐前'))
    if not prior and age % 4:
        status = '不确定' if age % 11 == 0 else '未服用' if age % 9 == 0 else '已服用'
        yield _row(day, f'08:{rng.randrange(5,35):02}', 'med', 'glass-voice',
                   dict(name='Demo tablet A', status=status))
    foods, portion = rng.choice(_FOODS)
    lunch = dict(foods=foods, portion='' if age % 5 == 1 else portion)
    if age % 7:
        low = age % (3 if prior else 5) == 1
        lunch['energy'] = '偏低' if low else rng.choice(['一般', '一般', '充沛'])
    yield _row(day, f'12:{rng.randrange(8,58):02}', 'meal',
               'phone' if age % 6 == 2 else 'glass-photo', lunch,
               rating='later' if age % 6 == 1 else 'helpful' if age % 4 == 0 else '')
    if age % 3 == 1:
        yield _row(day, f'15:{rng.randrange(6,55):02}', 'note', 'glass-voice',
                   dict(text=rng.choice(_NOTES)))
    if age % 4 == 2:
        yield _row(day, f'19:{rng.randrange(5,45):02}', 'signal', 'browser',
                   dict(reaction_ms=rng.sample(range(272, 345), 5),
                        context='noisy' if age % 14 == 2 else 'quiet'),
                   device='demo:tap')


def _daily(day, first, end, today):
    for hhmm, kind, source, device, data in _TODAY[first:end]:
        due = None
        if day == today and device == 'demo:meal':
            due = datetime.combine(day, time(12, 54), a.ZONE).isoformat()
        yield _row(day, hhmm, kind, source, data, device, due=due,
                   rating='helpful' if kind == 'med' else '',
                   outcome='Confirmed by voice.' if kind == 'med' else '')


def _fill(conn, today, slot):
    # Take the writer lock before reading the cursor again. A second simultaneous
    # first request should observe the first seed instead of generating a new one.
    conn.execute("INSERT OR IGNORE INTO story_cursor VALUES (1, '', 0)")
    previous, done = conn.execute('SELECT day, slot FROM story_cursor').fetchone()
    if (previous, done) >= (str(today), slot):
        return
    rows = []
    if not previous:
        if conn.execute('SELECT 1 FROM events LIMIT 1').fetchone():
            # Never backfill over a pre-existing unmarked diary.
            return
        last = today - timedelta(days=180)
    else:
        last = date.fromisoformat(previous)
        if last < today:
            # Let only the unedited, unanswered fictional prompt expire.
            conn.execute("""UPDATE events SET due=NULL WHERE id=? AND rev=1
                            AND rating='' AND device='demo:meal'""",
                         (f'story-{last}-12:34',))
            rows.extend(_daily(last, done, len(_TODAY), today))
    for age in range(min(179, (today-last).days-1), 0, -1):
        rows.extend(_history(today - timedelta(days=age), age))
    rows.extend(_daily(today, done if last == today else 0, slot, today))
    conn.executemany("""INSERT INTO events(id,kind,at,created,source,device,data,rating,outcome,due)
                       VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING""", rows)
    conn.execute('UPDATE story_cursor SET day=?, slot=? WHERE id=1', (str(today), slot))


def next_entry(now):
    local = now.astimezone(a.ZONE)
    for hhmm, *_ in _TODAY:
        if hhmm > local.strftime('%H:%M'):
            return datetime.combine(local.date(), time.fromisoformat(hhmm), a.ZONE).isoformat()
    return None

def ensure(conn, now):
    """Populate only showcase.sqlite3. Persist progress separately from events.

    Call after schema creation and before starting an application transaction.
    Reading the diary never rewrites a correction or resurrects a deleted row.
    """
    path = conn.execute('PRAGMA database_list').fetchone()[2]
    if path and Path(path).name != 'showcase.sqlite3':
        raise ValueError('Fictional data requires the isolated showcase database.')
    local = now.astimezone(a.ZONE)
    slot = sum(hhmm <= local.strftime('%H:%M') for hhmm, *_ in _TODAY)
    conn.execute("""CREATE TABLE IF NOT EXISTS story_cursor (
                     id INTEGER PRIMARY KEY CHECK(id=1), day TEXT NOT NULL, slot INTEGER NOT NULL)""")
    seen = conn.execute('SELECT day, slot FROM story_cursor').fetchone()
    if seen and (not seen[0] or tuple(seen) >= (str(local.date()), slot)):
        return
    conn.execute('SAVEPOINT story_seed')
    try:
        _fill(conn, local.date(), slot)
    except Exception:
        conn.execute('ROLLBACK TO story_seed')
        raise
    finally:
        conn.execute('RELEASE story_seed')
