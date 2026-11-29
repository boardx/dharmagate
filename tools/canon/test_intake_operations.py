"""Necessary local development checks; no network or real source material."""
import hashlib
import sqlite3
import unittest

from bounded_intake import Intake
from intake_operations import intake_snapshot, render_intake_operations


class IntakeOperationsTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.response = (200, {}, b'synthetic')
        self.now = 100
        self.calls = 0

        def fetch(*_args, **_kwargs):
            self.calls += 1
            return self.response

        self.intake = Intake(
            self.db,
            hosts=['source.example.invalid'],
            fetch=fetch,
            clock=lambda: self.now,
            admit=lambda _descriptor: True,
        )
        self.units = [f'T08n025{index}' for index in range(1, 5)]
        for unit in self.units:
            self.intake.enqueue({
                'unit': unit,
                'sourceURL': 'https://source.example.invalid/fixed?private-reference=not-for-view',
                'sha256': hashlib.sha256(b'synthetic').hexdigest(),
                'bytes': 9,
                'work': 'Synthetic work',
                'version': 'fixed-v1',
                'rightsRevision': 'synthetic-rights-v1',
                'license': 'synthetic-fixture-only',
                'provenance': 'not a real source',
                'actions': dict(download=True, display=False, search=False, rag=False, embedding=False, training=False),
            })
        self.response = (429, {'Retry-After': '30'}, b'')
        self.intake.step(self.units[1], 1)
        self.response = (404, {}, b'')
        self.intake.step(self.units[2], 1)
        self.response = (200, {}, b'synthetic')
        self.intake.step(self.units[3], 1)

    def test_current_queue_groups_and_waiting_state_are_rendered_without_any_queue_mutation(self):
        before = self.db.execute('SELECT * FROM canon_intake ORDER BY unit').fetchall()
        calls = self.calls

        def readonly(action, *_args):
            writes = (sqlite3.SQLITE_INSERT, sqlite3.SQLITE_UPDATE, sqlite3.SQLITE_DELETE, sqlite3.SQLITE_CREATE_TABLE)
            return sqlite3.SQLITE_DENY if action in writes else sqlite3.SQLITE_OK

        self.db.set_authorizer(readonly)
        snapshot = intake_snapshot(self.db, units=self.units, now=100)
        self.assertEqual(snapshot['counts'], dict(pending=1, backoff=1, blocked=1, verified=1))
        self.assertEqual(snapshot['records'][1]['retryAt'], 130)
        self.assertFalse(snapshot['records'][1]['retryDue'])
        self.assertTrue(intake_snapshot(self.db, units=self.units, now=131)['records'][1]['retryDue'])
        page = render_intake_operations(snapshot)
        for state in ('pending', 'backoff', 'blocked', 'verified'):
            self.assertIn(f'href="#state-{state}"', page)
            self.assertIn(f'id="state-{state}"', page)
        self.assertIn('下载字节校验不等于可公开阅读', page)
        self.assertIn('未提供事件回执；不推断失败原因', page)
        self.assertNotIn('private-reference', page)
        self.assertNotIn('synthetic-fixture-only', page)
        self.assertNotIn('<script', page)
        self.assertEqual(self.calls, calls)
        self.assertEqual(self.db.execute('SELECT * FROM canon_intake ORDER BY unit').fetchall(), before)
        self.assertFalse(any(row['publicReadGranted'] or row['searchGranted'] or row['businessAccepted'] for row in snapshot['records']))

    def test_only_exact_revision_closed_event_fields_are_used_as_explanations(self):
        def events(_unit):
            return [
                dict(revision=0, attempt=1, code='SOURCE_TIMEOUT', time=99),
                dict(revision=1, attempt=1, code='HTTP_STATUS_REJECTED', time=100, rawException='PRIVATE_EVENT_CANARY'),
            ]

        snapshot = intake_snapshot(self.db, units=[self.units[2]], now=100, read_events=events)
        self.assertEqual(snapshot['records'][0]['eventStatus'], 'provided')
        self.assertEqual(snapshot['records'][0]['events'], [dict(code='HTTP_STATUS_REJECTED', attempt=1, time=100)])
        page = render_intake_operations(snapshot)
        self.assertIn('来源响应不符合要求', page)
        self.assertNotIn('PRIVATE_EVENT_CANARY', page)
        self.assertNotIn('来源超时', page)

    def test_missing_records_and_missing_event_service_are_distinct_from_current_job_failure(self):
        def unavailable(_unit):
            raise ValueError('PRIVATE_CALLBACK_CANARY')

        snapshot = intake_snapshot(self.db, units=[self.units[2], 'T08n0999'], now=100, read_events=unavailable)
        self.assertEqual(snapshot['missing'], ['T08n0999'])
        self.assertEqual(snapshot['records'][0]['eventStatus'], 'unavailable')
        page = render_intake_operations(snapshot)
        self.assertIn('事件回执暂时不可读取', page)
        self.assertIn('所选任务未找到：T08n0999', page)
        self.assertNotIn('PRIVATE_CALLBACK_CANARY', page)


if __name__ == '__main__':
    unittest.main()
