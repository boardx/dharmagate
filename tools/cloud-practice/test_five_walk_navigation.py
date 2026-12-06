"""Exercise shared walk controls, old observation URLs and the five site's area maps."""
import json
import os
from pathlib import Path
import unittest
from urllib.parse import parse_qs,urlsplit
from playwright.sync_api import expect
import test_first_visit

CASES=[('DG-52','intro-walk','walk-area-map'),('DG-23','intro-walk','walk-area-map'),
       ('DG-61','walk','hamlet-map'),('DG-71','intro-walk','walk-area-map'),('DG-01','summit','emei-region')]
POSE="c=>['x','z','yaw','pitch'].map(k=>+c.dataset[k])"


class FiveWalkNavigation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_five_script_free_maps_and_old_observations(self):
        page=self.browser.new_page(java_script_enabled=False,viewport={'width':390,'height':844})
        self.addCleanup(page.close)
        for site,area,anchor in CASES:
            for lang in ['zh','en']:
                page.goto(self.base+'/monastery/earth/sites/'+site+'?lang='+lang+'&area='+area+'&stop=2#'+anchor)
                expect(page.locator('#'+anchor)).to_be_in_viewport()
                expect(page.locator('#observation-title')).not_to_be_empty()
                expect(page.locator('#campus-start')).to_be_hidden()
                page.locator('#route-text-link').click()
                expect(page.locator('#route-observation')).not_to_be_empty()
                page.locator('[data-return-stop]').click()
                self.assertEqual(urlsplit(page.url).fragment,'stop-visit-1')
                expect(page.locator('#stop-visit-1')).to_be_in_viewport()

    def test_sources_pose_area_maps_switching_and_legacy_stops(self):
        page=self.browser.new_page(viewport={'width':390,'height':844})
        self.addCleanup(page.close)
        page.set_default_timeout(7500)
        evidence=os.environ.get('FIVE_WALK_EVIDENCE')
        if evidence:Path(evidence).mkdir(parents=True,exist_ok=True)
        report=[]
        for i,(site,area,anchor) in enumerate(CASES):
            path='/monastery/earth/sites/'+site
            page.goto(self.base+'/monastery/earth?lang=en&walk=available&q='+site)
            page.locator('#'+site+' [data-site-primary]').click()
            if site=='DG-01':page.locator('[data-area-entry=huazang]').click()
            page.locator('#campus-start').click()
            canvas=page.locator('#campus-canvas')
            if i==0:page.locator('#campus-quality').select_option('low')
            expect(page.locator('#campus-quality')).to_have_value('low')
            canvas.focus()
            page.keyboard.down('w');page.keyboard.down('e');page.wait_for_timeout(340)
            page.keyboard.up('e');page.keyboard.up('w');page.wait_for_timeout(300)
            pose=canvas.evaluate(POSE)
            self.assertLess(pose[1],12)
            css,internal=canvas.evaluate('c=>[c.clientWidth,c.width]')
            self.assertLessEqual(abs(internal-.75*css),.5)
            for selector,heading in [('[data-walk-sources]','#evidence'),('[data-walk-region]','#'+anchor)]:
                page.locator(selector).click()
                expect(page.locator(heading)).to_be_in_viewport()
                if heading=='#evidence':self.assertGreater(page.locator('[id^=source-] a').count(),0)
                elif evidence:page.locator(heading).screenshot(path=str(Path(evidence)/(site+'-area.png')))
                page.locator('[data-walk-continue]').click()
                expect(canvas).to_be_focused()
                self.assertEqual(canvas.evaluate(POSE),pose)
            page.locator('#visit-note').click()
            expect(page.locator('#observation-title')).to_be_visible()
            page.locator('[data-previous-walk]').click()
            expect(canvas).to_be_focused()
            self.assertEqual(canvas.evaluate(POSE),pose)
            page.locator('[data-walk-text-mode]').click()
            expect(page.locator('#route-observation')).to_be_visible()
            page.locator('[data-return-stop]').click()
            expect(canvas).to_be_focused()
            self.assertEqual(canvas.evaluate(POSE),pose)
            switch=page.locator('[data-walk-switcher]')
            switch.locator('summary').click()
            next_id,next_area,next_anchor=CASES[(i+1)%len(CASES)]
            switch.locator('[data-switch-walk="'+next_id+'"]').click()
            self.assertTrue(page.url.endswith('#'+next_anchor),page.url)
            self.assertEqual(parse_qs(urlsplit(page.url).query)['q'],[site])
            # The established observation link carries no new control or graphics parameters.
            page.goto(self.base+path+'?lang=zh&area='+area+'&stop=2#stop-visit-1')
            expect(page.locator('#observation-title')).not_to_be_empty()
            page.locator('#campus-start').click()
            expect(canvas).to_have_attribute('data-stop','visit-1')
            report.append({'site':site,'region':anchor,'restoredPose':pose,'internalWidth':internal,
                           'cssWidth':css,'switchedTo':next_id,'legacyStop':canvas.get_attribute('data-stop')})
            if evidence:(Path(evidence)/'navigation.json').write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':unittest.main()
