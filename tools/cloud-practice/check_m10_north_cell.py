"""Walk from the M10 west entrance into its illustrative northern cell and back outside."""
import argparse
import base64
import gzip
from io import BytesIO
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from PIL import Image
from playwright.sync_api import expect,sync_playwright
from check_nalanda_m1 import MonasteryJourney
from check_walk_motion import ROOT,frames

DT=1000/60

def sky_fraction(png,clear_colour):
    image=Image.open(BytesIO(png)).convert('RGB')
    width,height=image.size
    sample=image.crop((int(width*.35),int(height*.12),int(width*.65),int(height*.45)))
    colours=sample.getcolors(maxcolors=sample.width*sample.height)
    sky=sum(count for count,pixel in colours if all(abs(c-s)<=2 for c,s in zip(pixel,clear_colour)))
    return sky/(sample.width*sample.height)


def run(browser,origin,out,touch):
    lang='zh' if touch else 'en'
    width=390 if touch else 1280
    ctx=browser.new_context(viewport={'width':width,'height':800},is_mobile=touch,has_touch=touch)
    ctx.add_init_script('window.nativeRaf=requestAnimationFrame.bind(window);window.nativeCancel=cancelAnimationFrame.bind(window)')
    try:
        walk=MonasteryJourney(ctx,origin,lang,touch,'M10')
        page=walk.page;canvas=walk.canvas;records=[];sky_checks={}
        clear_colour=canvas.evaluate("c=>Array.from(c.getContext('webgl').getParameter(c.getContext('webgl').COLOR_CLEAR_VALUE)).slice(0,3).map(x=>Math.round(x*255))")
        page.evaluate("""()=>{const real=window.stepWalkFrame,c=document.querySelector('#campus-canvas'),gl=c.getContext('webgl');
          const prog=gl.getParameter(gl.CURRENT_PROGRAM),loc=k=>gl.getUniformLocation(prog,k);
          const cam=loc('camera'),eye=loc('eye'),pitch=loc('pitch');window.m10frames=[];window.m10leg='approach';
          window.stepWalkFrame=dt=>{const n=real(dt);if(n)m10frames.push({leg:m10leg,pose:[...gl.getUniform(prog,cam),gl.getUniform(prog,eye),gl.getUniform(prog,pitch)],
            stop:c.dataset.stop,space:c.dataset.space,ground:+c.dataset.ground,contact:c.dataset.obstruction});return n};
        }""")
        def orient(target):
            yaw=float(canvas.get_attribute('data-yaw'));delta=math.remainder(target-yaw,2*math.pi)
            if abs(delta)<.002:return
            key='q' if delta<0 else 'e'
            count=math.ceil(abs(delta)/(.025))
            walk.press(key);frames(page,1,0)
            frames(page,count,1000*abs(delta)/(1.6*count))
            walk.release(key);frames(page,3,DT)
            assert abs(math.remainder(target-float(canvas.get_attribute('data-yaw')),2*math.pi))<.01
        def forward(name,axis,target,stop,space):
            page.evaluate('leg=>window.m10leg=leg',name)
            previous=walk.pose()[axis]
            for _ in range(4):
                gap=abs(target-walk.pose()[axis])
                if gap<.075:break
                walk.drive('w',max(2,round((gap+.06)*60/2.34)))
            assert abs(walk.pose()[axis]-target)<.08,(name,previous,walk.pose())
            expect(canvas).to_have_attribute('data-stop',stop)
            expect(canvas).to_have_attribute('data-space',space)
            last=page.evaluate('m10frames.at(-1)')
            records.append({'leg':name,'pose':last['pose'],'stop':stop,'space':space})
            if name in ('north gallery','inside example cell','outdoors'):
                clip=canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const r=c.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}}')
                shot=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                png=base64.b64decode(shot['data'])
                (out/(lang+'-'+space+'.png')).write_bytes(png)
                if space=='cell':
                    sky_checks['facingBackWall']=sky_fraction(png,clear_colour)
                    assert sky_checks['facingBackWall']<.005,sky_checks
        forward('outside west gate',1,10.4,'west-gate','open')
        forward('under west lintel',1,8.59,'west-gate','gateway')
        forward('paved courtyard',1,1.35,'open-court','open')
        orient(-math.pi/2)
        forward('north gallery',0,-4.85,'north-gallery','gallery')
        forward('inbound threshold',0,-5.78,'north-sill','threshold')
        forward('inside example cell',0,-6.49,'north-cell','cell')
        notes=page.locator('#visit-note').evaluate('a=>a.href')
        static=browser.new_page(java_script_enabled=False)
        try:
            static.goto(notes);expect(static.locator('#observation-title')).to_contain_text('M10')
            assert 'note=north-cell' in notes and static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-north-cell')
            assert static.locator('#evidence a[href*="1930-34.c10"]').count()==1
        finally:static.close();page.bring_to_front()
        orient(math.pi/2)
        clip=canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const r=c.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}}')
        shot=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
        png=base64.b64decode(shot['data'])
        (out/(lang+'-from-cell.png')).write_bytes(png)
        sky_checks['facingDoor']=sky_fraction(png,clear_colour)
        assert sky_checks['facingDoor']>.005,sky_checks
        forward('outbound threshold',0,-5.78,'north-sill','threshold')
        forward('back under north gallery',0,-4.85,'north-gallery','gallery')
        forward('back under open sky',0,0,'open-court','open')
        orient(math.pi)
        forward('exit same west lintel',1,8.59,'west-gate','gateway')
        forward('outdoors',1,10.6,'west-gate','open')
        raw=page.evaluate('m10frames')
        max_step=max(math.dist(a['pose'][:2],b['pose'][:2]) for a,b in zip(raw,raw[1:]))
        assert max_step<.08 and all(not r['contact'] for r in raw),(max_step,records)
        transitions=[]
        for row in raw:
            if not transitions or transitions[-1]!=row['space']:transitions.append(row['space'])
        assert transitions.count('threshold')==2 and transitions.count('cell')==1,transitions
        with gzip.open(out/(lang+'-frames.json.gz'),'wt') as fp:json.dump(raw,fp,separators=(',',':'))
        page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=page.locator('[data-m10-return]')
        if touch:back.tap(no_wait_after=True)
        else:back.click(no_wait_after=True)
        page.wait_for_url('**/campus?**#nalanda-building-M10',wait_until='commit',timeout=60000)
        expect(page.locator('#nalanda-building-M10 h4')).to_be_visible(timeout=60000)
        destination=urlsplit(page.url)
        assert 'region=asia' in destination.query and 'q=DG-28' in destination.query and 'lang='+lang in destination.query
        (out/(lang+'.json')).write_text(json.dumps({'width':width,'input':'CDP touch' if touch else 'native keyboard','stops':records,'upperCentralSkyFractions':sky_checks,'return':destination.path+'?'+destination.query+'#'+destination.fragment,'transitions':transitions,
            'frames':len(raw),'maximumStepSceneUnits':max_step,'noScriptNote':urlsplit(notes).path+'?'+urlsplit(notes).query},ensure_ascii=False,indent=2))
    finally:ctx.close()

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('output',type=Path);o=p.parse_args().output;o.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    for touch in [False,True]:run(browser,origin,o,touch)
                finally:browser.close()
        finally:server.terminate()
