"""Reach and leave the Konpon Daito forecourt from its actual directory card."""
import io
import json
import math
import os
from pathlib import Path
import time
import unittest
from PIL import Image
from playwright.sync_api import expect
import test_first_visit


class KoyasanWalk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_plaza_pagoda_and_return(self):
        page=self.browser.new_page(viewport={'width':820,'height':660})
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth?lang=en&q=koya&walk=available')
        page.locator('#DG-52 [data-site-primary]').click()
        expect(page.locator('[data-koyasan-route]')).to_contain_text('Konpon Daito')
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        evidence=os.environ.get('KOYASAN_WALK_EVIDENCE')
        if evidence:Path(evidence).mkdir(parents=True,exist_ok=True)
        poses={}
        def capture(name,pagoda=False):
            pose=canvas.evaluate('c=>({x:+c.dataset.x,z:+c.dataset.z,yaw:+c.dataset.yaw,eye:+c.dataset.eye})')
            frame=canvas.screenshot()
            if evidence:(Path(evidence)/(name+'.png')).write_bytes(frame)
            if pagoda:
                image=Image.open(io.BytesIO(frame)).convert('RGB')
                w,h=image.size
                # The red upper storey is centred above the first charcoal roof.
                # Test a small patch at the projected visible front of that drum.
                depth=pose['z']+8.9-1.525
                py=round(h/2-.73*h*(3.72-pose['eye'])/depth)
                pixel=image.getpixel((w//2,py))
                self.assertGreater(pixel[0],pixel[1]*1.7,(name,pixel))
                pose['towerRGB']=pixel
            poses[name]=pose
        def until(test):
            page.keyboard.down('w')
            try:
                limit=time.monotonic()+20
                while not test():
                    if time.monotonic()>limit:self.fail('stalled '+str(canvas.get_attribute('data-z')))
                    page.wait_for_timeout(40)
            finally:page.keyboard.up('w')
            page.wait_for_timeout(280)
        capture('public-path',True)
        until(lambda:canvas.get_attribute('data-stop')=='visit-0')
        capture('temple-axis',True)
        until(lambda:canvas.get_attribute('data-stop')=='visit-1')
        capture('forecourt',True)
        start=canvas.bounding_box()
        def turn(dx):
            x=start['x']+start['width']/2;y=start['y']+start['height']/2
            page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+dx,y);page.mouse.up()
        turn(130)
        capture('turn-at-tower')
        turn(197);turn(197)
        self.assertLess(abs(float(canvas.get_attribute('data-yaw'))-math.pi),.02)
        until(lambda:float(canvas.get_attribute('data-z'))>11.5)
        capture('back-on-public-path')
        self.assertLess(abs(poses['back-on-public-path']['x']-poses['public-path']['x']),.15)
        expect(page.locator('#campus-stops [data-visited=true]')).to_have_count(2)
        if evidence:(Path(evidence)/'walk.json').write_text(json.dumps(poses,indent=2)+'\n')


if __name__=='__main__':unittest.main()
