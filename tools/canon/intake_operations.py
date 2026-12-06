"""Local operations over explicitly selected intake jobs.

Snapshots are read-only. Explicit local operators may requeue a transient failure
or withdraw the local copy. The existing intake runner performs admission.
"""
import html
import json
import re

import intake_usage


STATES = ('pending', 'backoff', 'blocked', 'verified')
LABELS = {
    'pending': '待处理',
    'backoff': '等待重试',
    'blocked': '已阻断，需核对',
    'verified': '下载字节已校验',
}
EVENT_LABELS = {
    'SOURCE_TIMEOUT': '来源超时',
    'SOURCE_PACING': '等待来源规定的访问间隔或冷却期',
    'SOURCE_CONNECTION': '来源连接中断',
    'SOURCE_ADAPTER_ERROR': '来源适配失败',
    'HTTP_RATE_LIMIT': '来源要求退避',
    'HTTP_SERVER_ERROR': '来源服务暂时不可用',
    'RETRY_BUDGET_EXHAUSTED': '本版本重试次数已用完',
    'RIGHTS_WITHDRAWN': '来源使用条件已变化',
    'HTTP_STATUS_REJECTED': '来源响应不符合要求',
    'RESPONSE_TYPE_REJECTED': '响应类型不符合要求',
    'RESPONSE_INVALID': '响应无效',
    'BYTE_LENGTH_MISMATCH': '文件大小不匹配',
    'CONTENT_HASH_MISMATCH': '固定文件校验不匹配',
    'REPLAY_REQUESTED': '已人工安排重放，等待采集时重新核权',
    'LOCAL_WITHDRAWAL': '本地采集副本已撤回',
    'VERIFIED': '下载字节已校验',
}
UNIT = re.compile(r'[A-Z]{1,3}\d{2,3}n[A-Za-z0-9_.-]{1,40}')


def _plain(value):
    return isinstance(value, str) and 0 < len(value) <= 512 and not any(ord(c) < 32 for c in value)


def intake_snapshot(db, *, units, now, read_events=None):
    """Inspect selected records using SELECT only.

    The caller already controls the local database and selected-unit scope.
    Optional read_events(unit) is an explicit trusted read-only adapter; no table
    names, authorizations or event persistence are inferred or constructed here.
    """
    with intake_usage.transaction(db):
        return _read_snapshot(db, units, now, read_events)


def _read_snapshot(db, units, now, read_events):
    if type(now) is not int or now < 0:
        raise ValueError('EXPLICIT_CLOCK_REQUIRED')
    if not isinstance(units, (list, tuple)) or not 1 <= len(units) <= 500:
        raise ValueError('EXPLICIT_UNITS_REQUIRED')
    if any(not isinstance(unit, str) or not UNIT.fullmatch(unit) for unit in units):
        raise ValueError('INVALID_UNIT')
    if len(set(units)) != len(units):
        raise ValueError('DUPLICATE_UNIT')
    if read_events is not None and not callable(read_events):
        raise ValueError('EXPLICIT_EVENT_READER_REQUIRED')

    metered = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='canon_intake_meter'").fetchone()
    records = []
    missing = []
    invalid = []
    for unit in units:
        row = db.execute(
            'SELECT revision,descriptor,state,retry_at,attempts,COALESCE(length(body),0) FROM canon_intake WHERE unit=?',
            (unit,),
        ).fetchone()
        if row is None:
            missing.append(unit)
            continue
        revision, raw_descriptor, state, retry_at, attempts, stored_bytes = row
        try:
            descriptor = json.loads(raw_descriptor)
        except (TypeError, ValueError):
            invalid.append(unit)
            continue
        if (
            type(revision) is not int or revision < 1 or state not in STATES
            or type(retry_at) is not int or retry_at < 0
            or type(attempts) is not int or attempts < 0
            or not isinstance(descriptor, dict) or descriptor.get('unit') != unit
            or any(not _plain(descriptor.get(key)) for key in ('work', 'version', 'rightsRevision'))
        ):
            invalid.append(unit)
            continue

        # Only closed event fields for this exact queue revision are displayed.
        # Raw exceptions, bodies, source URLs and unrelated historical revisions
        # must not become the current failure explanation.
        events = []
        event_status = 'not_supplied'
        if read_events is not None:
            try:
                supplied = read_events(unit)
                if not isinstance(supplied, (list, tuple)) or len(supplied) > 1000:
                    raise ValueError('INVALID_EVENTS')
                for event in supplied:
                    if not isinstance(event, dict) or type(event.get('revision')) is not int or event.get('revision') != revision:
                        continue
                    code = event.get('code')
                    attempt = event.get('attempt')
                    at = event.get('time')
                    if code in EVENT_LABELS and type(attempt) is int and 0 <= attempt <= attempts and type(at) is int and at >= 0:
                        events.append({'code': code, 'attempt': attempt, 'time': at})
                events.sort(key=lambda event: (event['attempt'], event['time']))
                event_status = 'provided' if events else 'no_current_revision_event'
            except Exception:
                event_status = 'unavailable'

        usage = intake_usage.task_usage(db, unit, revision) if metered else None
        records.append({
            'unit': unit,
            'revision': revision,
            'work': descriptor['work'],
            'version': descriptor['version'],
            'rightsRevision': descriptor['rightsRevision'],
            'state': state,
            'attempts': attempts,
            'storedBodyBytes': stored_bytes,
            'usage': usage,
            'unmeteredCurrentAttempts': max(0, attempts - (usage['revision']['processingUnits'] if usage else 0)),
            'retryAt': retry_at if state == 'backoff' else None,
            'retryDue': state == 'backoff' and retry_at <= now,
            'events': events,
            'eventStatus': event_status,
            'publicReadGranted': False,
            'searchGranted': False,
            'businessAccepted': False,
        })

    return {
        'kind': 'local-intake-operations-view',
        'at': now,
        'selectedCount': len(units),
        'usageScope': 'Committed logical fetch attempts since metering began; historical transfer, model and email billing are unknown.',
        'externalBilling': {'model': None, 'email': None},
        'records': records,
        'missing': missing,
        'invalid': invalid,
        'counts': {state: sum(record['state'] == state for record in records) for state in STATES},
        'authority': 'local status only; no current source rights or publication decision',
    }


