"""Review queue for the three built-in sample frames, never uploaded media.

Every database operation runs under the caller's BEGIN IMMEDIATE transaction.
Terminal UUIDs survive diary deletion so delayed retries cannot revive a frame.
"""
from datetime import datetime, timedelta
import json
from pathlib import Path
import re
from uuid import UUID

import agent as a

LIMIT = 20
TTL = timedelta(hours=24)
FIELDS = {
    'bp': {'sys': 3, 'dia': 3, 'pulse': 3, 'unit': 4},
    'glucose': {'value': 6, 'unit': 6, 'relation': 3},
    'meal': {'foods': 180, 'portion': 100},
}
INVALID = '请核对画面时间和内容。'
GONE = '这张画面已处理或已过期，请刷新。'
CONFLICT = '这张画面的内容已变更，请刷新。'


def check_space(space):
    if space != 'showcase':
        raise ValueError('仅示例日记可暂存画面。')


def _id(value):
    if not isinstance(value, str) or len(value) != 36:
        raise ValueError(INVALID)
    try:
        parsed = UUID(value)
    except ValueError:
        raise ValueError(INVALID) from None
    if parsed.version != 4 or str(parsed) != value.lower():
        raise ValueError(INVALID)
    return str(parsed)


def _timestamp(value):
    if not isinstance(value, str) or not re.fullmatch(
            r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:[0-5]\d)', value):
        raise ValueError(INVALID)
    try:
        t = datetime.fromisoformat(value.replace('Z', '+00:00'))
        return t.astimezone(a.ZONE).isoformat()
    except (ValueError, OverflowError):
        raise ValueError(INVALID) from None


def _fields(kind, data):
    if not isinstance(kind, str) or kind not in FIELDS or not isinstance(data, dict):
        raise ValueError(INVALID)
    allowed = FIELDS[kind]
    for key, value in data.items():
        if key not in allowed or not isinstance(value, str) or len(value) > allowed[key]:
            raise ValueError(INVALID)
        if key == 'relation' and value not in ('', '空腹', '餐前', '餐后'):
            raise ValueError(INVALID)
        if any(not c.isprintable() and not c.isspace() for c in value):
            raise ValueError(INVALID)
    return data


def _prepare(conn, now):
    path = conn.execute('PRAGMA database_list').fetchone()[2]
    if not conn.in_transaction or Path(path).name != 'showcase.sqlite3':
        raise ValueError('仅示例日记可暂存画面。')
    conn.execute('''CREATE TABLE IF NOT EXISTS captures (
        capture_id TEXT PRIMARY KEY, kind TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL)''')
    # Keep just the opaque ID, never the old readings, source or timestamp.
    conn.execute('CREATE TABLE IF NOT EXISTS closed_captures (capture_id TEXT PRIMARY KEY) WITHOUT ROWID')
    cutoff = (now - TTL).isoformat()
    conn.execute('INSERT INTO closed_captures SELECT capture_id FROM captures WHERE at<=?', (cutoff,))
    conn.execute('DELETE FROM captures WHERE at<=?', (cutoff,))


def _item(row):
    return dict(capture_id=row['capture_id'], kind=row['kind'], at=row['at'], data=json.loads(row['data']))


def pending(conn):
    _prepare(conn, a.now())
    return [_item(row) for row in conn.execute('SELECT * FROM captures ORDER BY at DESC, rowid DESC')]


def save(conn, payload):
    if set(payload) != {'capture_id', 'kind', 'at', 'data'}:
        raise ValueError(INVALID)
    key = _id(payload['capture_id'])
    kind = payload['kind']
    data = _fields(kind, payload['data'])
    at = _timestamp(payload['at'])
    now = a.now()
    captured = datetime.fromisoformat(at)
    if captured.replace(microsecond=0) > now:
        raise ValueError(INVALID)
    if captured <= now - TTL:
        raise ValueError(GONE)
    _prepare(conn, now)
    if conn.execute('SELECT 1 FROM closed_captures WHERE capture_id=?', (key,)).fetchone():
        raise ValueError(GONE)
    item = dict(capture_id=key, kind=kind, at=at, data=data)
    row = conn.execute('SELECT * FROM captures WHERE capture_id=?', (key,)).fetchone()
    if row:
        if _item(row) != item:
            raise ValueError(CONFLICT)
        return item
    if conn.execute('SELECT count(*) FROM captures').fetchone()[0] >= LIMIT:
        raise ValueError('待核对已满，请先处理一条。')
    conn.execute('INSERT INTO captures VALUES(?,?,?,?)', (key, kind, at, json.dumps(data)))
    return item


def _close(conn, key):
    conn.execute('DELETE FROM captures WHERE capture_id=?', (key,))
    conn.execute('INSERT OR IGNORE INTO closed_captures VALUES(?)', (key,))


def discard(conn, payload):
    if set(payload) != {'capture_id'}:
        raise ValueError(INVALID)
    key = _id(payload['capture_id'])
    _prepare(conn, a.now())
    # A cancel may arrive before the original write.
    _close(conn, key)


def review(payload):
    """Validate the immutable replay identity before normal event validation."""
    key = _id(payload['capture_id'])
    kind = payload.get('kind')
    _fields(kind, payload.get('data'))
    if ('id' in payload or 'rev' in payload or payload.get('source') != 'glass-photo'
            or payload.get('device') != 'demo:' + kind):
        raise ValueError(INVALID)
    return key, kind, _timestamp(payload.get('at'))


def consume(conn, identity):
    key, kind, at = identity
    _prepare(conn, a.now())
    row = conn.execute('SELECT kind, at FROM captures WHERE capture_id=?', (key,)).fetchone()
    if not row:
        raise ValueError(GONE)
    if (row['kind'], row['at']) != (kind, at):
        raise ValueError(CONFLICT)
    _close(conn, key)
