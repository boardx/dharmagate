"""DG-71 reading at the oak-grove stop, in both walking and text modes."""
import hashlib
import json
import os
from pathlib import Path
import unittest

from playwright.sync_api import expect
import test_first_visit
from test_walk_ground import PROBE
from test_walk_read_return import POSE


class DeerParkScripture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_source_and_scene_return(self):
        output = Path(os.environ['DEER_PARK_EVIDENCE']) if os.environ.get('DEER_PARK_EVIDENCE') else None
        if output:
            output.mkdir(exist_ok=True, parents=True)
        results = []
        for lang, touch in [('en', False), ('zh', True)]:
            context = self.browser.new_context(viewport={'width':390 if touch else 850,'height':820},has_touch=touch,is_mobile=touch)
            with self.subTest(lang=lang), context:
                page = context.new_page()
                page.add_init_script(script=PROBE)
                lookup = '鹿苑寺' if touch else 'Deer Park'
                page.goto(self.base+'/monastery/earth?lang='+lang+'&q='+lookup+'&walk=available')
                page.locator('#DG-71 [data-site-primary]').click()
                expect(page.locator('#walk-evidence-map + dd')).to_contain_text('117.07368')
                expect(page.locator('#walk-evidence-height + dd')).to_contain_text('400')
                expect(page.locator('#source-deer-park-visit a').last).to_have_attribute('href','https://deerparkmonastery.org/visit/')
                # Use the existing first-person route and the map's own stop links.
                notes = page.locator('#route-text-link')
                notes.click()
                page.locator('[data-route-direction=next]').click()
                excerpt = page.locator('[data-canyon-scripture]')
                excerpt.locator('summary').click()
                expect(excerpt).to_contain_text('AN 5.29:1.1–1.2')
                ptext = excerpt.locator('[data-pali-passage]').inner_text()
                translation = excerpt.locator('[data-scripture-translation]').inner_text()
                expect(excerpt).to_contain_text('SuttaCentral')
                expect(excerpt.locator('a').first).to_have_attribute('href','https://suttacentral.net/an5.29/en/sujato#1.1')
                expect(page.locator('#route-sources')).to_contain_text('Oak Grove')
                if output:
                    excerpt.screenshot(path=str(output/(lang+'-scripture.png')))
                page.locator('[data-return-stop]').click()
                page.locator('#campus-start').click()
                canvas = page.locator('#campus-canvas')
                expect(canvas).to_have_attribute('data-stop','visit-1')
                page.wait_for_function('window.groundFrames?.length>0')
                before = canvas.evaluate(POSE)
                raw_before = page.evaluate('groundFrames.at(-1)')
                page.locator('#visit-note').click()
                expect(page.locator('#observation-title')).to_contain_text('经行' if touch else 'Walking meditation')
                observation = page.locator('[data-canyon-scripture]')
                observation.locator('summary').click()
                expect(observation.locator('[data-pali-passage]')).to_have_text(ptext)
                page.go_back()
                expect(canvas).to_be_visible()
                expect(canvas).to_have_attribute('data-stop','visit-1')
                page.wait_for_function('window.groundFrames?.length>0')
                after = canvas.evaluate(POSE)
                raw_after = page.evaluate('groundFrames.at(-1)')
                self.assertEqual(before,after)
                self.assertEqual(raw_before,raw_after)
                page.locator('#campus-close').click()
                expect(canvas).to_be_hidden()
                results.append(dict(lang=lang,touch=touch,reading='an5.29:1.1–1.2',pali=ptext,translation=translation,
                    observedPose=before,rawWebGLBefore=raw_before,rawWebGLAfter=raw_after,sceneClosed=True))
        if output:
            (output/'reading.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')

    def test_no_scripts_text_reading(self):
        with self.browser.new_context(java_script_enabled=False,viewport={'width':390,'height':820}) as context:
            page=context.new_page()
            page.goto(self.base+'/monastery/earth?lang=en&q=DG-71')
            page.locator('#DG-71 [data-site-primary]').click()
            expect(page.locator('#campus-start')).to_be_hidden()
            page.locator('#route-text-link').click()
            page.locator('[data-route-direction=next]').click()
            page.locator('[data-canyon-scripture] summary').click()
            expect(page.locator('[data-pali-passage]')).to_be_visible()
            page.locator('[data-return-stop]').click()
            self.assertIn('stop=2',page.url)
            self.assertTrue(page.url.endswith('#stop-visit-1'))

    def test_source_bytes(self):
        if 'DEER_PARK_SOURCE_DIR' not in os.environ:
            self.skipTest('Pass pinned publisher files in DEER_PARK_SOURCE_DIR to verify literal segments')
        directory = Path(os.environ['DEER_PARK_SOURCE_DIR'])
        code = (Path(__file__).resolve().parents[2]/'apps/web/src/earth/deer-park-reading.mjs').read_text()
        for name,digest in [('pali','deac9fbcc2828aa8e4f9f18f1d5e202948943bff32f0834f6e1fd1f65d7f23d9'),
                            ('en','db40919c0f58a5ce8f8dfdcd87c057010e09d17ef9c5522854e1f0f1a60a753c')]:
            raw = (directory/(name+'.json')).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(),digest)
            rows = json.loads(raw)
            self.assertIn(' '.join(rows['an5.29:'+n].strip() for n in ['1.1','1.2']),code)


if __name__=='__main__':
    unittest.main()
