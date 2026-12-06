"""Traverse the model's full Fayin Road centreline and read support from drawn triangles."""
import json
import math
import os
from pathlib import Path
import time
import unittest
from playwright.sync_api import expect
import test_first_visit
from test_walk_ground import PROBE


class FayinWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_upstream_terraces_and_education_frontage(self):
        page=self.browser.new_page(viewport={'width':760,'height':620})
        self.addCleanup(page.close)
        page.add_init_script(script=PROBE)
        page.goto(self.base+'/monastery/earth?lang=en&q=DG-23')
        page.locator('#DG-23 [data-site-primary]').click()
        expect(page.locator('[data-fayin-route]')).to_contain_text('upstream')
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        evidence=os.environ.get('FAYIN_WALK_EVIDENCE')
        if evidence:Path(evidence).mkdir(parents=True,exist_ok=True)
        start=time.monotonic()
        page.keyboard.down('w')
        try:
            for target,name in [(-24,'uphill'),(-68,'lower-terrace'),(-152,'upper-terrace'),(-194.48,'campus')]:
                while float(canvas.get_attribute('data-z'))>target:
                    if time.monotonic()-start>180:self.fail('walk stalled at '+str(canvas.get_attribute('data-z')))
                    page.wait_for_timeout(50)
                if evidence and name!='campus':
                    canvas.screenshot(path=str(Path(evidence)/(name+'.png')))
        finally:page.keyboard.up('w')
        page.wait_for_timeout(330)
        expect(canvas).to_have_attribute('data-stop','visit-1')
        expect(page.locator('#visit-distance')).to_have_text('207.0 / 207 model m')
        samples=page.evaluate('groundFrames')
        moving=[p for p in samples if p['z']>=-194.5]
        self.assertGreater(len(moving),500)
        self.assertTrue(all(p['support'] is not None for p in samples))
        error=max(abs(p['eye']-p['support']-1.5) for p in samples)
        self.assertLess(error,.0001)
        length=sum(math.hypot(a['z']-b['z'],a['support']-b['support']) for a,b in zip(moving,moving[1:]))
        self.assertAlmostEqual(length,207,delta=.2)
        joins=[]
        for z in [7,-56,-72,-142,-158,-186]:
            i=next(i for i,p in enumerate(samples) if p['z']<z)
            a,b=samples[i-1],samples[i]
            self.assertLess(abs(a['support']-b['support']),.03)
            joins.append({'z':z,'before':a,'after':b})
        # Turn toward the visible facade from the public terrace.
        r=canvas.bounding_box()
        x=r['x']+r['width']/2;y=r['y']+r['height']/2
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-250,y);page.mouse.up()
        if evidence:canvas.screenshot(path=str(Path(evidence)/'education-frontage.png'))
        # Walk toward the windows from the terrace, then back to its route sign.
        page.keyboard.down('w')
        try:
            expect(canvas).to_have_attribute('data-obstruction','wall',timeout=9000)
        finally:page.keyboard.up('w')
        facade=canvas.evaluate('c=>({x:+c.dataset.x,z:+c.dataset.z,eye:+c.dataset.eye})')
        self.assertAlmostEqual(facade['eye'],14.55,places=3)
        page.keyboard.down('s')
        try:
            expect(canvas).to_have_attribute('data-stop','visit-1',timeout=6000)
        finally:page.keyboard.up('s')
        page.locator('#visit-note').click()
        expect(page.locator('#observation-title')).to_have_text('Education campus')
        page.go_back()
        expect(canvas).to_have_attribute('data-stop','visit-1')
        if evidence:(Path(evidence)/'walk.json').write_text(json.dumps({
            'nativeFrameClock':True,'routeElapsedSeconds':round(time.monotonic()-start,2),
            'draws':len(samples),'walkedToCentreMetres':length,'maxEyeSupportError':error,
            'start':samples[0],'end':samples[-1],'frontage':facade,'joins':joins},indent=2)+'\n')


if __name__=='__main__':unittest.main()
