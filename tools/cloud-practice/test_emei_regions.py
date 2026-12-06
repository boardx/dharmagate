"""Walk both Emei samples from the regional profile, including the mid-slope reading return."""
import json
import os
from pathlib import Path
import re
import unittest
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect
import test_first_visit


class EmeiRegionWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_region_profile_and_two_ground_views(self):
        page=self.browser.new_page(viewport={'width':800,'height':720})
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth/sites/DG-01?lang=en&region=asia&from=map#visit-areas')
        canvas=page.locator('#campus-canvas')
        diagram=page.locator('#emei-region')
        evidence=os.environ.get('EMEI_REGION_EVIDENCE')
        if evidence:Path(evidence).mkdir(parents=True,exist_ok=True)
        records=[]
        for area,point,turn in [('foothill','baoguo',-215),('summit','huazang',225)]:
            diagram.locator('[data-region-target='+area+']').click()
            expect(diagram).to_have_attribute('data-current-area',area)
            expect(page.locator('[data-emei-area]')).to_have_attribute('data-emei-area',area)
            self.assertEqual(parse_qs(urlsplit(page.url).query)['point'],[point])
            page.locator('#campus-start').click()
            expect(canvas).to_be_focused()
            samples=[]
            for stop in ['visit-0','visit-1']:
                page.keyboard.down('w')
                try:
                    expect(canvas).to_have_attribute('data-stop',stop,timeout=17000)
                finally:page.keyboard.up('w')
                page.wait_for_timeout(320)
                samples.append(canvas.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.ground]'))
                if (area,stop) in [('foothill','visit-0'),('summit','visit-1')]:
                    rect=canvas.bounding_box()
                    x,y=rect['x']+rect['width']/2,rect['y']+rect['height']/2
                    pitch=45 if area=='summit' else -12
                    def look(dx,dy):
                        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+dx,y+dy);page.mouse.up()
                    look(turn,pitch)
                    if evidence:canvas.screenshot(path=str(Path(evidence)/(area+'-outlook.png')))
                    look(-turn,-pitch)
            self.assertGreater(samples[1][2],samples[0][2]+.7)
            page.keyboard.down('s')
            try:expect(canvas).to_have_attribute('data-stop','visit-0',timeout=17000)
            finally:page.keyboard.up('s')
            records.append({'area':area,'point':point,'walked':samples,'returned':'visit-0'})
            page.locator('[data-region-return]').click()
            expect(diagram).to_be_in_viewport()
            if evidence:diagram.screenshot(path=str(Path(evidence)/(area+'-profile.png')))
        diagram.locator('[data-region-target=mid-slope]').click()
        expect(page.locator('#observation-title')).to_have_text('Bend in the forest path')
        expect(page.locator('[data-observation-band]')).to_contain_text('Mid-slope')
        page.locator('[data-observation-band] a').click()
        expect(diagram).to_be_in_viewport()
        expect(diagram).to_have_attribute('data-current-area','mid-slope')
        page.locator('[data-directory-language]').click()
        expect(diagram).to_contain_text('山腰 · 万年寺附近林道')
        self.assertIn('point=wannian',page.url)
        expect(page.locator('[data-map-return]')).to_have_attribute('href',re.compile('point=wannian'))
        if evidence:(Path(evidence)/'walks.json').write_text(json.dumps(records,indent=2)+'\n')


if __name__=='__main__':unittest.main(defaultTest='EmeiRegionWalk')
