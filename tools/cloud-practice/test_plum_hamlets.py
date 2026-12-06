"""Enter the Lower Hamlet walk from the area map and return to its visitor links."""
import json
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
import test_first_visit


class PlumHamletWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_chinese_map_and_visitor_entry_without_scripts(self):
        page=self.browser.new_page(java_script_enabled=False,viewport={'width':390,'height':844})
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth/sites/DG-61?lang=zh#hamlet-map')
        diagram=page.locator('#hamlet-map')
        expect(diagram).to_contain_text('三村关系图')
        self.assertTrue(diagram.evaluate('d=>d.getBoundingClientRect().right<=innerWidth'))
        diagram.locator('[data-enter-lower]').click()
        expect(page.locator('#lower-hamlet-walk')).to_contain_text('深色落叶土')
        page.locator('[data-return-hamlets]').click()
        expect(diagram).to_be_in_viewport()
        expect(diagram.locator('[data-plum-visitor]')).to_have_attribute('href','https://plumvillage.org/retreats/visiting-us')

    def test_map_field_path_woodland_and_return(self):
        page=self.browser.new_page(viewport={'width':820,'height':660})
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth?lang=en&region=europe&q=DG-61')
        page.locator('#DG-61 [data-site-primary]').click()
        diagram=page.locator('#hamlet-map')
        expect(diagram).to_contain_text('18 km')
        expect(diagram).to_contain_text('3.1 km')
        for place in ['Thénac','Loubès-Bernac','Dieulivol']:expect(diagram).to_contain_text(place)
        evidence=os.environ.get('PLUM_WALK_EVIDENCE')
        if evidence:Path(evidence).mkdir(parents=True,exist_ok=True)
        if evidence:diagram.screenshot(path=str(Path(evidence)/'three-hamlets.png'))
        diagram.locator('[data-enter-lower]').click()
        expect(page.locator('#lower-hamlet-walk h3')).to_be_in_viewport()
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        samples=[]
        for stop,name in [('visit-0','field-margin'),('visit-1','woodland-edge')]:
            page.keyboard.down('w')
            try:expect(canvas).to_have_attribute('data-stop',stop,timeout=13000)
            finally:page.keyboard.up('w')
            page.wait_for_timeout(300)
            sample=canvas.evaluate('c=>({stop:c.dataset.stop,x:+c.dataset.x,z:+c.dataset.z,eye:+c.dataset.eye})')
            samples.append(sample)
            r=canvas.bounding_box()
            cx,cy=r['x']+r['width']/2,r['y']+r['height']/2
            delta=-245 if name=='woodland-edge' else -135
            def drag(x,y):
                page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+x,cy+y);page.mouse.up()
            drag(delta,50)
            if evidence:canvas.screenshot(path=str(Path(evidence)/(name+'.png')))
            drag(-delta,-50)
        expect(page.locator('#stop-visit-1')).to_contain_text('Woodland-edge pause')
        page.locator('[data-return-hamlets]').click()
        expect(diagram).to_be_in_viewport()
        expect(diagram.locator('[data-plum-visitor]')).to_have_attribute('href','https://plumvillage.org/retreats/visiting-us')
        page.locator('[data-walk-continue]').click()
        expect(canvas).to_be_focused()
        self.assertEqual(float(canvas.get_attribute('data-z')),samples[-1]['z'])
        page.locator('[data-return-hamlets]').click()
        # The actual public destination is independently checked online; isolate navigation in local development.
        visitor='https://plumvillage.org/retreats/visiting-us'
        page.route(visitor,lambda route:route.fulfill(body='Official visitor link reached'))
        diagram.locator('[data-plum-visitor]').click()
        self.assertEqual(page.url,visitor)
        if evidence:(Path(evidence)/'walk.json').write_text(json.dumps(samples,indent=2)+'\n')


if __name__=='__main__':unittest.main()
