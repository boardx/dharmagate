"""No-script Tushita walk, distinct publisher references, and return to each named stop."""
import json
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
import test_first_visit


class TushitaTextReading(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_walk_without_scripts(self):
        samples=[]
        for lang in ['en','zh']:
            with self.subTest(lang=lang),self.browser.new_context(java_script_enabled=False,viewport={'width':390,'height':820}) as ctx:
                page=ctx.new_page()
                page.goto(self.base+'/monastery/earth?lang='+lang+'&q=DG-30&walk=available')
                page.locator('#DG-30 [data-site-primary]').click()
                expect(page.locator('#campus-start')).to_be_hidden()
                expect(page.locator('#walk-evidence-path + dd')).to_contain_text('443')
                expect(page.locator('#walk-evidence-map + dd')).to_contain_text('4432744989')
                expect(page.locator('#walk-evidence-terrain + dd')).to_contain_text('1,888' if lang=='en' else '1888')
                expect(page.locator('#source-tushita-heart-course a')).to_have_attribute('href','https://tushita.info/events/the-heart-sutra/')
                page.locator('#route-text-link').click()
                for n,(line,source) in enumerate([('0848c06','tushita-travel'),('0848c08','tushita-heart-course')],1):
                    read=page.locator('[data-tushita-reading]')
                    expect(read.locator('a').first).to_have_attribute('href','#source-'+source)
                    expect(page.locator('#source-'+source+' a')).to_be_visible()
                    href=read.locator('a[target="_blank"]').get_attribute('href')
                    self.assertEqual(href,'/canon/zh?unit=T08n0251&page=1#T08n0251%3A'+line)
                    samples.append(dict(lang=lang,stop=n,title=page.locator('#route-observation').inner_text(),line=line,source=source))
                    page.locator('[data-return-stop]').click()
                    self.assertIn('stop='+str(n),page.url)
                    self.assertTrue(page.url.endswith('stop-visit-'+str(n-1)))
                    if n==1:
                        page.locator('#route-text-link').click()
                        page.locator('[data-route-direction=next]').click()
        out=os.environ.get('TUSHITA_TEXT_EVIDENCE')
        if out:
            target=Path(out);target.mkdir(exist_ok=True,parents=True)
            (target/'text.json').write_text(json.dumps(samples,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    unittest.main()
