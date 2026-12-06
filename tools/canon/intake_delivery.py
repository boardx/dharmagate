"""Local SQLite delivery, acknowledgement and dead-letter handling for the private canon intake."""
import argparse
import hashlib
import json
import re
import sqlite3
import time

from approved_source import open_queue
from bounded_intake import Intake, record_event
from intake_operations import operate
from intake_usage import transaction


def digest(pin):
    return hashlib.sha256(json.dumps(pin, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def stored_matches(body, sha256, size):
    return isinstance(body,bytes) and len(body)==size and hashlib.sha256(body).hexdigest()==sha256


def message_id(value):
    if not isinstance(value,str) or not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}',value):
        raise ValueError('INVALID_MESSAGE_ID')
    return value


class Deliveries:
    def __init__(self, queue):
        self.queue, self.db = queue, queue.db
        with transaction(self.db):
            self.db.execute('''CREATE TABLE IF NOT EXISTS canon_messages(
                id TEXT PRIMARY KEY, unit TEXT NOT NULL, revision INTEGER NOT NULL, pin TEXT NOT NULL,
                replay_of TEXT, submitted INTEGER NOT NULL)''')
            self.db.execute('''CREATE TABLE IF NOT EXISTS canon_delivery_receipts(
                unit TEXT, revision INTEGER, sha256 TEXT NOT NULL, bytes INTEGER NOT NULL, verified_at INTEGER NOT NULL,
                PRIMARY KEY(unit,revision))''')
            self.db.execute('''CREATE TABLE IF NOT EXISTS canon_dead_letters(
                unit TEXT, revision INTEGER, code TEXT NOT NULL, cause TEXT NOT NULL, recorded INTEGER NOT NULL,
                PRIMARY KEY(unit,revision))''')

    def message(self, key):
        return self.db.execute('SELECT unit,revision,pin,replay_of FROM canon_messages WHERE id=?',
                               (message_id(key),)).fetchone()

    def submit(self, key, pin, expected_revision=None):
        message_id(key)
        fingerprint = digest(pin)
        with transaction(self.db):
            self.db.execute('UPDATE canon_messages SET id=id WHERE id=?',(key,))
            old = self.message(key)
            if old:
                if old[2]!=fingerprint or old[3] is not None:
                    raise ValueError('DELIVERY_ID_CONFLICT')
                return old[1]
            revision=self.queue.enqueue(pin,expected_revision=expected_revision)
            self.db.execute('INSERT INTO canon_messages VALUES (?,?,?,?,NULL,?)',
                            (key,pin['unit'],revision,fingerprint,int(self.queue.clock())))
        return revision

    def status(self,key):
        found=self.message(key)
        if not found:
            raise ValueError('DELIVERY_NOT_FOUND')
        unit,revision,_,parent=found
        job=self.db.execute('SELECT revision,state,retry_at,body FROM canon_intake WHERE unit=?',(unit,)).fetchone()
        receipt=self.db.execute('SELECT sha256,bytes,verified_at FROM canon_delivery_receipts WHERE unit=? AND revision=?',
                                (unit,revision)).fetchone()
        dead=self.db.execute('SELECT code,cause FROM canon_dead_letters WHERE unit=? AND revision=?',(unit,revision)).fetchone()
        if not job or job[0]!=revision:
            state='superseded'
        elif job[1]=='blocked':
            state='dead_letter' if dead else 'awaiting_failure_receipt'
        elif job[1]=='verified':
            state='awaiting_write_receipt'
            if receipt:
                state=('acknowledged' if stored_matches(job[3],receipt[0],receipt[1]) else 'stored_object_mismatch')
        else:
            state=job[1]
        return dict(message=key,unit=unit,revision=revision,state=state,replayOf=parent,
                    retryAt=job[2] if state=='backoff' else None,
                    writeReceipt=dict(sha256=receipt[0],bytes=receipt[1],verifiedAt=receipt[2],
                                      table='canon_intake',column='body') if receipt else None,
                    failure=dict(code=dead[0],cause=dead[1]) if dead else None)

    def process(self,key):
        status=self.status(key)
        if status['state']=='superseded':
            return status
        unit, revision = status['unit'],status['revision']
        # Includes the live admission check even for a redelivered verified job.
        self.queue.step(unit,revision)
        with transaction(self.db):
            self.db.execute('UPDATE canon_messages SET id=id WHERE id=?',(key,))
            job=self.db.execute('SELECT state,descriptor,body,attempts FROM canon_intake WHERE unit=? AND revision=?',
                                (unit,revision)).fetchone()
            if job:
                state,source,body,attempts=job
                pin=json.loads(source)
                now=int(self.queue.clock())
                if state=='verified':
                    code=None
                    if self.queue.admit(json.loads(source)) is not True:
                        code='RIGHTS_WITHDRAWN'
                    elif (digest(pin)!=self.message(key)[2] or not stored_matches(body,pin['sha256'],pin['bytes'])):
                        code='STORED_OBJECT_MISMATCH'
                    if code:
                        self.db.execute("UPDATE canon_intake SET state='blocked',body=NULL WHERE unit=? AND revision=?",
                                        (unit,revision))
                        record_event(self.db,unit,revision,attempts,code,now)
                        state='blocked'
                    else:
                        self.db.execute('INSERT OR IGNORE INTO canon_delivery_receipts VALUES(?,?,?,?,?)',
                                        (unit,revision,pin['sha256'],len(body),now))
                if state=='blocked':
                    events=self.db.execute('SELECT code FROM canon_intake_events WHERE unit=? AND revision=? ORDER BY id DESC LIMIT 2',
                                           (unit,revision)).fetchall()
                    code=events[0][0] if events else 'BLOCKED_WITHOUT_EVENT'
                    cause=events[1][0] if len(events)>1 and code=='RETRY_BUDGET_EXHAUSTED' else code
                    self.db.execute('INSERT OR IGNORE INTO canon_dead_letters VALUES(?,?,?,?,?)',(unit,revision,code,cause,now))
            result=self.status(key)
        return result

    def replay(self,key,new_key):
        message_id(new_key)
        if key==new_key:
            raise ValueError('DISTINCT_REPLAY_MESSAGE_REQUIRED')
        old=self.message(key)
        if not old:
            raise ValueError('DELIVERY_NOT_FOUND')
        unit,revision,pin_hash,_=old
        with transaction(self.db):
            self.db.execute('UPDATE canon_messages SET id=id WHERE id=?',(key,))
            existing=self.message(new_key)
            if existing:
                if existing!=(unit,revision+1,pin_hash,key):
                    raise ValueError('DELIVERY_ID_CONFLICT')
                return self.status(new_key)
            failure=self.db.execute('SELECT code FROM canon_dead_letters WHERE unit=? AND revision=?',(unit,revision)).fetchone()
            if failure!=('RETRY_BUDGET_EXHAUSTED',):
                raise ValueError('REPLAY_REQUIRES_TRANSIENT_DEAD_LETTER')
            descriptor=self.db.execute('SELECT descriptor FROM canon_intake WHERE unit=?',(unit,)).fetchone()
            if not descriptor or self.queue.admit(json.loads(descriptor[0])) is not True:
                raise ValueError('REPLAY_RIGHTS_DENIED')
            next_revision=operate(self.db,unit=unit,revision=revision,action='replay',now=int(self.queue.clock()))
            self.db.execute('INSERT OR IGNORE INTO canon_messages VALUES(?,?,?,?,?,?)',
                            (new_key,unit,next_revision,pin_hash,key,int(self.queue.clock())))
            if self.message(new_key)!=(unit,next_revision,pin_hash,key):
                raise ValueError('DELIVERY_ID_CONFLICT')
        return self.status(new_key)


def main():
    p=argparse.ArgumentParser(description='Operate the local durable canon intake queue')
    p.add_argument('database')
    p.add_argument('rules',help='Approved source rules JSON')
    sub=p.add_subparsers(dest='action',required=True)
    submit=sub.add_parser('submit')
    submit.add_argument('message')
    submit.add_argument('unit')
    submit.add_argument('--expected-revision',type=int)
    for name in ('process','status','replay'):
        cmd=sub.add_parser(name)
        cmd.add_argument('message')
        if name=='replay':
            cmd.add_argument('new_message')
    args=p.parse_args()
    def load():
        with open(args.rules,encoding='utf-8') as f:
            return json.load(f)
    rules=load()
    with sqlite3.connect(args.database) as db:
        if rules:
            queue=open_queue(db,rules,admit=lambda _:load()==rules)
        else:
            queue=Intake(db,hosts=['unconfigured.invalid'],fetch=None,admit=lambda _:False,clock=time.time)
        deliveries=Deliveries(queue)
        if args.action=='submit':
            pins=[pin for entry in rules for pin in entry['resources'] if pin['unit']==args.unit]
            if len(pins)!=1:
                p.error('Select one permitted unit version')
            deliveries.submit(args.message,pins[0],args.expected_revision)
            result=deliveries.status(args.message)
        elif args.action=='process':
            result=deliveries.process(args.message)
        elif args.action=='status':
            result=deliveries.status(args.message)
        else:
            result=deliveries.replay(args.message,args.new_message)
        print(json.dumps(result))

if __name__=='__main__':
    main()
