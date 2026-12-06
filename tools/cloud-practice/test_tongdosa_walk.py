"""Walk both Tongdosa gates and the stone steps to the enclosed stupa outlook."""
import base64
import json
import math
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
import test_first_visit
from check_walk_motion import CLOCK,frames
from test_five_walk_tracks import MESH_PROBE,ground_error


class TongdosaWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_two_courts_and_stupa(self):
        page=self.browser.new_page(viewport={'width':780,'height':640},reduced_motion='reduce')
        self.addCleanup(page.close)
        page.add_init_script(script=MESH_PROBE)
        page.goto(self.base+'/monastery/earth?lang=en&q=DG-59&walk=available')
        page.locator('#DG-59 [data-site-primary]').click()
        expect(page.locator('[data-tongdosa-route]')).to_contain_text('bell-shaped reliquary')
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        page.wait_for_timeout(140);page.evaluate(CLOCK)
        out=os.environ.get('TONGDOSA_EVIDENCE')
        if out:Path(out).mkdir(exist_ok=True,parents=True)
        def pose():
            return canvas.evaluate("c=>{const d=c.dataset;return {x:+d.x,z:+d.z,y:+d.ground,eye:+d.eye,yaw:+d.yaw,stop:d.stop,wall:d.obstruction}}")
        def shot(name):
            if out:
                png=canvas.evaluate("""c=>{window.dispatchEvent(new Event('resize'));stepWalkFrame(0);return c.toDataURL().split(',')[1]}""")
                (Path(out)/(name+'.png')).write_bytes(base64.b64decode(png))
        def hold(key,condition,limit=220):
            canvas.focus();page.keyboard.down(key);frames(page,1,0)
            try:
                for i in range(limit):
                    frames(page,1,50);p=pose()
                    if condition(p):return p
            finally:
                page.keyboard.up(key);frames(page,8,50)
            self.fail(('failed walking',key,pose()))
        platform=page.evaluate('''()=>{
            const v=window.trackMesh,levels=[];
            for(const top of [1.39,1.80,3.56]){
                const xs=[],zs=[];
                for(let i=0;i<v.length;i+=18){
                    if([i+1,i+7,i+13].some(k=>Math.abs(v[k]-top)>.0001))continue;
                    if([i+2,i+8,i+14].some(k=>Math.abs(v[k]+13.45)>5))continue;
                    for(const k of [i,i+6,i+12]){xs.push(v[k]);zs.push(v[k+2]);}
                }
                levels.push({top,width:Math.max(...xs)-Math.min(...xs),depth:Math.max(...zs)-Math.min(...zs)});
            }
            return levels;
        }''')
        for level,width in zip(platform,[9.6,7,.2]):
            self.assertAlmostEqual(level['width'],width,places=3)
            self.assertAlmostEqual(level['depth'],width,places=3)
        checkpoints={}
        shot('entrance')
        canvas.focus();page.keyboard.down('w');frames(page,1,0)
        try:
            trace=[]
            for i in range(180):
                frames(page,1,50);p=pose();trace.append(p)
                for z,label in [(7.6,'front-gate'),(4,'lower-step'),(3.25,'middle-step'),(2.5,'upper-step'),(.75,'rear-gate'),(-4,'stupa-outlook')]:
                    if p['z']<=z and label not in checkpoints:
                        checkpoints[label]=p
                        if label in ['middle-step','stupa-outlook']:shot(label)
                if 'stupa-outlook' in checkpoints:break
            else:self.fail('stupa outlook unreachable')
        finally:page.keyboard.up('w');frames(page,8,50)
        self.assertEqual([checkpoints[s]['y'] for s in ['lower-step','middle-step','upper-step']],[.14,.28,.42])
        self.assertTrue(all(p['wall']=='' for p in trace))
        self.assertTrue(all(a['z']>=b['z'] and a['z']-b['z']<.13 for a,b in zip(trace,trace[1:])))
        self.assertEqual(set(p['stop'] for p in trace),{'path','visit-0','visit-1'})
        geometry_error=ground_error(page,trace);self.assertLess(geometry_error,.001)
        expect(canvas).to_have_attribute('data-stop','visit-1')
        wall=hold('a',lambda p:p['wall']=='wall')
        self.assertTrue(-2.55<wall['x']<-2.3,wall)
        hold('d',lambda p:p['x']>=-.1)
        rail=hold('w',lambda p:p['wall']=='wall')
        self.assertTrue(-7.95<rail['z']<-7.65,rail)
        shot('rail-view')
        page.locator('#visit-return').click()
        self.assertEqual(pose()['stop'],'visit-1')
        # Re-enter each open doorway in reverse; its upright stops a lateral body.
        doorframes=[]
        for gate in [.75,7.6]:
            # Recovery points back to the first stop (positive Z).
            hold('w',lambda p:p['z']>=gate-.15)
            at=pose()
            self.assertLess(abs(at['z']-gate),.22,at)
            jamb=hold('a',lambda p:p['wall']=='wall')
            self.assertLessEqual(abs(jamb['x']),.82,jamb)
            self.assertGreater(abs(jamb['x']),.68,jamb)
            hold('d',lambda p:abs(p['x'])<.13)
            doorframes.append(jamb)
        returned=hold('w',lambda p:p['z']>11.2)
        shot('return')
        self.assertAlmostEqual(returned['y'],0)
        page.locator('[data-tongdosa-route] a[href="#source-tongdosa-reliquary"]').click()
        expect(page.locator('#source-tongdosa-reliquary')).to_be_in_viewport()
        if out:(Path(out)/'walk.json').write_text(json.dumps({'platformMesh':platform,'checkpoints':checkpoints,'drawnGroundError':geometry_error,
            'frames':trace,'hallWall':wall,'rail':rail,'doorframes':doorframes,'returned':returned},indent=2)+'\n')

if __name__=='__main__':unittest.main()
