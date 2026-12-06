"""Run the intake half of the isolated publication-gate development replay."""
import json
import sqlite3
import sys
from pathlib import Path

from bounded_intake import Intake
from intake_delivery import Deliveries
from intake_workbench import handle


def run(database, original, command, pin):
    now, responses = [100], [503, 200]
    def fetch(url, **_):
        if url != pin['sourceURL']:
            raise ValueError('UNREGISTERED_SOURCE')
        status = responses.pop(0)
        return status, {}, original.read_bytes() if status == 200 else b''
    with sqlite3.connect(database) as db:
        queue = Intake(db, hosts=['raw.githubusercontent.com'], fetch=fetch, clock=lambda: now[0], admit=lambda d: d == pin)
        deliveries = Deliveries(queue)
        if command == 'acquire':
            assert deliveries.submit('first-batch-source', pin) == 1
            first = deliveries.process('first-batch-source')
            assert first['state'] == 'backoff'
            now[0] = first['retryAt']
            assert deliveries.process('first-batch-source')['state'] == 'acknowledged'
            assert deliveries.process('first-batch-source')['state'] == 'acknowledged'
            assert not responses
            assert db.execute('SELECT COUNT(*) FROM canon_delivery_receipts WHERE unit=? AND revision=1',(pin['unit'],)).fetchone()[0] == 1
            db.execute('CREATE TABLE dev_intake_grants(subject TEXT, session TEXT,expires INTEGER,unit TEXT,manage INTEGER)')
            db.execute('INSERT INTO dev_intake_grants VALUES(?,?,?,?,1)', ('operator','a'*64,99999,pin['unit']))
            return
        if command != 'withdraw':
            raise ValueError('UNKNOWN_ACTION')
        payload = dict(action='withdraw', subject='operator', session='a'*64, unit=pin['unit'], revision=1)
        for _ in range(2):
            assert handle(db,payload,now[0]) == (200,{'revision':2})
        assert db.execute("SELECT COUNT(*) FROM canon_intake_events WHERE code='LOCAL_WITHDRAWAL'").fetchone()[0] == 1
        assert db.execute('SELECT state,body FROM canon_intake WHERE unit=?',(pin['unit'],)).fetchone() == ('blocked',None)


if __name__ == '__main__':
    run(sys.argv[1], Path(sys.argv[2]), sys.argv[3], json.load(sys.stdin))
