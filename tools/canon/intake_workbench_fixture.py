"""Local-only setup and readback for the workerd/SQLite development drill."""
import json
from pathlib import Path
import hashlib
import socket
import sqlite3
import sys
import time
from bounded_intake import Intake
from intake_delivery import Deliveries

db=sqlite3.connect(sys.argv[1])
unit='T08n0251'
try:
    if sys.argv[2]=='setup':
        queue=Intake(db,hosts=['fixture.invalid'],fetch=lambda *_,**__:(503,{},b''),clock=lambda:int(time.time()),admit=lambda _d:True,max_attempts=1)
        for key in (unit,'T08n0252','T08n0253','T08n0255'):
            pin={'unit':key,'sourceURL':'https://fixture.invalid/private-queue-url','sha256':hashlib.sha256(b'fixture').hexdigest(),
                'bytes':7,'work':'fixture','version':'v1','rightsRevision':'r1','license':'synthetic-only','provenance':'development',
                'actions':dict(download=True,display=False,search=False,rag=False,embedding=False,training=False)}
            queue.enqueue(pin)
        queue.step(unit,1)
        queue.max_attempts=3
        queue.fetch=lambda *_,**__: (503,{'Retry-After':'120'},b'')
        queue.step('T08n0253',1)
        def local_timeout(*_,**__):
            local, peer = socket.socketpair()
            with local, peer:
                local.settimeout(0.02)
                local.recv(1)
        queue.fetch=local_timeout
        assert queue.step('T08n0255',1)=='backoff'
        db.execute('CREATE TABLE dev_intake_grants(subject TEXT,session TEXT,expires INTEGER,unit TEXT,manage INTEGER,PRIMARY KEY(subject,session,unit))')
        for arg in sys.argv[3:]:
            user,stamp,manage=arg.split(',')
            for visible in (unit,'T08n0253','T08n0254','T08n0255'):
                db.execute('INSERT INTO dev_intake_grants VALUES(?,?,?,?,?)',(user,stamp,int(time.time())+600,visible,int(manage)))
    elif sys.argv[2]=='licensed':
        pin=json.load(sys.stdin)
        original=Path(sys.argv[3])/(pin['unit']+'.xml')
        body=original.read_bytes()
        assert pin['unit']=='T01n0008' and hashlib.sha256(body).hexdigest()==pin['sha256']
        queue=Intake(db,hosts=['raw.githubusercontent.com'],clock=time.time,admit=lambda p:p==pin,
            fetch=lambda url,**_: (200,{},body) if url==pin['sourceURL'] else (404,{},b''))
        deliveries=Deliveries(queue)
        assert deliveries.submit('licensed-original',pin)==1
        assert deliveries.process('licensed-original')['state']=='acknowledged'
        assert deliveries.process('licensed-original')['state']=='acknowledged'
        db.execute('INSERT INTO dev_intake_grants SELECT subject,session,expires,?,manage FROM dev_intake_grants WHERE unit=?',(pin['unit'],unit))
    elif sys.argv[2]=='corrupt':
        row=db.execute('SELECT body FROM canon_intake WHERE unit=?',(unit,)).fetchone()
        db.execute('UPDATE canon_intake SET body=? WHERE unit=?',(b'X'*len(row[0]),unit))
    elif sys.argv[2]=='run':
        queue=Intake(db,hosts=['fixture.invalid'],fetch=lambda *_,**__:(200,{},b'fixture'),clock=lambda:int(time.time()),admit=lambda _d:True)
        queue.step(unit,2)
    elif sys.argv[2]=='check':
        assert db.execute('SELECT revision,state,body FROM canon_intake WHERE unit=?',(unit,)).fetchone()==(3,'blocked',None)
        assert db.execute("SELECT count(*) FROM canon_intake_events WHERE code='REPLAY_REQUESTED'").fetchone()[0]==1
        assert db.execute("SELECT count(*) FROM canon_intake_events WHERE code='LOCAL_WITHDRAWAL'").fetchone()[0]==1
    elif sys.argv[2]=='revoke':
        db.execute("DELETE FROM dev_intake_grants WHERE subject='staff'")
    else:
        raise ValueError('unknown fixture operation')
    db.commit()
finally: db.close()
