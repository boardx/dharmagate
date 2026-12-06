"""Walk the model garden, locate the temple and open the tree outlook heritage record."""
import base64
import json
import math
import os
from pathlib import Path
import subprocess
import unittest

from playwright.sync_api import expect
from check_walk_motion import CLOCK,frames
import test_first_visit

ROOT=Path(__file__).resolve().parents[2]


class BodhGayaWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_approach_tree_outlook_and_heritage_source(self):
        model=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
          import {gardenPath,tower,bodhi,gardenBlocks} from './apps/web/src/earth/bodh-gaya-garden.mjs';
          const blocks=gardenBlocks(),heights=blocks.filter(b=>b.x===tower.x&&b.z===tower.z).map(b=>b.base+b.height);
          console.log(JSON.stringify({gardenPath,tower,bodhi,top:Math.max(...heights)}));
        """],cwd=ROOT))
        self.assertEqual(model['top'],50)
        self.assertEqual(model['tower']['wall'],11)
        self.assertLess(model['bodhi']['x'],model['tower']['x'])
        out=os.environ.get('GAYA_EVIDENCE');folder=Path(out) if out else None
        if folder:folder.mkdir(exist_ok=True,parents=True)
        page=self.browser.new_page(viewport={'width':540,'height':760},reduced_motion='reduce')
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth?lang=en&q=DG-25&walk=available')
        page.locator('#DG-25 [data-site-primary]').click()
        expect(page.locator('[data-garden-route]')).to_contain_text('seven-stage')
        page.locator('#campus-start').click();c=page.locator('#campus-canvas')
        c.focus();page.wait_for_timeout(120);page.evaluate(CLOCK)
        read="""c=>{const d=c.dataset;return {x:+d.x,z:+d.z,y:+d.ground,eye:+d.eye,yaw:+d.yaw,pitch:+d.pitch,stop:d.stop,hit:d.obstruction}}"""
        def pose():return c.evaluate(read)
        def save(name):
            if folder:
                data=c.evaluate("c=>{dispatchEvent(new Event('resize'));stepWalkFrame(0);return c.toDataURL().split(',')[1]}")
                (folder/(name+'.png')).write_bytes(base64.b64decode(data))
        def turn(yaw):
            dx=round(math.remainder(yaw-pose()['yaw'],2*math.pi)/.006)
            r=c.bounding_box();cx=r['x']+r['width']/2;cy=r['y']+r['height']/2
            while dx:
                s=max(-155,min(155,dx));page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+s,cy);page.mouse.up()
                frames(page,2,50);dx-=s
        def travel(point):
            x,z=point;p=pose();gap=math.hypot(x-p['x'],z-p['z'])
            turn(math.atan2(x-p['x'],p['z']-z));c.focus();page.keyboard.down('w')
            try:
                trace=c.evaluate("""(c,[x,z,budget])=>{
                  const rows=[];for(let i=0;i<budget;i++){
                    stepWalkFrame(50);const d=c.dataset;
                    rows.push({x:+d.x,z:+d.z,y:+d.ground,stop:d.stop,hit:d.obstruction});
                    if(Math.hypot(x-d.x,z-d.z)<.22)return rows;
                  } throw Error('Walking stalled at '+c.dataset.x+','+c.dataset.z);
                }""",[x,z,math.ceil(gap/.115)+24])
            finally:page.keyboard.up('w');frames(page,8,50)
            self.assertTrue(all(p['hit']=='' for p in trace));return trace
        # Project the three height datums using the actual ground camera and framebuffer.
        def project(x,y,z):
            return c.evaluate("""(c,[x,y,z])=>{
                const v=c.dataset,a=+v.yaw,p=+v.pitch,dx=x-v.x,dz=z-v.z,dy=y-v.eye,
                    right=dx*Math.cos(a)+dz*Math.sin(a),forward=dx*Math.sin(a)-dz*Math.cos(a),
                    depth=forward*Math.cos(p)+dy*Math.sin(p),up=dy*Math.cos(p)-forward*Math.sin(p);
                return [(1+1.46*right/depth*c.height/c.width)/2,(1-1.46*up/depth)/2,depth];
            }""",[x,y,z])
        tower=model['tower'];levels=[project(tower['x'],v,tower['z']) for v in [0,11,50]]
        self.assertTrue(all(0<u<1 and 0<v<1 and d<80 for u,v,d in levels),levels)
        self.assertAlmostEqual((levels[0][1]-levels[1][1])/(levels[0][1]-levels[2][1]),11/50,places=3)
        save('garden-entry-tower')
        trace=[]
        for point in model['gardenPath'][1:]:trace.extend(travel(point))
        expect(c).to_have_attribute('data-stop','visit-1');turn(0)
        canopy=project(model['bodhi']['x'],6,model['bodhi']['z'])
        temple=project(tower['x'],7,tower['z'])
        self.assertTrue(0<canopy[0]<temple[0]<1 and 0<canopy[1]<1 and 0<temple[1]<1,[canopy,temple])
        save('tree-outlook-toward-temple')
        # Keep the same ground position while lifting the view from the tree to the crown.
        turn(.25);r=c.bounding_box();cx=r['x']+r['width']/2;cy=r['y']+r['height']/2
        page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx,cy-110);page.mouse.up();frames(page,2,50)
        save('tree-and-tower-looking-up')
        saved=pose();page.locator('#visit-note').press('Enter')
        expect(page.locator('#observation-title')).to_have_text('Bodhi Tree outlook')
        source=page.locator('[data-bodhi-heritage] a').first
        expect(source).to_have_attribute('href','#source-gaya-whc')
        source.click();expect(page.locator('#source-gaya-whc a')).to_have_attribute('href','https://whc.unesco.org/en/list/1056/')
        expect(page.locator('#source-gaya-tourism a')).to_have_attribute('href','https://tourism.bihar.gov.in/en/destinations/gaya/mahabodhi-temple')
        page.locator('[data-previous-walk]').press('Enter');expect(c).to_be_focused()
        self.assertEqual(pose(),saved)
        page.wait_for_timeout(120);page.evaluate(CLOCK)
        returned=[]
        for point in reversed(model['gardenPath'][:-1]):returned.extend(travel(point))
        if folder:(folder/'walk.json').write_text(json.dumps({'model':model,'entranceProjectedBaseWallTip':levels,
            'outlookProjectedCanopyTemple':[canopy,temple],'observation':saved,'trace':trace,'return':returned},indent=2)+'\n')

if __name__=='__main__':unittest.main()