def render_intake_operations(snapshot):
    """Self-contained, offline, non-editable operator page; it fetches nothing."""
    if snapshot.get('kind') != 'local-intake-operations-view':
        raise ValueError('SNAPSHOT_REQUIRED')
    esc = lambda value: html.escape(str(value), quote=True)
    navigation = ''.join(
        f'<a href="#state-{state}">{LABELS[state]}（{esc(snapshot["counts"][state])}）</a>'
        for state in STATES
    )
    groups = []
    for state in STATES:
        rows = []
        for record in snapshot['records']:
            if record['state'] != state:
                continue
            events = record['events']
            explanation = EVENT_LABELS[events[-1]['code']] if events else {
                'not_supplied': '未提供事件回执；不推断失败原因',
                'no_current_revision_event': '当前任务版本没有事件回执',
                'unavailable': '事件回执暂时不可读取',
            }[record['eventStatus']]
            retry = ('已到重试时点，仍须重新核对来源条件' if record['retryDue'] else f'等待至 {record["retryAt"]}（Unix秒）') if state == 'backoff' else '—'
            measured = record.get('usage')
            totals = measured['allMeteredRevisions'] if measured else None
            usage = (f'已计量 {totals["processingUnits"]} 次处理；已知返回 {totals["knownReturnedBodyBytes"]} B；'
                     f'未能测量返回字节 {totals["attemptsWithoutBodyMeasurement"]} 次；'
                     f'校验输入 {totals["hashedBytes"]} B') if totals else '旧库尚无用量记录'
            if totals and totals.get('knownProcessingMicros') is not None:
                usage += f'；已测处理耗时 {totals["knownProcessingMicros"]} 微秒'
            if totals and totals.get('attemptsWithoutTiming'):
                usage += f'；无耗时记录 {totals["attemptsWithoutTiming"]} 次'
            rows.append(
                '<tr>'
                f'<th scope="row">{esc(record["unit"])}</th>'
                f'<td>{esc(record["work"])}<br>来源版本 {esc(record["version"])}<br>条件记录 {esc(record["rightsRevision"])}</td>'
                f'<td>{esc(record["revision"])}</td><td>{esc(record["attempts"])}</td>'
                f'<td>{esc(usage)}；当前保留 {esc(record["storedBodyBytes"])} B</td>'
                f'<td>{esc(explanation)}</td><td>{esc(retry)}</td></tr>'
            )
        content = '<div class="table"><table><thead><tr><th>任务</th><th>来源标识</th><th>任务版本</th><th>当前版本尝试次数</th><th>跨版本用量</th><th>事件回执</th><th>重试时点</th></tr></thead><tbody>'+''.join(rows)+'</tbody></table></div>' if rows else '<p>此分组没有任务。</p>'
        groups.append(f'<section id="state-{state}"><h2>{LABELS[state]}</h2>{content}</section>')
    warnings = ''.join(
        f'<p>{label}：{esc("、".join(snapshot[key])) or "无"}</p>'
        for key, label in [('missing', '所选任务未找到'), ('invalid', '记录不完整，未推断状态')]
    )
    style = """
body { margin:0; background:#F5F2E9; color:#203A30; font:16px/1.7 system-ui }
main { max-width:1200px; margin:auto; padding:24px }
nav { display:flex; flex-wrap:wrap; gap:12px }
a { color:inherit; display:inline-flex; align-items:center; min-height:44px; padding:4px 8px }
section { margin:24px 0; padding:20px; background:#fffefa; border:1px solid #cbd4c8; border-radius:10px }
.table { overflow:auto }
table { border-collapse:collapse; min-width:700px; width:100% }
td, th { text-align:left; vertical-align:top; padding:10px; border-bottom:1px solid #cbd4c8; overflow-wrap:anywhere }
:focus-visible { outline:3px solid #765720; outline-offset:3px }
"""
    return (
        '<!doctype html><html lang="zh-CN">'
        '<meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta http-equiv="Content-Security-Policy" '
        'content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
        '<title>本地采集状态 · DharmaGate</title>'
        '<style>' + style + '</style>'
        '<main><h1>本地采集状态</h1>'
        '<p>只读查看已选任务。下载字节校验不等于可公开阅读、可检索或已完成业务验收。'
        '重放、摄取和发布不由此页面执行。</p>'
        '<p>每次完成的采集尝试计一个处理单位。计量启用前的传输、模型和邮件账单未知。</p>'
        '<p>所选 ' + esc(snapshot['selectedCount']) + ' 项；快照时点 '
        + esc(snapshot['at']) + '（Unix秒）。当前来源条件须另行核验。</p>'
        '<nav aria-label="按采集状态浏览">' + navigation + '</nav>'
        + warnings + ''.join(groups) + '</main></html>'
    )


