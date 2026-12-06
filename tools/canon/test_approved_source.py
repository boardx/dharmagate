import hashlib
import json
import os
from email.message import Message
from pathlib import Path
import sqlite3
import tempfile
import unittest

from approved_source import open_queue
from intake_operations import operate

BODY = b'synthetic-body'
def pin(unit):
    return dict(unit=unit,sourceURL='https://source.invalid/allowed/'+unit,work='fixture',version='v1',
                rightsRevision='permit1',license='synthetic fixture only',provenance='local transport simulation',
                sha256=hashlib.sha256(BODY).hexdigest(),bytes=len(BODY),
                actions=dict(download=True,display=False,search=False,rag=False,embedding=False,training=False))

class SourceTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.file=Path(self.temp.name)/'queue.db'
        self.a,self.b=pin('T01n0001'),pin('T01n0002')
        self.rules=[dict(host='source.invalid',minimumIntervalSeconds=3,rulesReference='Local simulated source policy',
                         resources=[self.a,self.b])]
        self.now=100
        self.allow=True
        self.steps=[]
        self.calls=[]
        self.connect_queue()
    def connect_queue(self):
        self.db=sqlite3.connect(self.file)
        self.addCleanup(self.db.close)
        self.queue=open_queue(self.db,self.rules,admit=lambda _:self.allow,clock=lambda:self.now,connect=self.connect)
    def connect(self,host,timeout):
        case=self
        class Connection:
            def request(self,method,target,headers):
                case.calls.append(dict(host=host,method=method,target=target,headers=headers,at=case.now))
            def getresponse(self):
                response=self
                self.status, raw, self.parts=case.steps.pop(0)
                self.headers=Message()
                for k,v in raw.items():self.headers[k]=v
                return response
            def read1(self,size):
                if not self.parts:return b''
                part=self.parts.pop(0)
                if isinstance(part,Exception):raise part
                case.assertLessEqual(len(part),size)
                return part
            def close(self):pass
        return Connection()
    def step(self,record):
        return self.queue.step(record['unit'],1)
    def test_429_timeout_restart_resume_and_shared_source_pacing(self):
        self.queue.enqueue(self.a);self.queue.enqueue(self.b)
        self.steps=[(429,{'Retry-After':'12'},[]),
                    (200,{'ETag':'"s1"'},[BODY[:5],TimeoutError()]),
                    (206,{'ETag':'"s1"','Content-Range':f'bytes 5-{len(BODY)-1}/{len(BODY)}'},[BODY[5:]])]
        self.assertEqual(self.step(self.a),'backoff')
        self.now=102
        self.assertEqual(self.step(self.b),'backoff')
        self.assertEqual(len(self.calls),1)
        self.now=112
        self.assertEqual(self.step(self.a),'backoff')
        self.db.close()
        self.connect_queue()
        self.assertEqual(self.db.execute('SELECT body FROM canon_source_chunks').fetchone()[0],BODY[:5])
        self.now=114
        self.assertEqual(self.step(self.a),'backoff')
        self.now=116
        self.assertEqual(self.step(self.a),'verified')
        self.assertEqual(self.calls[-1]['headers']['Range'],'bytes=5-')
        self.assertEqual(self.calls[-1]['headers']['If-Range'],'"s1"')
        self.assertEqual(self.db.execute("SELECT body FROM canon_intake WHERE state='verified'").fetchone()[0],BODY)
        self.assertEqual(self.db.execute('SELECT count(*) FROM canon_source_chunks').fetchone()[0],0)
        if out:=os.getenv('DG012_EVIDENCE_DIR'):
            events=self.db.execute('SELECT unit,revision,attempt,code,at FROM canon_intake_events ORDER BY id').fetchall()
            (Path(out)/'source-trace.json').write_text(json.dumps(dict(simulated=True,sourceRules=self.rules,calls=self.calls,events=events,
                verifiedSha256=hashlib.sha256(BODY).hexdigest()),indent=2)+'\n')
    def test_pin_scope_denials_and_no_redirect_or_authentication(self):
        for i,status in enumerate([301,401,402,403]):
            self.now+=30
            self.a['version']='v'+str(i)
            self.connect_queue()
            revision=self.queue.enqueue(self.a,expected_revision=i or None)
            self.steps=[(status,{'Location':'https://other.invalid/private'},[AssertionError('Forbidden body read')])]
            self.assertEqual(self.queue.step(self.a['unit'],revision),'blocked')
        self.assertEqual(len(self.calls),4)
        self.assertTrue(all('Authorization' not in c['headers'] and 'Cookie' not in c['headers'] for c in self.calls))
        unauthorized={**self.b,'sourceURL':self.b['sourceURL']+'-not-approved'}
        self.queue.enqueue(unauthorized)
        self.assertEqual(self.step(unauthorized),'blocked')
        self.assertEqual(len(self.calls),4)
    def test_partial_withdrawal_and_changed_validator(self):
        self.queue.enqueue(self.a)
        self.steps=[(200,{'ETag':'"old"'},[BODY[:3],TimeoutError()]),
                    (206,{'ETag':'"different"','Content-Range':'bytes 3-13/14'},[AssertionError('No read')])]
        self.assertEqual(self.step(self.a),'backoff')
        self.now+=10
        self.assertEqual(self.step(self.a),'blocked')
        self.assertEqual(self.db.execute('SELECT count(*) FROM canon_source_chunks').fetchone()[0],0)
        self.queue.enqueue(self.b)
        self.now+=10
        self.steps=[(200,{'ETag':'"one"'},[BODY[:3],TimeoutError()])]
        self.assertEqual(self.step(self.b),'backoff')
        operate(self.db,unit=self.b['unit'],revision=1,action='withdraw',now=self.now)
        self.assertEqual(self.db.execute('SELECT count(*) FROM canon_source_chunks').fetchone()[0],0)
    def test_slow_response_times_out_and_resumes_from_confirmed_bytes(self):
        import http.client
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        import threading
        import time
        from unittest.mock import patch
        ranges = []

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                header = self.headers.get('Range')
                ranges.append(header)
                start = int(header[6:-1]) if header else 0
                self.send_response(206 if header else 200)
                self.send_header('ETag', '"stable"')
                self.send_header('Content-Length', str(len(BODY)-start))
                if header:
                    self.send_header('Content-Range', f'bytes {start}-{len(BODY)-1}/{len(BODY)}')
                self.end_headers()
                if header:
                    self.wfile.write(BODY[start:])
                    return
                try:
                    self.wfile.write(BODY[:3])
                    for b in BODY[3:]:
                        time.sleep(0.08)
                        self.wfile.write(bytes([b]))
                except (BrokenPipeError, ConnectionResetError):
                    pass

        with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                connect = lambda host, timeout: http.client.HTTPConnection(*server.server_address, timeout=timeout)
                self.queue=open_queue(self.db,self.rules,admit=lambda _:True,clock=lambda:self.now,connect=connect)
                self.queue.enqueue(self.a)
                with patch('approved_source.RESPONSE_DEADLINE_SECONDS',0.4,create=True):
                    self.assertEqual(self.step(self.a),'backoff')
                checkpoint = self.db.execute('SELECT sum(length(body)) FROM canon_source_chunks').fetchone()[0]
                self.assertGreaterEqual(checkpoint,3)
                self.assertLess(checkpoint,len(BODY))
                self.assertEqual(self.db.execute('SELECT code FROM canon_intake_events ORDER BY id DESC LIMIT 1').fetchone()[0],'SOURCE_TIMEOUT')
                self.assertEqual(self.db.execute('SELECT count(*) FROM canon_intake_claims').fetchone()[0],0)
                self.now+=10
                self.assertEqual(self.step(self.a),'verified')
                self.assertEqual(ranges,[None,f'bytes={checkpoint}-'])
                meter = self.db.execute('SELECT attempt,returned_bytes,hashed_bytes FROM canon_intake_meter ORDER BY attempt')
                self.assertEqual(meter.fetchall(),[(1,None,0),(2,len(BODY),len(BODY))])
                self.assertEqual(self.db.execute('SELECT body,attempts FROM canon_intake').fetchone(),(BODY,2))
            finally:
                server.shutdown()
                thread.join()

    def test_weak_validator_restarts_full_transfer_and_rechecks_current_grant(self):
        self.queue.enqueue(self.a)
        self.steps=[(200,{'ETag':'W/"weak"'},[BODY[:3],TimeoutError()]),(200,{},[BODY])]
        self.assertEqual(self.step(self.a),'backoff')
        self.now+=10
        self.assertEqual(self.step(self.a),'verified')
        self.assertNotIn('Range',self.calls[-1]['headers'])
        self.allow=False
        self.assertEqual(self.step(self.a),'blocked')
        self.assertIsNone(self.db.execute('SELECT body FROM canon_intake').fetchone()[0])
    def test_rule_conflicts_and_unimplemented_policies_fail_before_any_request(self):
        for rule in [{**self.rules[0], 'disallowedPathPrefixes':['/allowed/']},
                     {**self.rules[0], 'unimplementedRestriction':True}]:
            with self.assertRaises(ValueError):
                open_queue(self.db,[rule],admit=lambda _:True,connect=self.connect)
        self.assertFalse(self.calls)
    def test_multi_day_retry_is_not_shortened_by_queue_retry_cap(self):
        self.queue.enqueue(self.a);self.queue.enqueue(self.b)
        self.steps=[(429,{'Retry-After':'200000'},[])]
        self.assertEqual(self.step(self.a),'backoff')
        self.now+=100000
        self.assertEqual(self.step(self.b),'backoff')
        self.assertEqual(len(self.calls),1)

if __name__=='__main__':unittest.main()
