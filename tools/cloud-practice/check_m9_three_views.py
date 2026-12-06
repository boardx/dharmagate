"""Compare two real campus builds at the same three walked camera poses and three widths."""
import argparse
import base64
from contextlib import ExitStack
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import Course, DT
from check_walk_motion import CLOCK, ROOT, frames
from check_nalanda_teaching import face

def start(stack,root):
    server=stack.enter_context(subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,
        stdout=subprocess.PIPE,text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}))
    stack.callback(server.terminate)
    return 'http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc

class Walk(Course):
    def __init__(self,browser,origin,width,low):
        self.page=browser.new_page(viewport={'width':width,'height':844})
        self.page.goto(origin+'/monastery/earth?lang=en&q=DG-28')
        self.page.locator('#DG-28 [data-site-primary]').click()
        self.page.locator('#campus-start').click()
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        if low:self.page.locator('#campus-quality').select_option('low')
        self.canvas.focus()
        self.page.wait_for_timeout(180)
        self.page.evaluate(CLOCK,'fixedInput')
        self.log={}
        face(self,0)
        # A small downward look includes the edge of the two gallery treads.
        box=self.canvas.bounding_box();cx=box['x']+box['width']/2;cy=box['y']+box['height']/2
        self.page.mouse.move(cx,cy);self.page.mouse.down()
        self.page.mouse.move(cx,cy+24);self.page.mouse.up();frames(self.page,3,DT)
        self.canvas.focus()
        self.trail=[]
    def to(self,axis,target):
        super().to(axis,target)
        x,z,g,hit=self.pose()
        assert not hit,(axis,target,hit)
        self.trail.append({'x':x,'z':z,'ground':g,'station':self.canvas.get_attribute('data-stop')})

def run(browser,origin,build,width,out):
    walk=Walk(browser,origin,width,build=='low')
    page=walk.page
    session=page.context.new_cdp_session(page)
    records=[]
    def capture(label,tx,tz):
        x,z=walk.pose()[:2]
        face(walk,math.atan2(tx-x,z-tz))
        for w in [320,390,1000]:
            page.set_viewport_size({'width':w,'height':844})
            page.evaluate('window.dispatchEvent(new Event("resize"))')
            frames(page,4,DT)
            pose=walk.canvas.evaluate("""c=>{
              const gl=c.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM),u=k=>gl.getUniform(p,gl.getUniformLocation(p,k));
              return {camera:Array.from(u('camera')),eye:u('eye'),pitch:u('pitch'),buffer:[c.width,c.height]};
            }""")
            clip=walk.canvas.evaluate("""c=>{const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}""")
            shot=session.send('Page.captureScreenshot',{'format':'png','clip':clip,'captureBeyondViewport':True})
            f=out/(build+'-'+str(w)+'-'+label+'.png')
            f.write_bytes(base64.b64decode(shot['data']))
            records.append({'width':w,'landmark':label,'lookAt':[tx,tz],**pose,'file':f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()})
        page.set_viewport_size({'width':width,'height':844})
        page.evaluate('window.dispatchEvent(new Event("resize"))');frames(page,4,DT)
        walk.canvas.focus();face(walk,0)
    try:
        walk.to('z',2.08);capture('west-gate',2.2,2.125)
        walk.to('x',6.2);expect(walk.canvas).to_have_attribute('data-stop','m9-court')
        capture('teaching-seat',9.08,3.50)
        walk.to('z',-2.00);expect(walk.canvas).to_have_attribute('data-stop','gallery')
        capture('gallery-exit',6.2,2.1)
        walk.to('z',2.08);walk.to('x',.22)
        expect(walk.canvas).to_have_attribute('data-stop','path')
        return {'build':build,'walkWidth':width,'walk':walk.trail,'views':records}
    finally:page.close()

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('baseline',type=Path);p.add_argument('output',type=Path)
    args=p.parse_args();out=args.output;out.mkdir(parents=True,exist_ok=True)
    with ExitStack() as stack:
        old=start(stack,args.baseline.resolve());now=start(stack,ROOT)
        pw=stack.enter_context(sync_playwright())
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        stack.callback(browser.close)
        cases=[]
        for build,origin,width in [('before',old,1000),('after',now,390),('low',now,320)]:
            case=run(browser,origin,build,width,out);cases.append(case)
            (out/(build+'.json')).write_text(json.dumps(case,indent=2))
        checks=[]
        for before,after,low in zip(*(c['views'] for c in cases)):
            for other in (after,low):
                assert (before['landmark'],before['width'])==(other['landmark'],other['width'])
                assert all(abs(a-b)<.001 for a,b in zip(before['camera']+[before['eye'],before['pitch']],other['camera']+[other['eye'],other['pitch']])),(before,other)
            old=Image.open(out/before['file']).convert('RGB');new=Image.open(out/after['file']).convert('RGB')
            diff=ImageChops.difference(old,new);changed=sum(px!=(0,0,0) for px in diff.getdata())
            assert changed>.001*old.width*old.height,(before['file'],changed)
            checks.append({'width':before['width'],'landmark':before['landmark'],'changedPixels':changed,
                           'meanAbsoluteRGB':ImageStat.Stat(diff).mean,'dimensions':old.size})
        (out/'comparison.json').write_text(json.dumps({'browser':browser.version,'comparison':checks},indent=2))
