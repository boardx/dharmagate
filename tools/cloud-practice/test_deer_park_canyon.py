"""Follow only the rendered turn cues, with real keyboard input and a controlled scene clock."""
import json
import math
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
import test_first_visit
from test_walk_ground import PROBE
from check_walk_motion import CLOCK, frames


class CanyonWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_stop_share_notes_and_resting_place(self):
        page=self.browser.new_page(viewport={'width':640,'height':500})
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth/sites/DG-71/route-notes?lang=en&area=intro-walk&stop=2')
        expect(page.locator('#route-observation')).to_have_text('Walking meditation pause')
        page.locator('[data-return-stop]').click()
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_have_attribute('data-stop','visit-1')
        before=canvas.get_attribute('data-z')
        page.locator('#visit-face').click()
        expect(page.locator('#walk-recovery-status')).to_contain_text('Valley path')
        self.assertEqual(canvas.get_attribute('data-z'),before)
        # Aim at the bench beside the resting place using the normal look input.
        target=math.atan2(-2.4,1.6)
        rect=canvas.bounding_box()
        cx,cy=rect['x']+rect['width']/2,rect['y']+rect['height']/2
        difference=math.remainder(target-float(canvas.get_attribute('data-yaw')),2*math.pi)
        for _ in range(2):
            page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+difference/.012,cy+33);page.mouse.up()
        evidence=os.environ.get('CANYON_WALK_EVIDENCE')
        if evidence:
            Path(evidence).mkdir(parents=True,exist_ok=True)
            canvas.screenshot(path=str(Path(evidence)/'oak-resting-place.png'))
        page.locator('#visit-note').click()
        expect(page.locator('#observation-title')).to_have_text('Walking meditation pause')
        page.go_back()
        expect(canvas).to_have_attribute('data-stop','visit-1')

    def test_follow_bends_out_and_back(self):
        page=self.browser.new_page(viewport={'width':640,'height':500})
        self.addCleanup(page.close)
        page.add_init_script(script=PROBE)
        page.goto(self.base+'/monastery/earth?lang=en&q=DG-71&walk=available')
        page.locator('#DG-71 [data-site-primary]').click()
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        page.wait_for_timeout(160)
        page.evaluate(CLOCK)
        evidence=os.environ.get('CANYON_WALK_EVIDENCE')
        if evidence:Path(evidence).mkdir(parents=True,exist_ok=True)
        cue=page.locator('#canyon-cue')
        reports=[]
        for direction,arrival in [('out','At the oak-grove pause.'),('back','Back at the valley entrance.')]:
            if direction=='back':
                page.locator('#canyon-inbound').check()
                # Turn in place until the return trail comes into view.
                for _ in range(80):
                    current=cue.inner_text()
                    if current.startswith('Follow'):break
                    key='e' if current.startswith('Turn right') else 'q'
                    page.keyboard.down(key);frames(page,3,1000/30);page.keyboard.up(key)
                else:self.fail('Could not turn toward the return trail')
            begin=page.evaluate('groundFrames.length')
            page.keyboard.down('w')
            steering={'left':0,'right':0}
            shots=0
            try:
                for i in range(1450):
                    text=cue.inner_text()
                    if text==arrival:break
                    if text.startswith('Turn'):
                        right=text.startswith('Turn right')
                        key='e' if right else 'q'
                        page.keyboard.down(key)
                        frames(page,2,1000/30)
                        page.keyboard.up(key)
                        steering['right' if right else 'left']+=1
                    else:frames(page,15,1000/30)
                    if i%12==0:
                        progress=float(page.locator('#visit-distance').inner_text().split()[0])
                        if direction=='out' and evidence and shots<3 and progress>=[34,154,355][shots]:
                            canvas.screenshot(path=str(Path(evidence)/('trail-'+str(shots+1)+'.png')))
                            shots+=1
                else:self.fail(f'No arrival: {direction}, {cue.inner_text()}')
            finally:page.keyboard.up('w');frames(page,15,1000/30)
            data=page.evaluate('n=>groundFrames.slice(n)',begin)
            self.assertTrue(all(p['support'] is not None for p in data))
            error=max(abs(p['eye']-p['support']-1.5) for p in data)
            self.assertLess(error,.001,max(data,key=lambda p:abs(p['eye']-p['support']-1.5)))
            walked=sum(math.dist([p['x'],p['support'],p['z']],[q['x'],q['support'],q['z']]) for p,q in zip(data,data[1:]))
            self.assertAlmostEqual(walked,421,delta=6)
            self.assertGreater(min(steering.values()),3)
            if evidence:canvas.screenshot(path=str(Path(evidence)/(direction+'-arrival.png')))
            reports.append({'direction':direction,'drawnFrames':len(data),'steeringCorrections':steering,
                'actualWalkedModelMetres':walked,'maxEyeSupportError':error,'xRange':[min(p['x'] for p in data),max(p['x'] for p in data)],
                'start':data[0],'finish':data[-1],'shownProgress':page.locator('#visit-distance').inner_text()})
            if direction=='out':expect(canvas).to_have_attribute('data-stop','visit-1')
        expect(page.locator('#campus-stops [data-visited=true]')).to_have_count(2)
        if evidence:(Path(evidence)/'walk.json').write_text(json.dumps(reports,indent=2)+'\n')


if __name__=='__main__':unittest.main()
