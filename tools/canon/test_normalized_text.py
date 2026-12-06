"""DG-014. Local synthetic XML through byte admission, structural proof and normalized preview."""
import codecs
import copy
import hashlib
import json
import sqlite3
import unittest

from bounded_intake import Intake
from normalized_text import verify_view
from structured_reader import Rejected

UNIT = 'T99nSYNTH'
XML = '''<TEI xmlns="http://www.tei-c.org/ns/1.0" xml:id="T99nSYNTH" xml:lang="zh-Hant"><teiHeader/>
<text><body><div><p xml:id="p1">門门異异 神 神︀  Ａ  佛法<term xml:lang="sa-Latn">Dha\u0304rma</term>
<foreign xml:lang="pi-Latn">a\u0304ṃ — n\u0303!</foreign>原文尾
<note xml:id="fn" xml:lang="en">Footnote e\u0301 &amp; source</note>注後
<choice><orig>異</orig><reg>异</reg></choice><g ref="#unknown"/>末</p>
<lg><l>第一行</l><l>第二行</l></lg><table><row><cell xml:lang="sa-Latn">pa\u0304</cell><cell>原格</cell></row></table>
<ab xml:lang="">no assigned language</ab></div></body></text></TEI>'''


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def ingest(test, raw):
    db = sqlite3.connect(':memory:')
    test.addCleanup(db.close)
    service = Intake(db, hosts=['fixture.invalid'], fetch=lambda *a, **k: (200, {}, raw),
                     clock=lambda: 12, admit=lambda d: True)
    descriptor = {'unit': UNIT, 'sourceURL': 'https://fixture.invalid/unit.xml', 'bytes': len(raw),
                  'sha256': digest(raw), 'work': 'synthetic-work', 'version': 'test-v1',
                  'rightsRevision': 'local-only', 'license': 'synthetic', 'provenance': 'authored test',
                  'actions': dict(download=True, display=False, search=False, rag=False, embedding=False, training=False)}
    rev = service.enqueue(descriptor)
    test.assertEqual(service.step(UNIT, rev), 'verified')
    return db, service, rev


class NormalizedTextTests(unittest.TestCase):
    def test_mixed_structure_original_bytes_and_reversible_changes(self):
        raw = codecs.BOM_UTF16_LE + ('<?xml version="1.0" encoding="UTF-16"?>\r\n'
                                     + XML.replace('\n','\r\n')).encode('utf-16-le')
        db, service, rev = ingest(self, raw)
        structured = service.structured_preview(UNIT, rev, allow_derivative=lambda d: True)
        self.assertNotIn('normalizedText', structured)
        model = service.structured_preview(UNIT, rev, allow_derivative=lambda d: True, normalized_text=True)
        normalized = model.pop('normalizedText')
        self.assertEqual(model, structured)
        self.assertEqual(normalized['xml'], {'xmlVersion':'1.0','declaredEncoding':'UTF-16','rootLanguage':'zh-Hant',
                                            'encoding':'utf-16-le','bom':'utf-16-le'})
        self.assertEqual(db.execute('select body from canon_intake where unit=?',(UNIT,)).fetchone()[0], raw)
        proof = verify_view(raw, model, json.loads(json.dumps(normalized)))
        self.assertEqual(proof['sourceSha256'], digest(raw))
        self.assertEqual(proof['loggedChanges'], 4)
        by_source = {a['path']: a for a in model['sourceAtoms']}
        self.assertEqual(list(by_source), [s['sourcePath'] for s in normalized['slots']])
        for row in normalized['slots']:
            restored = row['text']
            for change in reversed(row['changes']):
                start, end = change['outputRange']
                self.assertEqual(restored[start:end], change['after'])
                self.assertIn(change['rule'], normalized['rulebook'])
                i,j=change['sourceRange']
                self.assertEqual(by_source[row['sourcePath']]['value'][i:j], change['before'])
                restored = restored[:start] + change['before'] + restored[end:]
            self.assertEqual(restored, by_source[row['sourcePath']]['value'])
            self.assertEqual(digest(restored.encode()), row['sourceSha256'])
        blocks = {b['path']: b for b in normalized['blocks']}
        get = lambda prefix: next(s for s in normalized['slots'] if s['text'].startswith(prefix))
        self.assertEqual(get('門')['text'], '門门異异 神 神︀  Ａ  佛法')
        self.assertEqual(get('門')['languageDeclaredAt'], '/TEI')
        self.assertEqual(get('Dha')['text'], 'Dha\u0304rma')
        self.assertEqual(get('āṃ')['language'], 'pi-Latn')
        self.assertEqual(get('原文尾')['language'], 'zh-Hant')
        self.assertEqual(get('Footnote')['text'],'Footnote é & source')
        self.assertEqual(blocks[get('Footnote')['blockPath']]['xmlId'],'fn')
        self.assertEqual(blocks[get('注後')['blockPath']]['xmlId'],'p1')
        self.assertNotEqual(get('第一行')['blockPath'],get('第二行')['blockPath'])
        self.assertNotEqual(get('pā')['blockPath'],get('原格')['blockPath'])
        self.assertTrue(blocks[get('pā')['blockPath']]['qname'].endswith('}cell'))
        self.assertIsNone(get('no assigned language')['language'])
        self.assertIn('/text/',get('no assigned language')['languageDeclaredAt'])
        self.assertFalse(model['flattenedBody'])
        self.assertNotIn('humanProofread',normalized)

    def test_encoding_declarations_and_tamper_recheck(self):
        small=XML[:XML.index('<text>')]+'<text><body><p>café</p></body></text></TEI>'
        for declared, codec, bom in [('UTF-8','utf-8',codecs.BOM_UTF8),('UTF-16BE','utf-16-be',codecs.BOM_UTF16_BE),
                                     ('ISO-8859-1','iso8859-1',b'')]:
            with self.subTest(codec=codec):
                raw=bom+('<?xml version="1.0" encoding="'+declared+'"?>'+small).encode(codec)
                _,service,rev=ingest(self,raw)
                model=service.structured_preview(UNIT,rev,allow_derivative=lambda _:True,normalized_text=True)
                view=model['normalizedText']
                self.assertEqual(view['xml']['encoding'],codec)
                self.assertEqual(view['xml']['declaredEncoding'],declared)
                verify_view(raw,model,view)
                for field in ('text','sourcePath','language','blockPath','changes'):
                    bad=copy.deepcopy(view)
                    bad['slots'][0][field]=None
                    with self.assertRaisesRegex(Rejected,'NORMALIZED_VIEW_MISMATCH'):
                        verify_view(raw,model,bad)
                with self.assertRaisesRegex(Rejected,'PROOF_INPUT_HASH'):
                    verify_view(raw+b' ',model,view)

    def test_revoked_during_processing_cannot_return_normalized_text(self):
        _,service,rev=ingest(self,XML.encode())
        for permission in ([False],[True,False]):
            states=iter(permission)
            with self.assertRaisesRegex(ValueError,'DERIVATIVE_PERMISSION'):
                service.structured_preview(UNIT,rev,allow_derivative=lambda _:next(states),normalized_text=True)


if __name__ == '__main__':
    unittest.main()
