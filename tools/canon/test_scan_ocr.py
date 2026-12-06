import hashlib
import json
import http.client
import os
from urllib.parse import urlencode, urlsplit
import shutil
import sqlite3
from types import SimpleNamespace
from unittest.mock import patch
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scan_ocr import CATALOGUE, edit_distance, frame_source, model_files, recognize, require_single_page_text, run_scan

SCRIPT = Path(__file__).with_name('scan_ocr.py')


class OcrTest(unittest.TestCase):
    def test_institutional_frame_mapping_without_deriving_text(self):
        catalogue = json.loads(CATALOGUE.read_text())
        first = frame_source(catalogue, 'nijl-200019041', 'nijl-001')
        self.assertEqual((first['page'], first['volume'], first['sha256']),
                         (1, 'nijl-sequence', 'e2d66485653fd61728be0a878fccba4e729750512bf6c5d3e393c6990b159327'))
        frame = catalogue[1]['frames'][65]
        self.assertEqual(frame_source(catalogue, catalogue[1]['id'], frame['id'])['volume'], 'kyoto-02')
        for original, corrected, distance in [('ab', '', 2), ('義疎', '義疏', 1), ('abc', 'zabX', 2)]:
            self.assertEqual(edit_distance(original, corrected), distance)

    def test_catalogue_repage_during_recognition_rolls_back_and_allows_retry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = root / 'sheet'
            image.write_bytes(b'generated development sheet')
            frame = dict(id='sheet', label='sheet', sourceImageUrl='urn:sheet',
                         sha256=hashlib.sha256(image.read_bytes()).hexdigest(), bytes=image.stat().st_size)
            edition = dict(id='edition', versionLabel='edition-v1', attribution='developer',
                           sourceUrl='urn:edition', licenseUrl='urn:owned', frames=[frame],
                           volumes=[dict(id='volume', startPage=1, endPage=2)])
            catalogue = root / 'catalogue.json'
            catalogue.write_text(json.dumps([edition]))
            grant = root / 'grant.json'
            grant.write_text(json.dumps(dict(edition='edition', frame='sheet', sha256=frame['sha256'],
                sourceUrl='urn:edition', licenseUrl='urn:owned', revision='1', allowOfflineOcr=True)))
            args = SimpleNamespace(catalogue=catalogue, edition='edition', frame='sheet', grant=grant,
                image=image, language='eng', psm=6, threshold=90, term=[], usd_per_hour=None)
            db = sqlite3.connect(':memory:')
            self.addCleanup(db.close)
            db.execute('CREATE TABLE runs(id TEXT PRIMARY KEY, created, source, grant_json, settings, '
                       'text, words, flags, seconds, text_sha256)')

            def repage(*unused):
                edition['frames'].insert(0, {**frame, 'id':'front'})
                catalogue.write_text(json.dumps([edition]))
                return '', [], 0.01

            with patch('scan_ocr.model_files', return_value={'eng':image}), \
                    patch('scan_ocr.subprocess.run', return_value=SimpleNamespace(stdout='engine test')), \
                    patch('scan_ocr.recognize', side_effect=repage):
                with self.assertRaisesRegex(ValueError, 'catalogue frame changed'), db:
                    run_scan(db, args)
                self.assertEqual(db.execute('SELECT count(*) FROM runs').fetchone()[0], 0)
            with patch('scan_ocr.model_files', return_value={'eng':image}), \
                    patch('scan_ocr.subprocess.run', return_value=SimpleNamespace(stdout='engine test')), \
                    patch('scan_ocr.recognize', return_value=('', [], 0.01)) as recognize:
                with db:
                    result = run_scan(db, args)
                self.assertEqual(result['page'], 2)
                with db:
                    retry = run_scan(db, args)
                self.assertEqual(retry, {'run':result['run'], 'existing':True})
                recognize.assert_called_once()

    @unittest.skipUnless(shutil.which('tesseract'), 'Tesseract unavailable')
    def test_two_image_tiff_is_not_one_catalogue_page(self):
        from io import BytesIO
        from PIL import Image, ImageDraw
        if 'eng' not in subprocess.check_output(['tesseract', '--list-langs'], text=True).splitlines():
            self.skipTest('English OCR model unavailable')
        pages = []
        for caption in ('FIRST DHARMA', 'SECOND PAGE'):
            image = Image.new('L', (320, 80), 255)
            ImageDraw.Draw(image).text((12, 12), caption, fill=0)
            pages.append(image)
        contents = BytesIO()
        pages[0].save(contents, format='TIFF', save_all=True, append_images=pages[1:])
        with self.assertRaisesRegex(ValueError, 'multi-page OCR'):
            recognize(contents.getvalue(), 'eng', 6)
        with self.assertRaisesRegex(ValueError, 'multi-page OCR'):
            require_single_page_text('FIRST DHARMA\n\fSECOND PAGE\n')
        require_single_page_text('FIRST DHARMA\n')

    @unittest.skipUnless(shutil.which('tesseract'), 'Tesseract unavailable')
    def test_generated_page_engine_queue_revision_rights_and_usage(self):
        try:
            from PIL import Image, ImageDraw, ImageFont
            font = ImageFont.truetype('DejaVuSans.ttf', 48)
        except (ImportError, OSError):
            self.skipTest('sample-image font or Pillow unavailable')
        if 'eng' not in subprocess.check_output(['tesseract', '--list-langs'], text=True).splitlines():
            self.skipTest('English OCR model unavailable')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = Image.new('L', (860, 125), 255)
            ImageDraw.Draw(image).multiline_text((20, 6), 'LOCAL PAGE DHARMA\nSECOND LINE', font=font, fill=0)
            scan = root / 'sample.png'
            image.save(scan)
            original = scan.read_bytes()
            sha = hashlib.sha256(original).hexdigest()
            catalogue = root / 'catalogue.json'
            source = 'urn:dharmagate:self-authored-ocr-development-page'
            grant = dict(edition='self-authored', frame='sample-1', sha256=sha, sourceUrl=source,
                         licenseUrl='urn:dharmagate:owned-development-only', revision='dev-1', allowOfflineOcr=True)
            catalogue.write_text(json.dumps([{'id':grant['edition'], 'versionLabel':'development fixture',
                'sourceUrl':source, 'licenseUrl':grant['licenseUrl'], 'attribution':'DharmaGate test',
                'volumes':[{'id':'sheet', 'startPage':1, 'endPage':1}], 'frames':[{'id':grant['frame'],
                'sha256':sha, 'bytes':len(original), 'sourceImageUrl':source, 'label':'generated page 1'}]}]))
            rights = root / 'rights.json'
            rights.write_text(json.dumps(grant))

            def cli(*args, fail=None):
                run = subprocess.run([sys.executable, str(SCRIPT), '--catalogue', str(catalogue), '--db',
                                     str(root / 'local.sqlite'), *map(str, args)], text=True, capture_output=True)
                if fail:
                    self.assertNotEqual(run.returncode, 0)
                    self.assertIn(fail, run.stderr)
                    return
                self.assertEqual(run.returncode, 0, run.stderr)
                return json.loads(run.stdout)

            opts = ['scan', '--grant', rights, '--edition', grant['edition'], '--frame', grant['frame'], '--image', scan,
                    '--psm', 6, '--threshold', 100, '--term', 'DHARMA', '--term', 'LOTUS', '--usd-per-hour', 1]
            cli(*opts, '--language', 'missing_fixture_model', fail='missing Tesseract language')
            job = cli(*opts, '--language', 'eng')
            self.assertTrue(cli(*opts, '--language', 'eng')['existing'])
            details = ['--grant', rights, '--run', job['run']]
            receipt = cli('show', *details)
            eng = model_files('eng', 6)['eng']
            self.assertEqual(receipt['settings']['modelSha256'], {'eng':hashlib.sha256(eng.read_bytes()).hexdigest()})
            models = root / 'models'
            models.mkdir()
            (models / eng.name).write_bytes(eng.read_bytes() + b'\x00')
            alternate = subprocess.run([sys.executable, str(SCRIPT), '--catalogue', str(catalogue),
                '--db', str(root / 'local.sqlite'), *map(str, opts), '--language', 'eng'],
                capture_output=True, text=True, env={**os.environ,'TESSDATA_PREFIX':str(models)})
            self.assertEqual(alternate.returncode, 0, alternate.stderr)
            alternate_run = json.loads(alternate.stdout)['run']
            self.assertNotEqual(alternate_run, job['run'])
            self.assertNotEqual(cli('show','--grant',rights,'--run',alternate_run)['settings']['modelSha256'],
                                receipt['settings']['modelSha256'])
            current_queue = cli('queue', '--grant', rights)
            self.assertEqual(len(current_queue), 2)
            page_info = current_queue[0]
            self.assertEqual((page_info['page'], page_info['volume'], page_info['version']),
                             (1, 'sheet', 'development fixture'))
            self.assertIn('DHARMA', receipt['text'])
            self.assertGreater(len(receipt['words']), 0)
            self.assertEqual(receipt['source']['page'], 1)
            self.assertEqual(set(cli('queue')[0]['reasons']), {'low-confidence', 'terminology'})
            self.assertIsNone(cli('stats')['eng']['reviewedCharacterErrorRate'])
            absent = cli('sample', *details, '--image', scan, '--absent-on-page', '--reference', 'LOTUS',
                         '--reviewer', 'test-reader', '--from-revision', 0)
            self.assertTrue(absent['absentOnSourcePage'])
            self.assertFalse(absent['mismatch'])
            self.assertEqual(cli('stats')['eng']['absenceChecks'], 1)
            self.assertIsNone(cli('stats')['eng']['sampledTermErrorRate'])
            target = next(word for word in receipt['words'] if word['text'] == 'DHARMA')
            term = ['sample', *details, '--image', scan, '--box', *target['box'], '--reviewer', 'test-reader']
            mismatch = cli(*term, '--reference', 'DHARMO', '--from-revision', 0)
            self.assertEqual(mismatch['observed'], 'DHARMA')
            self.assertTrue(mismatch['mismatch'])
            self.assertEqual(cli('stats')['eng']['sampledTermErrorRate'], 1)
            self.assertEqual(cli('queue', '--terms')[0]['remainingTerms'], 1)
            cli(*term, '--reference', 'DHARMA', '--from-revision', 0, fail='newer revision')
            cli(*term, '--reference', 'DHARMA', '--from-revision', 1)
            self.assertEqual(cli('stats')['eng']['sampledTermErrorRate'], 0)
            self.assertEqual([entry['run'] for entry in cli('queue', '--terms')], [alternate_run])
            self.assertEqual(cli('stats')['eng']['terminologySamples'], 1)
            cli('sample', *details, '--image', scan, '--box', 2000, 0, 1, 1, '--reference', 'A',
                '--reviewer', 'test-reader', '--from-revision', 0, fail='outside the original page')
            corrected = root / 'corrected.txt'
            corrected.write_text(receipt['text'].replace('LOCAL', 'Local'))
            proof = ['review', *details, '--reviewer', 'synthetic-test', '--text', corrected]
            corrected.write_text(receipt['text']+'\f'+'SECOND PAGE')
            cli(*proof, '--from-revision', 0, fail='multi-page')
            corrected.write_text(receipt['text'].replace('LOCAL', 'Local'))
            self.assertEqual(cli(*proof, '--from-revision', 0)['characterEditsFromOcr'], 4)
            cli(*proof, '--from-revision', 0, fail='newer revision')
            corrected.write_text(receipt['text'])
            cli(*proof, '--from-revision', 1)
            self.assertEqual([entry['run'] for entry in cli('queue')], [alternate_run])
            state = cli('show', *details)
            self.assertEqual(len(state['reviews']), 2)
            self.assertTrue(state['reviews'][0]['diff'])
            self.assertEqual(state['text_sha256'], hashlib.sha256(receipt['text'].encode()).hexdigest())
            self.assertEqual(cli('stats')['eng']['runs'], 2)
            self.assertEqual(cli('stats')['eng']['reviewedCharacterErrorRate'], 0)
            desk = subprocess.Popen([sys.executable, str(SCRIPT), '--catalogue', str(catalogue), '--db',
                                    str(root / 'local.sqlite'), 'desk', *map(str,details), '--image', str(scan),
                                    '--reviewer', 'development-proofreader'], text=True, stdout=subprocess.PIPE)
            try:
                address = urlsplit(desk.stdout.readline().strip())
                self.assertEqual(address.hostname, '127.0.0.1')
                def request(path, data=None, host=None):
                    conn = http.client.HTTPConnection(address.hostname,address.port,timeout=10)
                    headers = {'Origin':'http://'+address.netloc,'Content-Type':'application/x-www-form-urlencoded'}
                    if host:
                        headers['Host']=host
                    try:
                        conn.request('GET' if data is None else 'POST',path,None if data is None else urlencode(data),headers)
                        response=conn.getresponse()
                        return response.status,response.read(),response.getheader('Cache-Control')
                    finally:
                        conn.close()
                status, sheet, cache=request(address.path)
                self.assertEqual((status,cache),(200,'private, no-store'))
                self.assertEqual(request(address.path,{'action':'review','revision':2,'text':'first\fsecond'})[0],400)
                with sqlite3.connect(root/'local.sqlite') as history:
                    history.execute('UPDATE reviews SET text=? WHERE run=? AND revision=2',('first\fsecond',job['run']))
                self.assertIn(job['run'],[item['run'] for item in cli('queue')])
                self.assertEqual(cli('stats')['eng']['reviewedRuns'],0)
                self.assertEqual(cli('show',*details)['reviews'][-1]['text'],'first\fsecond')
                with sqlite3.connect(root/'local.sqlite') as history:
                    history.execute('UPDATE reviews SET text=? WHERE run=? AND revision=2',(receipt['text'],job['run']))
                self.assertNotIn(job['run'],[item['run'] for item in cli('queue')])
                self.assertIn('版本 development fixture · 影像 sample-1',sheet.decode())
                self.assertIn('本页指定术语已全部抽检。',sheet.decode())
                self.assertIn('LOTUS · 全页缺词核对 · OCR 未识别到文字 · 相符',sheet.decode())
                self.assertIn('DHARMA · 原图区域',sheet.decode())
                self.assertNotIn('DHARMO · 原图区域',sheet.decode())
                self.assertEqual(request(address.path+'/image')[:2],(200,original))
                self.assertEqual(request(address.path,host='wrong.test')[0],404)
                if os.environ.get('DG029_BROWSER')=='1':
                    from playwright.sync_api import sync_playwright
                    with sync_playwright() as pw:
                        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
                        page=browser.new_page(viewport={'width':390,'height':800})
                        page.goto(address.geturl())
                        self.assertTrue(page.locator('img').evaluate('el => el.complete && el.naturalWidth > 0'))
                        self.assertGreaterEqual(receipt['text'].count('\n'),2)
                        self.assertEqual(page.get_by_label('校对文本',exact=False).input_value(), receipt['text'])
                        with page.expect_response(lambda res: res.request.method=='POST') as write:
                            page.get_by_role('button',name='保存校对修订').click()
                        self.assertEqual(write.value.status,303)
                        page.get_by_label('校对文本（当前修订 3）').wait_for()
                        latest = cli('show',*details)['reviews'][-1]
                        self.assertEqual(latest['text'],receipt['text'])
                        self.assertEqual(latest['diff'],[])
                        self.assertEqual(cli('stats')['eng']['characterEdits'],0)
                        page.get_by_label('OCR 词框与置信度').select_option(','.join(map(str,target['box'])))
                        self.assertTrue(page.locator('#region').is_visible())
                        self.assertIn(', '.join(map(str,target['box'])),page.locator('#region-status').inner_text())
                        page.get_by_label('独立读出的术语').fill('DHARMO')
                        page.get_by_role('button',name='记录术语抽样').click()
                        page.get_by_role('heading',name='扫描页校对').wait_for()
                        self.assertTrue(any(s['revision']==3 for s in cli('show',*details)['termSamples']))
                        self.assertEqual(page.locator('[data-pending-terms]').text_content(),'待核术语 · DHARMA')
                        sample_result = page.get_by_text('DHARMO · 原图区域',exact=False).text_content()
                        self.assertIn('OCR DHARMA · 有差异 · 修订 3',sample_result)
                        self.assertIn(job['run'],[entry['run'] for entry in cli('queue','--terms')])
                        new_text = '\n'+receipt['text'].replace('SECOND','SECOND!')
                        page.get_by_label('校对文本',exact=False).fill(new_text)
                        page.get_by_role('button',name='保存校对修订').click()
                        self.assertEqual(page.get_by_label('校对文本（当前修订 4）').input_value(),new_text)
                        self.assertEqual(cli('stats')['eng']['characterEdits'],2)
                        # Simulate a pre-fix browser revision, whose raw text, hash and audit stay intact.
                        legacy = new_text.replace('\n','\r\n')
                        with sqlite3.connect(root/'local.sqlite') as history:
                            history.execute('UPDATE reviews SET text=?,sha256=?,edits=?,characters=? WHERE run=? AND revision=4',
                                (legacy,hashlib.sha256(legacy.encode()).hexdigest(),edit_distance(receipt['text'],legacy),
                                 len(legacy),job['run']))
                        totals = cli('stats')['eng']
                        self.assertEqual((totals['characterEdits'],totals['referenceCharacters']),(2,len(new_text)))
                        self.assertEqual(cli('show',*details)['reviews'][-1]['text'],legacy)
                        browser.close()
                else:
                    self.assertEqual(request(address.path,{'action':'review','revision':2,'text':'LOCAL PAGE DHARMA'})[0],303)
                self.assertEqual(request(address.path,{'action':'review','revision':2,'text':'stale'})[0],409)
                rights.write_text(json.dumps({**grant,'allowOfflineOcr':False}))
                for path in (address.path,address.path+'/image'):
                    status,body,_=request(path)
                    self.assertEqual(status,400);self.assertNotIn(b'DHARMA',body)
            finally:
                desk.terminate();desk.wait(timeout=10);desk.stdout.close()
            rights.write_text(json.dumps({**grant, 'allowOfflineOcr':False}))
            self.assertEqual(cli('queue', '--grant', rights), [])
            self.assertEqual(cli('queue', '--terms', '--grant', rights), [])
            cli('show', *details, fail='permission required')
            cli(*term, '--reference', 'DHARMA', '--from-revision', 2, fail='permission required')
            cli(*proof, '--from-revision', 2, fail='permission required')
            self.assertEqual(original, scan.read_bytes())
            rights.write_text(json.dumps(grant))
            book = json.loads(catalogue.read_text())[0]
            book['frames'].insert(0, {**book['frames'][0], 'id':'front'})
            book['volumes'][0]['endPage'] = 2
            catalogue.write_text(json.dumps([book]))
            self.assertEqual(cli('queue'), [])
            self.assertEqual(cli('queue', '--terms', '--grant', rights), [])
            moved = cli(*opts, '--language', 'eng')
            self.assertEqual([(r['run'],r['page']) for r in cli('queue', '--grant', rights)],
                             [(moved['run'], 2)])
            self.assertEqual(cli('stats')['eng']['runs'], 3)
            scan.write_bytes(original[:-1] + bytes([original[-1] ^ 1]))
            cli(*opts, '--language', 'eng', fail='SHA-256 differs')


if __name__ == '__main__':
    unittest.main()
