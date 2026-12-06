import json
import tempfile
import unittest
from pathlib import Path

from measure_yard_capacity import run_ladder


class LadderReportTest(unittest.TestCase):
    def test_interrupted_second_stage_keeps_first_and_discloses_unknowns(self):
        called=[]
        def stage(rooms):
            called.append(rooms)
            if rooms==3:
                raise KeyboardInterrupt()
            return {'passed': True, 'actualParticipants': 48}

        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'report.json'
            with self.assertRaises(KeyboardInterrupt):
                run_ladder({'stages':[]},path,stage)
            report=json.loads(path.read_text())
        self.assertEqual(called,[2,3])
        self.assertEqual(report['stoppedAt'],{'rooms':3,'reason':'KeyboardInterrupt'})
        self.assertEqual([a['outcome'] for a in report['attempts']],['passed','interrupted'])
        self.assertEqual([a['actualParticipants'] for a in report['attempts']],[48,None])
        self.assertEqual([a['plannedSockets'] for a in report['attempts']],[48,72])
        for a in report['attempts']:
            self.assertGreaterEqual(a['elapsedMs'],0)
            self.assertIsNone(a['cloudAccountQuota'])
            self.assertIsNone(a['cloudBilledCost'])

    def test_failed_checks_stop_ladder_without_claiming_target_load(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'report.json'
            with self.assertRaises(SystemExit):
                run_ladder({'stages':[]},path,lambda rooms:{'passed':False,'actualParticipants':17})
            report=json.loads(path.read_text())
        self.assertEqual(len(report['attempts']),1)
        self.assertEqual(report['attempts'][0]['outcome'],'failed')
        self.assertEqual(report['attempts'][0]['actualParticipants'],17)
        self.assertEqual(report['stoppedAt'],{'rooms':2,'reason':'stage-checks-failed'})

    def test_timeout_records_failed_attempt_without_a_measured_stage(self):
        def timeout(rooms):
            raise TimeoutError()
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'report.json'
            with self.assertRaises(TimeoutError):
                run_ladder({'stages':[]},path,timeout)
            report=json.loads(path.read_text())
        self.assertEqual(report['stages'],[])
        self.assertEqual(report['stoppedAt'],{'rooms':2,'reason':'TimeoutError'})
        self.assertEqual(report['attempts'][0]['outcome'],'error')
        self.assertIsNone(report['attempts'][0]['actualParticipants'])
