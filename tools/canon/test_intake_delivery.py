import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

from bounded_intake import Intake
from intake_delivery import Deliveries


BODY=b'synthetic queue payload'
def pin():
    return dict(unit='T01n0001',sourceURL='https://source.invalid/checkpoint',bytes=len(BODY),sha256=hashlib.sha256(BODY).hexdigest(),
                work='synthetic-work',version='v1',rightsRevision='synthetic-grant',license='fixture',provenance='generated here',
                actions=dict(download=True,display=False,search=False,rag=False,embedding=False,training=False))


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)/'queue.db'
        self.rules=Path(folder.name)/'rules.json'
        self.rules.write_text(json.dumps([dict(host='source.invalid',rulesReference='local rules',minimumIntervalSeconds=3,resources=[pin()])]))
        self.db=sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.allowed=True
        self.calls=0
        self.error=False
        def fetch(*args,**kwargs):
            self.calls+=1
            if self.error:
                raise TimeoutError('simulated')
            return 200,{},BODY
        self.queue=Intake(self.db,hosts=['source.invalid'],fetch=fetch,admit=lambda _:self.allowed,clock=lambda:100,max_attempts=1)
        self.tasks=Deliveries(self.queue)
    def cli(self,*args):
        entry=Path(__file__).with_name('intake_delivery.py')
        proc=subprocess.run([sys.executable,str(entry),str(self.path),str(self.rules),*args],check=True,capture_output=True,text=True)
        return json.loads(proc.stdout)
    def test_durable_delivery_duplicate_write_ack_and_restart_after_worker_commit(self):
        first=self.cli('submit','local-1',pin()['unit'])
        duplicate=self.cli('submit','local-2',pin()['unit'])
        self.assertEqual(first['revision'],duplicate['revision'])
        self.assertEqual(self.queue.step(pin()['unit'],1),'verified') # Worker stopped before ack.
        self.assertEqual(self.cli('status','local-1')['state'],'awaiting_write_receipt')
        receipts=[self.cli('process',key) for key in ['local-1','local-2','local-1']]
        self.assertTrue(all(r['state']=='acknowledged' for r in receipts))
        self.assertTrue(all(r['writeReceipt']==receipts[0]['writeReceipt'] for r in receipts))
        self.assertEqual(self.db.execute('SELECT count(*) FROM canon_intake_versions').fetchone()[0],1)
        self.assertEqual(self.db.execute('SELECT count(*) FROM canon_delivery_receipts').fetchone()[0],1)
        self.assertEqual(self.calls,1)
        self.assertEqual(self.db.execute('SELECT body FROM canon_intake').fetchone()[0],BODY)
        with self.assertRaisesRegex(ValueError,'DELIVERY_ID_CONFLICT'):
            self.tasks.submit('local-1',{**pin(),'version':'other'},1)
        if out:=os.getenv('DG013_EVIDENCE_DIR'):
            (Path(out)/'local-delivery.json').write_text(json.dumps(dict(simulatedSource=True,submissions=[first,duplicate],
              acknowledgements=receipts,privateStoredBytes=len(BODY),observedLocalVersions=1),indent=2)+'\n')
    def test_transient_dead_letter_replay_rechecks_rights_on_dispatch_and_consumption(self):
        self.tasks.submit('first',pin())
        self.error=True
        dead=self.tasks.process('first')
        self.assertEqual(dead['failure'],dict(code='RETRY_BUDGET_EXHAUSTED',cause='SOURCE_TIMEOUT'))
        self.assertIsNone(dead['writeReceipt'])
        self.allowed=False
        with self.assertRaisesRegex(ValueError,'REPLAY_RIGHTS_DENIED'):
            self.tasks.replay('first','second')
        self.allowed=True
        replay=self.tasks.replay('first','second')
        self.assertEqual(self.tasks.replay('first','second'),replay)
        self.assertEqual(replay['revision'],2)
        self.assertEqual(self.tasks.status('first')['state'],'superseded')
        self.allowed=False
        denied=self.tasks.process('second')
        self.assertEqual(denied['failure']['cause'],'RIGHTS_WITHDRAWN')
        self.assertEqual(self.calls,1)
        self.assertIsNone(denied['writeReceipt'])
        if out:=os.getenv('DG013_EVIDENCE_DIR'):
            (Path(out)/'dead-letter-replay.json').write_text(json.dumps(dict(original=dead,replay=replay,
                deniedAtConsumption=denied,observedFetchCount=self.calls),indent=2)+'\n')
    def test_receipt_requires_actual_committed_data_and_permanent_failures_cannot_replay(self):
        self.tasks.submit('m',pin())
        self.assertEqual(self.tasks.process('m')['state'],'acknowledged')
        with self.db:
            self.db.execute('UPDATE canon_intake SET body=?',(b'corrupt',))
        self.assertEqual(self.tasks.status('m')['state'],'stored_object_mismatch')
        status=self.tasks.process('m')
        self.assertEqual(status['state'],'dead_letter')
        self.assertEqual(status['failure']['code'],'STORED_OBJECT_MISMATCH')
        with self.assertRaisesRegex(ValueError,'TRANSIENT_DEAD_LETTER'):
            self.tasks.replay('m','retry')
    def test_ack_failure_can_retry_without_another_fetch_or_spurious_success(self):
        self.tasks.submit('a',pin())
        with self.db:
            self.db.execute("""CREATE TRIGGER reject_ack BEFORE INSERT ON canon_delivery_receipts
                BEGIN SELECT RAISE(ABORT,'simulated receipt failure'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.tasks.process('a')
        self.assertEqual(self.tasks.status('a')['state'],'awaiting_write_receipt')
        with self.db:self.db.execute('DROP TRIGGER reject_ack')
        self.assertEqual(self.tasks.process('a')['state'],'acknowledged')
        self.assertEqual(self.calls,1)
    def test_approved_replay_acknowledges_once_even_when_reissued(self):
        self.tasks.submit('a',pin())
        self.error=True
        self.tasks.process('a')
        # Transaction must roll back both the underlying queue revision and the delivery row.
        with self.db:
            self.db.execute("""CREATE TRIGGER reject_message BEFORE INSERT ON canon_messages
                BEGIN SELECT RAISE(ABORT,'simulated registration failure'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.tasks.replay('a','b')
        self.assertEqual(self.tasks.status('a')['state'],'dead_letter')
        with self.db:self.db.execute('DROP TRIGGER reject_message')
        self.tasks.replay('a','b')
        self.error=False
        self.assertEqual(self.tasks.process('b')['state'],'acknowledged')
        self.assertEqual(self.tasks.process('b')['revision'],2)
        self.assertEqual(self.calls,2)

if __name__=='__main__':unittest.main()
