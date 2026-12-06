"""Private service binding over an explicitly selected local SQLite queue."""
import json
import re
import sqlite3
import sys
import time
from pathlib import Path
from intake_operations import EVENT_LABELS, intake_snapshot, operate, persisted_events

def readback(db, unit, revision):
    from intake_delivery import stored_matches
    row=db.execute('SELECT revision,state,descriptor,length(body) FROM canon_intake WHERE unit=?',(unit,)).fetchone()
    if not row or row[0]!=revision or row[1]!='verified':
        raise ValueError('CURRENT_VERIFIED_REVISION_REQUIRED')
    pin=json.loads(row[2])
    sha,size=pin['sha256'],pin['bytes']
    if pin['unit']!=unit or not re.fullmatch(r'[a-f0-9]{64}',sha) or type(size) is not int or not 0<size<=32_000_000:
        raise ValueError('INVALID_PIN')
    result={'unit':unit,'revision':revision,'state':'mismatch'}
    if row[3]!=size:
        return result
    body=db.execute('SELECT body FROM canon_intake WHERE unit=? AND revision=?',(unit,revision)).fetchone()[0]
    if not stored_matches(body,sha,size):
        return result
    table=db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='canon_delivery_receipts'").fetchone()
    receipt=table and db.execute('SELECT sha256,bytes FROM canon_delivery_receipts WHERE unit=? AND revision=?',(unit,revision)).fetchone()
    if receipt and tuple(receipt)!=(sha,size):
        return result
    return dict(result,state='acknowledged' if receipt else 'verified_bytes',sha256=sha,bytes=size)


def handle(db, command, now):
    action=command.get('action')
    fields={'action','subject','session'} if action=='list' else {'action','subject','session','unit','revision'}
    if set(command)!=fields or action not in ('list','readback','replay','withdraw') or not re.fullmatch(r'[a-f0-9]{64}',str(command['session'])):
        return 400,{}
    db.execute('BEGIN' if action in ('list','readback') else 'BEGIN IMMEDIATE')
    try:
        rows=db.execute('SELECT unit,manage FROM dev_intake_grants WHERE subject=? AND session=? AND expires>? ORDER BY unit LIMIT 501',
                        (command['subject'],command['session'],now)).fetchall()
        if not rows:
            db.rollback()
            return 403,{}
        if len(rows)>500:raise ValueError('EXPLICIT_UNITS_REQUIRED')
        permissions=dict(rows)
        if action=='list':
            view=intake_snapshot(db,units=list(permissions),now=now,read_events=lambda unit:persisted_events(db,unit))
            records=[]
            for row in view['records']:
                last=row['events'][-1]['code'] if row['events'] else None
                records.append(dict(unit=row['unit'],revision=row['revision'],state=row['state'],reason=EVENT_LABELS.get(last,''),
                    attempts=row['attempts'],retryAt=row['retryAt'],retryDue=row['retryDue'],
                    storedBodyBytes=row['storedBodyBytes'],usage=row['usage'],
                    readbackAvailable=row['state']=='verified',canManage=bool(permissions[row['unit']]),canReplay=row['state']=='blocked' and last=='RETRY_BUDGET_EXHAUSTED',
                    canWithdraw=last!='LOCAL_WITHDRAWAL'))
            result={'records':records,'missingCount':len(view['missing']),'invalidCount':len(view['invalid'])}
        elif action=='readback':
            if command['unit'] not in permissions:
                db.rollback()
                return 403,{}
            result=readback(db,command['unit'],command['revision'])
        else:
            if not permissions.get(command['unit']):
                db.rollback()
                return 403,{}
            rev=operate(db,unit=command['unit'],revision=command['revision'],action=action,now=now)
            result={'revision':rev}
        db.commit()
        return 200,result
    except ValueError:
        db.rollback()
        return 409,{}
    except BaseException:
        db.rollback()
        raise

if __name__=='__main__':
    # mode=rw prevents constructing a new queue or grant registry by accident.
    db=sqlite3.connect(Path(sys.argv[1]).resolve().as_uri()+'?mode=rw',uri=True)
    try:
        body=sys.stdin.buffer.read(2049)
        status,result=handle(db,json.loads(body),int(time.time())) if len(body)<=2048 else (413,{})
        print(json.dumps({'status':status,'body':result},ensure_ascii=False))
    finally: db.close()
