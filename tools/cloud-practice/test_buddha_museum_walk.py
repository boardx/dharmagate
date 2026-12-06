"""Walk both directions on the museum axis and sight the two endpoints from the terrace."""
import base64
import json
import math
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
from check_walk_motion import CLOCK,frames
from test_five_walk_tracks import MESH_PROBE,ground_error
import test_first_visit


class MuseumWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_avenue_terrace_and_back_sight(self):
        target=os.environ.get('MUSEUM_EVIDENCE')
        if target:Path(target).mkdir(exist_ok=True,parents=True)
        page=self.browser.new_page(viewport={'width':840,'height':700},reduced_motion='reduce')
        self.addCleanup(page.close);page.add_init_script(script=MESH_PROBE)
        page.goto(self.base+'/monastery/earth?lang=en&q=DG-24&walk=available')
        page.locator('#DG-24 [data-site-primary]').click()
        expect(page.locator('[data-museum-axis]')).to_contain_text('four pairs of pagodas')
        self.assertEqual(page.locator('[data-walk-plan] svg rect[fill="#956f4f"]').count(),8)
        page.locator('#campus-start').click()
        c=page.locator('#campus-canvas');expect(c).to_be_focused()
        page.wait_for_timeout(140);page.evaluate(CLOCK)
        def shot(name):
            if target:
                png=c.evaluate("""c=>{window.dispatchEvent(new Event('resize'));stepWalkFrame(0);return c.toDataURL().split(',')[1]}""")
                (Path(target)/(name+'.png')).write_bytes(base64.b64decode(png))
        def walk_to(z):
            c.focus();page.keyboard.down('w');frames(page,1,0)
            try:
                data=c.evaluate("""(c,z)=>{
                    const gl=c.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);
                    const cam=gl.getUniformLocation(p,'camera'),start=+c.dataset.z,sign=Math.sign(z-start),samples=[];
                    for(let i=0;i<750;i++){
                        stepWalkFrame(50);
                        const [x,cz,yaw]=gl.getUniform(p,cam),d=c.dataset;
                        samples.push({x,z:cz,y:+d.ground,eye:+d.eye,yaw,stop:d.stop,hit:d.obstruction});
                        if(sign*(cz-z)>=0)return samples;
                    }
                    throw Error('Stopped before '+z+' at '+c.dataset.z);
                }""",z)
            finally:page.keyboard.up('w');frames(page,10,50)
            return data
        shot('entrance')
        outward=walk_to(-50);shot('terrace-forward')
        expect(c).to_have_attribute('data-stop','visit-1')
        self.assertEqual({round(p['y']*10) for p in outward},set(range(38)))
        self.assertEqual({p['stop'] for p in outward},{'visit-0','visit-1','path'})
        self.assertTrue(all(p['hit']=='' for p in outward))
        # Face the Front Hall with normal drag, using the same ground viewpoint.
        before=c.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.ground]')
        rect=c.bounding_box();cx=rect['x']+rect['width']/2;cy=rect['y']+rect['height']/2
        for amount in [175,175,174]:
            page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+amount,cy);page.mouse.up();frames(page,2,50)
        yaw=float(c.get_attribute('data-yaw'));self.assertLess(abs(yaw-math.pi),.004)
        self.assertEqual(before,c.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.ground]'))
        shot('terrace-back-to-front-hall')
        # Project the model roof centres and entrance at this camera bearing.
        # All eight silhouettes fit horizontally, on their respective side of the original entry.
        camera=c.evaluate("""c=>({x:+c.dataset.x,z:+c.dataset.z,yaw:+c.dataset.yaw,
                              width:c.clientWidth,height:c.clientHeight})""")
        def screen_x(x,z):
            dx=x-camera['x'];dz=z-camera['z'];s=math.sin(camera['yaw']);co=math.cos(camera['yaw'])
            depth=dx*s-dz*co
            self.assertGreater(depth,0)
            return camera['width']/2+(dx*co+dz*s)/depth*.73*camera['height']
        hall=screen_x(0,15);pairs=[]
        for z in [5,-4,-13,-22]:
            left,right=sorted([screen_x(-7.6,z),screen_x(7.6,z)])
            self.assertTrue(0<left<hall<right<camera['width']);pairs.append([left,right])
        page.locator('#visit-note').click()
        expect(page.locator('#observation-title')).to_have_text('Open outlook')
        page.locator('[data-previous-walk]').click();expect(c).to_be_focused()
        expect(c).to_have_attribute('data-stop','visit-1')
        expect(c).to_have_attribute('data-yaw',f'{yaw:.3f}')
        page.wait_for_timeout(120);page.evaluate(CLOCK)
        returned=walk_to(12)
        self.assertTrue(all(p['hit']=='' for p in returned))
        self.assertEqual({round(p['y']*10) for p in returned},set(range(38)))
        self.assertLess(abs(returned[-1]['x']),.28)
        shot('original-entrance-return')
        # The probe is reinstalled on the restored document and reads the same submitted mesh.
        error=max(ground_error(page,outward),ground_error(page,returned))
        self.assertLess(error,.001)
        if target:(Path(target)/'walk.json').write_text(json.dumps({'site':'DG-24','outward':outward,'return':returned,
            'terrace':before,'returnBearing':yaw,'hallPixel':hall,'pairedPagodaPixels':pairs,
            'pitch':0,'renderedGroundError':error},indent=2)+'\n')

if __name__=='__main__':unittest.main()
