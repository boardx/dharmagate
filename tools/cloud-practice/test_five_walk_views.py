"""Capture fixed near, middle and far ground views through the actual observation links."""
import io
import json
import math
import os
from pathlib import Path
import unittest
from PIL import Image, ImageStat
from playwright.sync_api import expect
from check_walk_motion import CLOCK, frames
import test_first_visit


# Target x, z, relative aiming height; return bearing follows the authored approach.
VIEWS=[
    ('DG-52','intro-walk',(0,-8.9,1.65),0,'vermilion pagoda and evergreen plaza'),
    ('DG-23','intro-walk',(-4.8,-196,.3),0,'terraced road and educational frontage'),
    ('DG-61','walk',(-3.1,-4.25,-.75),0,'field margin, bench and woodland edge'),
    ('DG-71','intro-walk',(-2.4,-384.8,-.70),.49,'canyon wash, shaded bench and oak grove'),
    ('DG-01','foothill',(0,-8,.4),0,'woodland rise and gate'),
    ('DG-01','summit',(5.4,-6.1,-1.43),0,'exposed ridge and overlook'),
]


class RegionalViews(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_near_middle_far(self):
        page=self.browser.new_page(viewport={'width':920,'height':690},reduced_motion='reduce')
        self.addCleanup(page.close)
        canvas=page.locator('#campus-canvas')
        output=os.environ.get('WALK_VIEWS_EVIDENCE')
        if output:Path(output).mkdir(parents=True,exist_ok=True)
        report={}
        def pose():
            return canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch,c.dataset.eye].map(Number)')
        def aim(yaw,pitch):
            x,z,old,tilt,_=pose()
            dx=round(math.remainder(yaw-old,2*math.pi)/.006)
            dy=round((tilt-pitch)/.006)
            rect=canvas.bounding_box()
            cx,cy=rect['x']+rect['width']/2,rect['y']+rect['height']/2
            while dx or dy:
                sx=max(-180,min(180,dx));sy=max(-80,min(80,dy))
                page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+sx,cy+sy);page.mouse.up()
                frames(page,2,1000/60)
                dx-=sx;dy-=sy
        for site,area,(tx,tz,dy),bearing,landmark in VIEWS:
            name=site+'-'+area
            with self.subTest(name=name):
                url=f'/monastery/earth/sites/{site}?lang=en&area={area}&stop=2#stop-visit-1'
                page.goto(self.base+url)
                page.locator('#campus-start').click()
                expect(canvas).to_have_attribute('data-stop','visit-1')
                page.wait_for_timeout(160)
                page.evaluate(CLOCK)
                start=pose()
                samples=[]
                for label,seconds in [('near',0),('middle',2),('far',3)]:
                    if seconds:
                        aim(bearing,0)
                        canvas.focus();page.keyboard.down('s')
                        frames(page,1,0);frames(page,seconds*30,1000/30)
                        page.keyboard.up('s');frames(page,15,1000/30)
                    x,z,*_=pose();distance=math.hypot(tx-x,tz-z)
                    if samples:self.assertGreater(distance,samples[-1]['distance']+2)
                    aim(math.atan2(tx-x,z-tz),math.atan2(dy,distance))
                    png=canvas.screenshot()
                    image=Image.open(io.BytesIO(png)).convert('RGB')
                    self.assertGreater(ImageStat.Stat(image.convert('L')).stddev[0],15)
                    filename=f'{name}-{label}.png'
                    if output:(Path(output)/filename).write_bytes(png)
                    samples.append({'view':label,'pose':pose(),'distance':round(distance,3),'image':filename})
                report[name]={'landmark':landmark,'url':url,'arrival':start,'frames':samples}
                if output:(Path(output)/'views.json').write_text(json.dumps(report,indent=2)+'\n')
        self.assertEqual(len(report),len(VIEWS))


if __name__=='__main__':unittest.main()
