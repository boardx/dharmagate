"""Offline queue accounting checks using separate SQLite connections and synthetic bytes."""
import hashlib
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier, Event

import intake_usage
from bounded_intake import Intake, SCHEMA
from intake_operations import intake_snapshot, operate


BODY = b'catalogue fixture'


def source(unit):
    return dict(unit=unit, sourceURL='https://example.invalid/source', bytes=len(BODY),
                sha256=hashlib.sha256(BODY).hexdigest(), work='Fixture', version='v1',
                rightsRevision='a', license='fixture', provenance='synthetic',
                actions=dict(download=True, display=False, search=False, rag=False, embedding=False, training=False))


def runner(db, fetch=lambda *args, **kwargs: (200, {}, BODY)):
    return Intake(db, hosts=['example.invalid'], fetch=fetch, admit=lambda _: True, clock=lambda: 100)


class IntakeUsageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / 'queue.db'
        self.db = sqlite3.connect(self.path, isolation_level=None)
        self.addCleanup(self.db.close)
        self.unit = 'T01n0001'

    def test_budget_blocks_only_new_revision_and_preserves_replay_and_withdrawal(self):
        queue = runner(self.db, lambda *args, **kwargs: (503, {}, b''))
        queue.max_attempts = 1
        queue.enqueue(source(self.unit))
        self.assertEqual(queue.step(self.unit, 1), 'blocked')
        intake_usage.configure(self.db, None, 1)
        self.assertEqual(queue.enqueue(source(self.unit)), 1)
        with self.assertRaisesRegex(ValueError, 'PROCESSING_BUDGET'):
            queue.enqueue(source('T01n0002'))
        self.assertEqual(operate(self.db, unit=self.unit, revision=1, action='replay', now=100), 2)
        queue.fetch = lambda *args, **kwargs: (200, {}, BODY)
        self.assertEqual(queue.step(self.unit, 2), 'verified')
        self.assertEqual(queue.step(self.unit, 2), 'verified')
        changed = {**source(self.unit), 'version':'v2'}
        with self.assertRaisesRegex(ValueError, 'PROCESSING_BUDGET'):
            queue.enqueue(changed, 2)
        self.assertEqual(self.db.execute('SELECT body FROM canon_intake').fetchone(), (BODY,))
        self.assertEqual(operate(self.db, unit=self.unit, revision=2, action='withdraw', now=101), 3)
        before = intake_usage.budget_status(self.db)
        self.assertEqual((before['admittedBytes'], before['measuredProcessingUnits']), (len(BODY), 2))
        record, = intake_snapshot(self.db, units=[self.unit], now=102)['records']
        self.assertEqual(record['storedBodyBytes'], 0)
        self.assertEqual(record['usage']['revision']['processingUnits'], 0)
        total = record['usage']['allMeteredRevisions']
        self.assertGreaterEqual(total['knownProcessingMicros'], 0)
        self.assertEqual(total, dict(processingUnits=2, knownReturnedBodyBytes=len(BODY),
            attemptsWithoutBodyMeasurement=0, hashedBytes=len(BODY), attemptsWithoutTiming=0,
            knownProcessingMicros=total['knownProcessingMicros']))

    def test_legacy_receipts_are_not_promoted_to_observed_transfer_bytes(self):
        self.db.execute(SCHEMA)
        self.db.execute("INSERT INTO canon_intake VALUES(?,1,?,'verified',0,3,?)",
                        (self.unit, json.dumps(source(self.unit)), BODY))
        before, = intake_snapshot(self.db, units=[self.unit], now=100)['records']
        self.assertIsNone(before['usage'])
        self.assertEqual(before['storedBodyBytes'], len(BODY))
        q = runner(self.db)
        intake_usage.configure(self.db, len(BODY), None)
        self.assertEqual(q.enqueue(source(self.unit)), 1)
        after, = intake_snapshot(self.db, units=[self.unit], now=100)['records']
        self.assertEqual(after['unmeteredCurrentAttempts'], 3)
        self.assertEqual(after['usage']['allMeteredRevisions']['knownReturnedBodyBytes'], 0)
        self.assertEqual(intake_usage.budget_status(self.db)['admittedBytes'], len(BODY))

    def test_concurrent_admission_atomic_and_duplicate_calls_share_one_active_fetch(self):
        runner(self.db)
        intake_usage.configure(self.db, len(BODY), None)
        start = Barrier(2)
        def enqueue(unit):
            db = sqlite3.connect(self.path)
            try:
                q = runner(db)
                start.wait(timeout=5)
                try:
                    return q.enqueue(source(unit))
                except ValueError as exc:
                    return str(exc)
            finally:
                db.close()
        with ThreadPoolExecutor(2) as pool:
            self.assertCountEqual(pool.map(enqueue, [self.unit, 'T01n0002']), [1, 'NEW_TASK_ADMITTED_BYTE_BUDGET'])
        unit, = self.db.execute('SELECT unit FROM canon_intake').fetchone()
        started, release = Event(), Event()
        def first():
            db = sqlite3.connect(self.path)
            try:
                def fetch(*args, **kwargs):
                    started.set()
                    if not release.wait(5):
                        raise TimeoutError()
                    return 200, {}, BODY
                return runner(db, fetch).step(unit, 1)
            finally:
                db.close()
        with ThreadPoolExecutor(1) as pool:
            result = pool.submit(first)
            self.assertTrue(started.wait(5))
            try:
                self.assertEqual(runner(self.db, lambda *a, **kw: self.fail('duplicate fetch')).step(unit, 1), 'pending')
            finally:
                release.set()
            self.assertEqual(result.result(), 'verified')
        self.assertEqual(intake_usage.budget_status(self.db)['measuredProcessingUnits'], 1)

    def test_read_only_pre_timing_database_does_not_invent_or_migrate_history(self):
        q=runner(self.db)
        q.enqueue(source(self.unit))
        q.step(self.unit,1)
        self.db.execute('DROP TABLE canon_intake_elapsed')
        with sqlite3.connect(self.path.as_uri()+'?mode=ro',uri=True) as reader:
            old=intake_snapshot(reader,units=[self.unit],now=100)['records'][0]['usage']['revision']
        self.assertEqual(old['processingUnits'],1)
        self.assertIsNone(old['knownProcessingMicros'])
        self.assertEqual(old['attemptsWithoutTiming'],1)
        runner(self.db)
        self.assertEqual(intake_usage.task_usage(self.db,self.unit,1)['revision'],old)

    def test_two_different_sources_share_a_cross_connection_concurrency_limit(self):
        q = runner(self.db)
        q.enqueue(source(self.unit))
        second = 'T01n0002'
        q.enqueue(source(second))
        started, release = Event(), Event()
        def run_first():
            with sqlite3.connect(self.path) as conn:
                def fetch(*args, **kwargs):
                    started.set()
                    self.assertTrue(release.wait(5))
                    return 200, {}, BODY
                first = runner(conn, fetch)
                first.max_concurrent = 1
                return first.step(self.unit, 1)
        with ThreadPoolExecutor(1) as pool:
            result = pool.submit(run_first)
            self.assertTrue(started.wait(5))
            try:
                q.max_concurrent = 1
                q.fetch = lambda *a, **k: self.fail('concurrent request exceeded limit')
                self.assertEqual(q.step(second, 1), 'pending')
                self.assertEqual(intake_usage.task_usage(self.db, second, 1)['revision']['processingUnits'], 0)
            finally:
                release.set()
            self.assertEqual(result.result(), 'verified')
        q.fetch = lambda *a, **k: (200, {}, BODY)
        self.assertEqual(q.step(second, 1), 'verified')

    def test_withdraw_during_fetch_and_unavailable_body_measurement(self):
        q = runner(self.db)
        q.enqueue(source(self.unit))
        def withdraw(*args, **kwargs):
            operate(self.db, unit=self.unit, revision=1, action='withdraw', now=100)
            return 200, {}, BODY
        q.fetch = withdraw
        with self.assertRaisesRegex(ValueError, 'revision conflict'):
            q.step(self.unit, 1)
        rec, = intake_snapshot(self.db, units=[self.unit], now=101)['records']
        self.assertEqual(rec['state'], 'blocked')
        self.assertEqual(rec['storedBodyBytes'], 0)
        self.assertEqual(rec['usage']['allMeteredRevisions']['knownReturnedBodyBytes'], len(BODY))
        def timeout(*args, **kwargs):
            raise TimeoutError()
        q.fetch = timeout
        q.enqueue(source('T01n0002'))
        self.assertEqual(q.step('T01n0002', 1), 'backoff')
        stats = intake_usage.task_usage(self.db, 'T01n0002', 1)['revision']
        self.assertEqual(stats['attemptsWithoutBodyMeasurement'], 1)
        self.assertEqual(stats['processingUnits'], 1)

    def test_concurrent_admission_reserves_first_processing_unit_before_fetch(self):
        runner(self.db)
        intake_usage.configure(self.db, None, 1)
        barrier = Barrier(2)
        def enqueue(unit):
            db = sqlite3.connect(self.path, isolation_level=None)
            try:
                queue = runner(db)
                barrier.wait(5)
                try:
                    return unit, queue.enqueue(source(unit))
                except ValueError as error:
                    return unit, str(error)
            finally:
                db.close()
        with ThreadPoolExecutor(2) as pool:
            results = dict(pool.map(enqueue, [self.unit, 'T01n0002']))
        self.assertCountEqual(results.values(), [1, 'NEW_TASK_PROCESSING_BUDGET'])
        winner = next(unit for unit, result in results.items() if result == 1)
        queue = runner(self.db)
        self.assertEqual(queue.enqueue(source(winner)), 1)
        self.assertEqual(intake_usage.budget_status(self.db)['pendingFirstAttempts'], 1)
        self.assertEqual(operate(self.db, unit=winner, revision=1, action='withdraw', now=101), 2)
        self.assertEqual(intake_usage.budget_status(self.db)['pendingFirstAttempts'], 0)
        queue.enqueue(source('T01n0003'))
        self.assertEqual(queue.step('T01n0003', 1), 'verified')
        with self.assertRaisesRegex(ValueError, 'NEW_TASK_PROCESSING_BUDGET'):
            queue.enqueue(source('T01n0004'))
        self.assertEqual(self.db.execute("SELECT body FROM canon_intake WHERE unit='T01n0003'").fetchone(), (BODY,))

    def test_cli_updates_real_queue_and_reports_unknown_external_billing(self):
        q = runner(self.db)
        q.enqueue(source(self.unit))
        def cli(*args):
            command = [sys.executable, str(Path(__file__).with_name('intake_operations.py')), *args,
                       '--database', str(self.path)]
            return json.loads(subprocess.check_output(command, text=True))
        self.assertEqual(cli('set-budget','--max-admitted-bytes','unlimited','--max-processing-units','0'),
                         cli('budget'))
        with self.assertRaisesRegex(ValueError, 'PROCESSING_BUDGET'):
            q.enqueue(source('T01n0002'))
        q.step(self.unit, 1)
        data = cli('snapshot','--unit',self.unit)
        self.assertEqual(data['externalBilling'], {'model':None,'email':None})
        self.assertEqual(data['records'][0]['usage']['revision']['processingUnits'], 1)


if __name__ == '__main__':
    unittest.main()