def persisted_events(db, unit):
    """Read events for the current revision without returning raw source data."""
    rows = db.execute(
        'SELECT e.revision,e.attempt,e.code,e.at FROM canon_intake_events e '
        'JOIN canon_intake q ON q.unit=e.unit AND q.revision=e.revision '
        'WHERE e.unit=? ORDER BY e.id LIMIT 1000', (unit,))
    return [dict(revision=r, attempt=a, code=c, time=t) for r, a, c, t in rows]


def operate(db, *, unit, revision, action, now):
    """Operator access is local database write access. Neither action fetches data."""
    from bounded_intake import EVENT_SCHEMA, EVENT_INDEX, VERSION_SCHEMA, record_event
    if not isinstance(unit, str) or not UNIT.fullmatch(unit):
        raise ValueError('INVALID_UNIT')
    if type(revision) is not int or revision < 1 or type(now) is not int or now < 0:
        raise ValueError('INVALID_REVISION_OR_CLOCK')
    if action not in ('replay', 'withdraw'):
        raise ValueError('INVALID_ACTION')
    code = 'REPLAY_REQUESTED' if action == 'replay' else 'LOCAL_WITHDRAWAL'
    with intake_usage.transaction(db):
        db.execute(EVENT_SCHEMA)
        db.execute(EVENT_INDEX)
        db.execute(VERSION_SCHEMA)
        # Start the SQLite write transaction before reading the selected job or
        # its receipts. Other workers compare both revision and observed state.
        db.execute('UPDATE canon_intake SET revision=revision WHERE unit=?', (unit,))
        job = db.execute('SELECT revision,state,descriptor FROM canon_intake WHERE unit=?', (unit,)).fetchone()
        if not job:
            raise ValueError('UNIT_NOT_FOUND')
        # Resolve a lost response against the immutable action receipt, even if
        # later work has already advanced the live job. Never repeat that work.
        if job[0] > revision and db.execute(
            'SELECT 1 FROM canon_intake_events WHERE unit=? AND revision=? AND code=?',
            (unit, revision + 1, code)).fetchone():
            return revision + 1
        if job[0] != revision:
            raise ValueError('REVISION_CONFLICT')
        if action == 'withdraw' and db.execute(
            'SELECT 1 FROM canon_intake_events WHERE unit=? AND revision=? AND code=?',
            (unit, revision, 'LOCAL_WITHDRAWAL')).fetchone():
            raise ValueError('ALREADY_WITHDRAWN')
        if action == 'replay':
            last = db.execute('SELECT code FROM canon_intake_events WHERE unit=? AND revision=? '
                              'ORDER BY id DESC LIMIT 1', (unit, revision)).fetchone()
            if job[1] != 'blocked' or last != ('RETRY_BUDGET_EXHAUSTED',):
                raise ValueError('REPLAY_REQUIRES_TRANSIENT_FAILURE_RECEIPT')
        state = 'pending' if action == 'replay' else 'blocked'
        new_revision = revision + 1
        db.execute('UPDATE canon_intake SET revision=?,state=?,retry_at=0,attempts=0,body=NULL WHERE unit=?',
                   (new_revision, state, unit))
        pinned = json.loads(job[2])
        for item in (revision, new_revision):
            db.execute('INSERT OR IGNORE INTO canon_intake_versions VALUES(?,?,?,?,?,?)',
                       (unit,item,pinned['work'],pinned['version'],pinned['sha256'],pinned['rightsRevision']))
        record_event(db, unit, new_revision, 0, code, now)
        return new_revision


