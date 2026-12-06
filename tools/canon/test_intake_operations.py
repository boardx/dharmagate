"""Necessary local development checks; no network or real source material."""
import hashlib
import json
import sqlite3
import unittest

from bounded_intake import Intake, create_https_fetch
from intake_operations import intake_snapshot, render_intake_operations, operate, persisted_events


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

    def test_audited_replay_can_only_recover_a_transient_dead_letter(self):
        unit = self.units[0]
        self.intake.max_attempts = 1
        self.response = (503, {}, b'')
        self.assertEqual(self.intake.step(unit, 1), 'blocked')
        self.assertEqual([e['code'] for e in persisted_events(self.db, unit)],
                         ['HTTP_SERVER_ERROR', 'RETRY_BUDGET_EXHAUSTED'])
        self.assertEqual(operate(self.db, unit=unit, revision=1, action='replay', now=101), 2)
        self.assertEqual(operate(self.db, unit=unit, revision=1, action='replay', now=102), 2)
        self.response = (200, {}, b'synthetic')
        self.assertEqual(self.intake.step(unit, 2), 'verified')
        self.assertEqual([e['code'] for e in persisted_events(self.db, unit)],
                         ['REPLAY_REQUESTED', 'VERIFIED'])
        self.assertEqual(operate(self.db, unit=unit, revision=2, action='withdraw', now=103), 3)
        self.assertEqual(operate(self.db, unit=unit, revision=1, action='replay', now=104), 2)
        with self.assertRaisesRegex(ValueError, 'REVISION_CONFLICT'):
            operate(self.db, unit=unit, revision=1, action='withdraw', now=104)
        with self.assertRaisesRegex(ValueError, 'ALREADY_WITHDRAWN'):
            operate(self.db, unit=unit, revision=3, action='withdraw', now=104)
        self.assertEqual(self.db.execute('SELECT state,body FROM canon_intake WHERE unit=?', (unit,)).fetchone(),
                         ('blocked', None))
        with self.assertRaisesRegex(ValueError, 'TRANSIENT_FAILURE'):
            operate(self.db, unit=unit, revision=3, action='replay', now=104)
        with self.assertRaisesRegex(ValueError, 'TRANSIENT_FAILURE'):
            operate(self.db, unit=self.units[2], revision=1, action='replay', now=104)

    def test_replay_rechecks_rights_and_withdrawal_beats_an_inflight_fetch(self):
        unit = self.units[0]
        self.intake.max_attempts = 1
        self.response = (429, {}, b'')
        self.intake.step(unit, 1)
        operate(self.db, unit=unit, revision=1, action='replay', now=101)
        self.intake.admit = lambda _: False
        calls = self.calls
        self.assertEqual(self.intake.step(unit, 2), 'blocked')
        self.assertEqual(self.calls, calls)
        self.assertEqual(persisted_events(self.db, unit)[-1]['code'], 'RIGHTS_WITHDRAWN')
        self.intake.admit = lambda _: True
        unit = self.units[1]
        self.now = 131
        def withdraw(*_args, **_kwargs):
            operate(self.db, unit=unit, revision=1, action='withdraw', now=131)
            return 200, {}, b'synthetic'
        self.intake.fetch = withdraw
        self.intake.max_attempts = 5
        with self.assertRaisesRegex(ValueError, 'revision conflict'):
            self.intake.step(unit, 1)
        self.assertEqual(self.db.execute('SELECT revision,state,body FROM canon_intake WHERE unit=?',
                                         (unit,)).fetchone(), (2, 'blocked', None))

    def test_verified_xml_is_structured_only_with_current_independent_permission(self):
        unit = self.units[0]
        raw = (f'<TEI xmlns="http://www.tei-c.org/ns/1.0" xml:id="{unit}"><teiHeader/>'
               '<text><body><lg><l>空</l></lg><table><row><cell>門</cell></row></table>'
               '<p>门<note xml:lang="en">note</note></p></body></text></TEI>').encode()
        descriptor = json.loads(self.db.execute('SELECT descriptor FROM canon_intake WHERE unit=?',
                                                 (unit,)).fetchone()[0])
        descriptor.update(sha256=hashlib.sha256(raw).hexdigest(), bytes=len(raw), version='v2')
        self.assertEqual(self.intake.enqueue(descriptor, 1), 2)
        versions = self.db.execute('SELECT revision,version,sha256 FROM canon_intake_versions WHERE unit=? ORDER BY revision', (unit,)).fetchall()
        self.assertEqual(versions, [(1, 'fixed-v1', hashlib.sha256(b'synthetic').hexdigest()),
                                    (2, 'v2', descriptor['sha256'])])
        self.response = 200, {}, raw
        self.intake.step(unit, 2)
        checks = iter([True, False])
        with self.assertRaisesRegex(ValueError, 'DERIVATIVE_PERMISSION'):
            self.intake.structured_preview(unit, 2, allow_derivative=lambda _: next(checks))
        model = self.intake.structured_preview(unit, 2, allow_derivative=lambda _: True)
        self.assertEqual([atom['value'] for atom in model['sourceAtoms']], ['空','門','门','note'])
        self.assertEqual(self.db.execute('SELECT body FROM canon_intake WHERE unit=?',
                                         (unit,)).fetchone()[0], raw)
        operate(self.db, unit=unit, revision=2, action='withdraw', now=105)
        with self.assertRaisesRegex(ValueError, 'VERIFIED_REVISION'):
            self.intake.structured_preview(unit, 2, allow_derivative=lambda _: True)

    def test_https_adapter_bounds_input_and_refuses_redirects(self):
        from email.message import Message
        calls = []
        class Connection:
            def __init__(self, host, timeout):
                calls.append((host, timeout))
            def request(self, method, target, headers):
                calls.append((method, target, headers))
            def getresponse(self):
                return self
            def read(self, n):
                calls.append(n)
                return b'synthetic'[:n]
            def close(self):
                calls.append('closed')
            status = 200
            headers = Message()
        fetch = create_https_fetch(['source.example.invalid'], connect=Connection)
        url = 'https://source.example.invalid/fixed?version=1'
        self.assertEqual(fetch(url, max_bytes=3, redirect='error'), (200, {}, b'synt'))
        self.assertEqual(calls, [('source.example.invalid', 15), ('GET', '/fixed?version=1',
                                 {'Accept-Encoding': 'identity'}), 4, 'closed'])
        Connection.status = 302
        calls.clear()
        self.assertEqual(fetch(url, max_bytes=5, redirect='error'), (302, {}, b''))
        self.assertEqual(len(calls), 3)
        for denied in ['https://outside.invalid/fixed', 'https://me@source.example.invalid/fixed']:
            with self.assertRaises(ValueError):
                fetch(denied, max_bytes=5, redirect='error')


if __name__ == '__main__':
    unittest.main()
