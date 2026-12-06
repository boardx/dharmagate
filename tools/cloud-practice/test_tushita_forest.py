"""Reach the study area by the forest trail and follow its marked return direction."""
import base64
import json
import math
import os
from pathlib import Path
import subprocess
import unittest
from playwright.sync_api import expect
from check_walk_motion import CLOCK,frames
from test_five_walk_tracks import MESH_PROBE,ground_error
import test_first_visit

ROOT=Path(__file__).resolve().parents[2]


class ForestWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_forest_outward_and_return(self):
        reference=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {forestTrail} from './apps/web/src/earth/tushita-forest.mjs';console.log(JSON.stringify(forestTrail))"],cwd=ROOT))
        self.assertAlmostEqual(reference[-1][3],443,places=6)
        folder=os.environ.get('TUSHITA_EVIDENCE')
        if folder:Path(folder).mkdir(exist_ok=True,parents=True)
        page=self.browser.new_page(viewport={'width':480,'height':720},reduced_motion='reduce')
        self.addCleanup(page.close);page.add_init_script(script=MESH_PROBE)
        page.goto(self.base+'/monastery/earth?lang=en&q=DG-30&walk=available')
        page.locator('#DG-30 [data-site-primary]').click()
        expect(page.locator('[data-tushita-route]')).to_contain_text('blue bands')
        plan=page.locator('[data-walk-plan] svg polyline')
        points=plan.evaluate('p=>Array.from(p.points,v=>[v.x,v.y])')
        self.assertEqual(len(points),len(reference))
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        page.locator('#campus-quality').select_option('low');canvas.focus()
        page.wait_for_timeout(140);page.evaluate(CLOCK)
        def pose():
            return canvas.evaluate('c=>{const d=c.dataset;return {x:+d.x,z:+d.z,y:+d.ground,eye:+d.eye,yaw:+d.yaw,stop:d.stop}}')
        def capture(name):
            if folder:
                b64=canvas.evaluate("c=>{dispatchEvent(new Event('resize'));stepWalkFrame(0);return c.toDataURL().split(',')[1]}")
                (Path(folder)/(name+'.png')).write_bytes(base64.b64decode(b64))
        def face(angle):
            dx=round(math.remainder(angle-pose()['yaw'],2*math.pi)/.006)
            rect=canvas.bounding_box();x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
            while dx:
                s=max(-143,min(143,dx));page.mouse.move(x,y);page.mouse.down()
                page.mouse.move(x+s,y);page.mouse.up();frames(page,2,50);dx-=s
        def walk_to(point):
            tx,tz=point[:2];start=pose();gap=math.hypot(tx-start['x'],tz-start['z'])
            face(math.atan2(tx-start['x'],start['z']-tz))
            canvas.focus();page.keyboard.down('w')
            try:
                trace=canvas.evaluate("""(c,[tx,tz,gap])=>{
                  const samples=[];
                  const read=()=>{const d=c.dataset;return {x:+d.x,z:+d.z,y:+d.ground,eye:+d.eye,yaw:+d.yaw,stop:d.stop,hit:d.obstruction}};
                  for(let budget=Math.ceil(gap/.115)+28;budget>0;){
                    const p=read(),left=Math.hypot(tx-p.x,tz-p.z);
                    if(left<.22)return samples;
                    const count=Math.min(8,Math.max(1,Math.floor((left-.12)/.1175)));
                    for(let i=0;i<count;i++)stepWalkFrame(50);
                    budget-=count;samples.push(read());
                  }
                  throw Error('Stalled at '+JSON.stringify(read()));
                }""",[tx,tz,gap])
            finally:page.keyboard.up('w');frames(page,8,50)
            self.assertTrue(all(p['hit']=='' for p in trace))
            trace.append(pose());return trace
        capture('entrance')
        legs={}
        for back,targets in [(False,reference[1:]),(True,list(reversed(reference[:-1])))]:
            name='return' if back else 'outward'
            if back:page.locator('#canyon-inbound').check();frames(page,2,50)
            trace=[pose()];bends=[]
            for index,point in enumerate(targets):
                trace.extend(walk_to(point))
                bends.append({'position':pose(),'routeCue':page.locator('#canyon-cue').inner_text()})
                if not back and index==4:capture('forest-bend')
                if not back and index==len(targets)-2:
                    end=targets[-1];here=pose()
                    face(math.atan2(end[0]-here['x'],here['z']-end[1]))
                    capture('study-area-through-trees')
                if back and index==1:capture('downhill-markers')
            cue='Back at the forest entrance.' if back else 'At the study terrace outside the trees.'
            expect(page.locator('#canyon-cue')).to_have_text(cue)
            if not back:
                expect(canvas).to_have_attribute('data-stop','visit-1')
                capture('study-terrace')
                # Check the actual named note without losing the sampled ground location.
                saved=pose();page.locator('#visit-note').press('Enter')
                expect(page.locator('#observation-title')).to_have_text('Study and retreat area')
                page.locator('[data-previous-walk]').click();expect(canvas).to_be_focused()
                self.assertEqual(pose(),saved)
                page.wait_for_timeout(100);page.evaluate(CLOCK)
            else:capture('back-at-entrance')
            distance=sum(math.dist([a['x'],a['z'],a['y']],[b['x'],b['z'],b['y']]) for a,b in zip(trace,trace[1:]))
            self.assertAlmostEqual(distance,443,delta=1.5)
            error=ground_error(page,trace);self.assertLess(error,.0015)
            self.assertGreater(max(p['y'] for p in trace)-min(p['y'] for p in trace),24)
            legs[name]={'modelMetres':distance,'renderedGroundError':error,'arrival':cue,'turns':bends,'trace':trace}
            if folder:(Path(folder)/'walk.json').write_text(json.dumps(legs,indent=2)+'\n')

if __name__=='__main__':unittest.main()