def main():
    import argparse
    import sqlite3
    import time
    from pathlib import Path
    parser = argparse.ArgumentParser(description='Inspect or operate on an explicitly selected local intake queue.')
    parser.add_argument('action', choices=('snapshot', 'replay', 'withdraw', 'budget', 'set-budget'))
    parser.add_argument('--database', type=Path, required=True)
    parser.add_argument('--unit', action='append')
    parser.add_argument('--revision', type=int)
    parser.add_argument('--html', action='store_true', help='render a snapshot as an offline page')
    def limit(value):
        if value == 'unlimited':
            return value
        try:
            number = int(value)
        except ValueError:
            raise argparse.ArgumentTypeError('use a non-negative integer or unlimited') from None
        if not 0 <= number <= 2**63-1:
            raise argparse.ArgumentTypeError('limit is outside SQLite integer range')
        return number
    parser.add_argument('--max-admitted-bytes', type=limit,
                        help='lifetime cumulative pinned bytes of admitted revisions or unlimited')
    parser.add_argument('--max-processing-units', type=limit,
                        help='new-task threshold for completed logical fetch attempts plus queued first attempts, or unlimited')
    args = parser.parse_args()
    if args.action == 'set-budget':
        if args.max_admitted_bytes is None or args.max_processing_units is None:
            parser.error('set-budget requires both limits; use unlimited to disable either limit')
    elif args.max_admitted_bytes is not None or args.max_processing_units is not None:
        parser.error('budget limits apply only to set-budget')
    if args.action in ('budget','set-budget') and (args.unit or args.revision is not None):
        parser.error('budgets apply to the full local queue')
    if args.action == 'snapshot' and not args.unit:
        parser.error('snapshot requires at least one --unit')
    if args.html and args.action != 'snapshot':
        parser.error('--html is available for snapshots')
    if args.action in ('replay','withdraw') and (len(args.unit or []) != 1 or args.revision is None):
        parser.error('replay and withdraw require exactly one --unit and its --revision')
    mode = 'ro' if args.action in ('snapshot','budget') else 'rw'
    from contextlib import closing
    uri = args.database.resolve().as_uri() + '?mode=' + mode
    with closing(sqlite3.connect(uri, uri=True)) as db:
        now = int(time.time())
        if args.action in ('budget', 'set-budget'):
            if args.action == 'set-budget':
                intake_usage.configure(db, *(None if value == 'unlimited' else value for value in
                                             (args.max_admitted_bytes, args.max_processing_units)))
            installed = db.execute("SELECT 1 FROM sqlite_master WHERE name='canon_intake_budget'").fetchone()
            print(json.dumps(intake_usage.budget_status(db) if installed else {'metering': 'not_initialized'}))
        elif args.action == 'snapshot':
            exists = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='canon_intake_events'").fetchone()
            reader = (lambda unit: persisted_events(db, unit)) if exists else None
            snapshot = intake_snapshot(db, units=args.unit, now=now, read_events=reader)
            print(render_intake_operations(snapshot) if args.html else json.dumps(snapshot, ensure_ascii=False))
        else:
            revision = operate(db, unit=args.unit[0], revision=args.revision, action=args.action, now=now)
            print(json.dumps({'unit': args.unit[0], 'revision': revision, 'action': args.action}))


if __name__ == '__main__':
    main()
