"""Read-only local operations view over explicitly selected intake jobs.

No discovery, network, schema creation, replay or publication. This is a view of
the existing local queue, not another editable tracker or a rights authority.
"""
import html
import json
import re


STATES = ('pending', 'backoff', 'blocked', 'verified')
LABELS = {
    'pending': '待处理',
    'backoff': '等待重试',
    'blocked': '已阻断，需核对',
    'verified': '下载字节已校验',
}
EVENT_LABELS = {
    'SOURCE_TIMEOUT': '来源超时',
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

    records = []
    missing = []
    invalid = []
    for unit in units:
        row = db.execute(
            'SELECT revision,descriptor,state,retry_at,attempts FROM canon_intake WHERE unit=?',
            (unit,),
        ).fetchone()
        if row is None:
            missing.append(unit)
            continue
        revision, raw_descriptor, state, retry_at, attempts = row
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
                events.sort(key=lambda event: (event['attempt'], event['time'], event['code']))
                event_status = 'provided' if events else 'no_current_revision_event'
            except Exception:
                event_status = 'unavailable'

        records.append({
            'unit': unit,
            'revision': revision,
            'work': descriptor['work'],
            'version': descriptor['version'],
            'rightsRevision': descriptor['rightsRevision'],
            'state': state,
            'attempts': attempts,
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
            rows.append(
                '<tr>'
                f'<th scope="row">{esc(record["unit"])}</th>'
                f'<td>{esc(record["work"])}<br>来源版本 {esc(record["version"])}<br>条件记录 {esc(record["rightsRevision"])}</td>'
                f'<td>{esc(record["revision"])}</td><td>{esc(record["attempts"])}</td>'
                f'<td>{esc(explanation)}</td><td>{esc(retry)}</td></tr>'
            )
        content = '<div class="table"><table><thead><tr><th>任务</th><th>来源标识</th><th>任务版本</th><th>尝试次数</th><th>事件回执</th><th>重试时点</th></tr></thead><tbody>'+''.join(rows)+'</tbody></table></div>' if rows else '<p>此分组没有任务。</p>'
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
        '<p>所选 ' + esc(snapshot['selectedCount']) + ' 项；快照时点 '
        + esc(snapshot['at']) + '（Unix秒）。当前来源条件须另行核验。</p>'
        '<nav aria-label="按采集状态浏览">' + navigation + '</nav>'
        + warnings + ''.join(groups) + '</main></html>'
    )
