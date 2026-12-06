"""Walk through both Nalanda turns. Compare live inset vectors, scene pose and named landmarks."""
import argparse
import base64
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import Course
from check_walk_motion import ROOT, CLOCK, frames as step_frames
from check_nalanda_public_route import TRACE

def replay(browser,origin,lang,output):
    class JunctionWalk(Course):
        def __init__(self):
            self.page=browser.new_page(viewport={'width':390,'height':844})
            self.page.add_init_script(script=TRACE)
            self.page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-28')
            self.page.locator('#DG-28 [data-site-primary]').click()
            self.page.locator('#campus-start').click()
            self.canvas=self.page.locator('#campus-canvas')
            expect(self.canvas).to_be_focused()
            self.page.wait_for_timeout(150)
            self.page.evaluate(CLOCK,'fixedInput')
            self.page.evaluate('walkTrace.attachClock()')
            self.log={}
            yaw=float(self.canvas.get_attribute('data-yaw'))
            key='q' if yaw>0 else 'e'
            self.page.keyboard.down(key)
            step_frames(self.page,1,0);step_frames(self.page,1,abs(yaw)/1.6*1000)
            self.page.keyboard.up(key);step_frames(self.page,2,1000/60)
    course=JunctionWalk()
    page=course.page
    session=page.context.new_cdp_session(page)
    captures=[]
    try:
        for axis,at,stop,target,direction in [
            (None,None,'path','tower','north'),('z',6.9,'temple-3','turning','north'),
            ('z',2.08,'path','gate','east'),('x',2.1,'path','court','east'),
            ('x',6.2,'m9-court','gallery','north')]:
            if axis:course.to(axis,at)
            expect(course.canvas).to_have_attribute('data-stop',stop)
            inset=page.locator('#campus-junction-map')
            expect(inset).to_be_visible()
            expect(inset).to_have_attribute('data-target',target)
            record=inset.evaluate("""m=>{
              const n=(e,k)=>Number(e.getAttribute(k)),l=m.querySelector('line'),p=m.querySelector('[data-position]'),d=m.querySelector('[data-destination]');
              const c=document.querySelector('#campus-canvas'),gl=c.getContext('webgl'),program=gl.getParameter(gl.CURRENT_PROGRAM);
              return {pose:Array.from(gl.getUniform(program,gl.getUniformLocation(program,'camera'))),
                vector:['x1','y1','x2','y2'].map(k=>n(l,k)),here:['cx','cy'].map(k=>n(p,k)),next:['cx','cy'].map(k=>n(d,k)),
                title:m.querySelector('title').textContent,hint:document.querySelector('#campus-landmark-cue').textContent};
            }""")
            x,z,tx,tz=record['vector']
            assert record['here']==[x,z] and record['next']==[tx,tz]
            assert max(abs(a-b) for a,b in zip(record['pose'][:2],[x,z]))<.006
            assert (tx-x>abs(tz-z) if direction=='east' else z-tz>abs(tx-x)),record
            names={'tower':('三号大塔','Temple 3'),'turning':('双蓝标','double blue bars'),'gate':('西门','west gate'),
                   'court':('庭院','courtyard'),'gallery':('廊柱','gallery posts')}
            assert names[target][lang=='en'] in record['hint']
            assert record['title'].endswith(record['hint'])
            assert ({'east':('东','east'),'north':('北','north')}[direction][lang=='en']) in record['hint']
            if target in ('turning','gate','gallery'):
                assets=[]
                for name,loc in [('scene',course.canvas),('prompt-map',page.locator('#campus-public-cue'))]:
                    box=loc.evaluate("""e=>{const r=e.getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1}}""")
                    data=session.send('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':box})
                    file=output/(lang+'-'+target+'-'+name+'.png')
                    file.write_bytes(base64.b64decode(data['data']))
                    assets.append({'file':file.name,'sha256':hashlib.sha256(file.read_bytes()).hexdigest()})
                record['captures']=assets
            captures.append(dict(stop=stop,target=target,worldDirection=direction,**record))
        frames=page.evaluate('walkTrace.snapshot()')
        keys=sorted({e['code'] for e in frames['inputs'] if e['type']=='keydown' and e['trusted']})
        assert {'KeyW','KeyD'}.issubset(keys) and not any(f['contact'] for f in frames['frames'])
        return dict(language=lang,samples=captures,trustedKeys=keys,frameCount=len(frames['frames']))
    finally:page.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('output',type=Path)
    output=parser.parse_args().output;output.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
            env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try: report={'browser':browser.version,'viewport':[390,844],'input':'native keyboard, controlled 60 Hz walk',
                             'runs':[replay(browser,origin,lang,output) for lang in ('zh','en')]}
                finally:browser.close()
            (output/'junctions.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        finally:server.terminate()
