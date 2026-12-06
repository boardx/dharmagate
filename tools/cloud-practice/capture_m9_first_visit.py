"""Capture matched desktop/touch and normal/low views along the first visit to M9."""
import base64
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_nalanda_four_destinations import CampusJourney
from check_walk_motion import CLOCK, ROOT, frames

class FirstVisit(CampusJourney):
    def __init__(self,context,origin,touch):
        self.page=context.new_page();self.touch=touch
        self.page.goto(origin+'/monastery/earth?lang=zh&q=DG-28')
        self.activate(self.page.locator('#DG-28 [data-site-primary]'))
        self.activate(self.page.locator('#campus-start'))
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.wait_for_timeout(120)
        self.session=context.new_cdp_session(self.page) if touch else None
        self.page.evaluate(CLOCK,'fixedInput')

def visit(browser,origin,out,touch):
    profile='touch' if touch else 'desktop'
    context=browser.new_context(viewport={'width':390 if touch else 1100,'height':844},
                                has_touch=touch,is_mobile=touch,device_scale_factor=1)
    try:
        c=FirstVisit(context,origin,touch)
        page=c.page
        page.evaluate("""()=>{window.acceptedInputs=[];for(const type of ['keydown','pointerdown'])
          document.addEventListener(type,e=>{if(e.isTrusted)acceptedInputs.push([type,e.pointerType||e.code,
            e.target.closest('[data-action]')?.dataset.action||e.target.id])},true)}""")
        quality=page.locator('#campus-quality')
        rows=[]; capture_session=context.new_cdp_session(page)
        def angle(target):
            delta=target-float(c.canvas.get_attribute('data-yaw'))
            if abs(delta)>.015:c.drive('e' if delta>0 else 'q',round(abs(delta)*60/1.6))
        def capture(name,station,yaw,probe):
            expect(c.canvas).to_have_attribute('data-stop',station)
            angle(yaw)
            row={'profile':profile,'station':station,'view':name,'images':{}}
            for level in ['normal','low']:
                quality.select_option(level);frames(page,4,1000/60)
                c.canvas.evaluate('c=>c.scrollIntoView({block:"center",behavior:"instant"})')
                pose=c.canvas.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.yaw,+c.dataset.pitch]')
                if 'pose' in row:assert pose==row['pose']
                row['pose']=pose
                filename=f'{profile}-{name}-{level}.png'
                c.canvas.evaluate("c=>{const gl=c.getContext('webgl'); if(gl)gl.finish()}")
                page.wait_for_timeout(120)
                picture=capture_session.send('Page.captureScreenshot',{'format':'png','fromSurface':True})
                (out/filename).write_bytes(base64.b64decode(picture['data']))
                row['images'][level]={'file':filename,'sha256':hashlib.sha256((out/filename).read_bytes()).hexdigest()}
            quality.select_option('low');c.canvas.focus()
            row['cue']=page.locator('#campus-landmark-cue').inner_text()
            row['compass']=page.locator('#campus-compass').inner_text()
            angle(0)
            before=c.pose()
            n=page.evaluate('acceptedInputs.length')
            c.drive(probe,12)
            after=c.pose()
            controls=page.evaluate('n=>acceptedInputs.slice(n)',n)
            assert math.dist(before[:2],after[:2])>.05 and controls,(profile,name,before,after,controls)
            row['probe']={'key':probe,'requestedFrames':12,'before':before,'after':after,'trustedInputs':controls,
                          'resultStop':c.canvas.get_attribute('data-stop')}
            axis='z' if probe in ('s','w') else 'x'
            c.to(axis,before[1 if axis=='z' else 0])
            rows.append(row)
            print(profile,name,pose,flush=True)
        capture('south','path',0,'s')
        c.to('z',6.9);capture('temple3','temple-3',-math.pi/2,'d')
        c.to('z',2.08);c.to('x',2.1);c.to('x',6.2);capture('m9','m9-court',2.05,'w')
        assert len(rows)==3
        return rows
    finally:context.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('out',type=Path);args=parser.parse_args()
    out=args.out.resolve();out.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'PORT':'0'}) as host:
        try:
            origin='http://'+urlsplit(json.loads(host.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                           args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    rows=[r for touch in (False,True) for r in visit(browser,origin,out,touch)]
                    (out/'capture.json').write_text(json.dumps({'browser':browser.version,
                      'entry':'/monastery/earth?lang=zh&q=DG-28','rows':rows},ensure_ascii=False,indent=2)+'\n')
                finally:browser.close()
        finally:host.terminate()
