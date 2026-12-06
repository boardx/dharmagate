"""Development checks against supplied private inputs. Writes fixtures only in a temporary directory."""
import csv
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

from checklist_recovery import reconcile, restore, snapshot, FILES, CROSSWALK


class ChecklistRecoveryTest(unittest.TestCase):
    def setUp(self):
        self.rows = list(csv.DictReader(io.StringIO(RECEIPT.decode('utf-8-sig'), newline='')))

    def csv(self):
        output = io.StringIO(newline='')
        writer = csv.DictWriter(output, fieldnames=list(self.rows[0]))
        writer.writeheader()
        writer.writerows(self.rows)
        return output.getvalue().encode('utf-8-sig')

    def test_lossless_restore_and_exclusive_destinations(self):
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            target = work / 'private.zip'
            info = snapshot(SOURCE, RECEIPT, target)
            bundle = target.read_bytes()
            self.assertEqual(info['bundleSHA256'], hashlib.sha256(bundle).hexdigest())
            restored = work / 'recovered'
            actual = restore(bundle, info['bundleSHA256'], restored)
            self.assertEqual(actual, reconcile(SOURCE, RECEIPT))
            for name, contents in zip(FILES, (SOURCE, RECEIPT)):
                self.assertEqual((restored / name).read_bytes(), contents)
            with self.assertRaises(FileExistsError):
                snapshot(SOURCE, RECEIPT, target)
            with self.assertRaises(FileExistsError):
                restore(bundle, info['bundleSHA256'], restored)
            with self.assertRaises(ValueError):
                restore(bundle + b'changed', info['bundleSHA256'], work / 'invalid')
            self.assertFalse((work / 'invalid').exists())

    def test_optional_artifact_references_do_not_change_backup_or_count_duplicate_matches(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            artifact = work / 'private-original-name'
            artifact.write_bytes(b'synthetic linked material')
            row = self.rows[0]['清单编号']
            ref = (row, hashlib.sha256(artifact.read_bytes()).hexdigest(), artifact)
            plain = reconcile(SOURCE, RECEIPT)
            bundle = work / 'private.zip'
            report = snapshot(SOURCE, RECEIPT, bundle, [ref, ref])
            self.assertEqual(report['artifactCrosscheck'], {'referencedRows': 1, 'distinctMatches': 1,
                                                            'sessionUniverseConfirmed': False})
            self.assertEqual(report['developmentComplete'], plain['developmentComplete'])
            self.assertNotIn(artifact.name, json.dumps(report))
            contents = bundle.read_bytes()
            with zipfile.ZipFile(bundle) as archive:
                self.assertEqual(archive.namelist(), list(FILES))
            restored = work / 'restore'
            restore(contents, report['bundleSHA256'], restored, [ref])
            self.assertEqual((restored / FILES[1]).read_bytes(), RECEIPT)
            artifact.write_bytes(b'different')
            with self.assertRaises(ValueError):
                restore(contents, report['bundleSHA256'], work / 'invalid', [ref])
            self.assertFalse((work / 'invalid').exists())
            with self.assertRaises(ValueError):
                reconcile(SOURCE, RECEIPT, [('unknown-row', ref[1], artifact)])
            artifact.unlink()
            with self.assertRaisesRegex(ValueError, 'artifact unavailable'):
                reconcile(SOURCE, RECEIPT, [ref])

    def test_opt_in_crosswalk_reopens_known_matches_without_requiring_the_private_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            original = work / 'private-session-filename'
            original.write_bytes(b'unpublished original')
            checksum = hashlib.sha256(original.read_bytes()).hexdigest()
            ids = sorted(row['清单编号'] for row in self.rows[:2])
            refs = [(identifier, checksum, original) for identifier in reversed(ids)]
            expected = [{'id': identifier, 'sha256': checksum} for identifier in ids]
            bundle = work / 'snapshot.zip'
            saved = snapshot(SOURCE, RECEIPT, bundle, refs + refs, keep_crosswalk=True)
            self.assertEqual(saved['snapshotReferences'], expected)
            original.unlink()
            reopened = restore(bundle.read_bytes(), saved['bundleSHA256'], work/'out')
            self.assertEqual(reopened['snapshotReferences'], expected)
            self.assertFalse(reopened['sessionUniverseConfirmed'])
            self.assertNotIn('artifactCrosscheck', reopened)
            self.assertEqual(json.loads((work/'out'/CROSSWALK).read_bytes()), expected)
            self.assertEqual((work/'out'/FILES[1]).read_bytes(), RECEIPT)
            with self.assertRaises(ValueError):
                snapshot(SOURCE, RECEIPT, work/'empty', keep_crosswalk=True)
            for invalid in [[], expected * 2, [{'id': 'unknown', 'sha256': checksum}],
                            [dict(expected[0], filename=str(original))]]:
                buffer = io.BytesIO()
                with zipfile.ZipFile(buffer, 'w') as archive:
                    for name, data in zip(FILES, [SOURCE, RECEIPT]):
                        archive.writestr(name, data)
                    archive.writestr(CROSSWALK, json.dumps(invalid))
                data = buffer.getvalue()
                with self.assertRaises(ValueError):
                    restore(data, hashlib.sha256(data).hexdigest(), work/'invalid')
                self.assertFalse((work/'invalid').exists())

    def test_independent_source_and_receipt_order(self):
        self.rows.reverse()
        self.assertEqual(reconcile(SOURCE, self.csv())['rows'], 437)

    def test_private_free_summary_keeps_site_children_separate_and_all_rounds_reconciled(self):
        report = reconcile(SOURCE, RECEIPT)
        self.assertFalse(report['sessionUniverseConfirmed'])
        groups = report['subsets']
        self.assertEqual(groups['original45']['rows'], 45)
        self.assertEqual(groups['sites81']['rows'], 81)
        rounds = report['rounds']
        self.assertEqual(set(rounds), {f'E{i:02d}' for i in range(1, 11)})
        self.assertEqual(sum(group['rows'] for group in rounds.values()), 437)
        self.assertEqual(sum(group['developmentComplete'] for group in rounds.values()), report['developmentComplete'])
        for column in ['云端开发进展', '开发计数状态']:
            before = self.rows[0][column]
            self.rows[0][column] = ' '
            with self.assertRaisesRegex(ValueError, 'development'):
                reconcile(SOURCE, self.csv())
            self.rows[0][column] = before

    def test_missing_duplicate_and_foreign_identifiers(self):
        originals = json.loads(SOURCE)
        for rows in [originals[:-1], originals + originals[:1], [dict(originals[0], id='alien')] + originals[1:]]:
            with self.assertRaises(ValueError):
                reconcile(json.dumps(rows).encode(), RECEIPT)

    def test_original_fields_and_development_evidence(self):
        for column in ['原清单正式验收状态', '原清单负责人', '原清单下一步', '名称及原状态']:
            before = self.rows[0][column]
            self.rows[0][column] += 'changed'
            with self.assertRaises(ValueError):
                reconcile(SOURCE, self.csv())
            self.rows[0][column] = before
        self.rows[0].update({'开发计数状态':'整项开发完成','整项完成证据':''})
        with self.assertRaises(ValueError):
            reconcile(SOURCE, self.csv())

    def test_preserves_extra_source_properties_and_receipt_columns(self):
        originals = json.loads(SOURCE)
        originals[0]['unmapped'] = {'lines': ['a', 'b']}
        source = json.dumps(originals, ensure_ascii=False, indent=4).encode()
        for row in self.rows:
            row['extension'] = 'a,\nb'
        receipt = self.csv()
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            bundle = work / 'private.zip'
            report = snapshot(source, receipt, bundle)
            restore(bundle.read_bytes(), report['bundleSHA256'], work / 'out')
            self.assertEqual((work/'out'/FILES[0]).read_bytes(), source)
            self.assertEqual((work/'out'/FILES[1]).read_bytes(), receipt)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Usage: checklist_recovery_test.py SOURCE-EXPORT.json RECEIPT.csv')
    SOURCE, RECEIPT = [Path(arg).read_bytes() for arg in sys.argv[1:]]
    unittest.main(argv=[sys.argv[0]], verbosity=2)
