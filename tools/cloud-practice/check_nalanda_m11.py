"""Walk the M11 west doorway, open court and southern stone column row with keyboard and touch."""
import argparse
from base64 import b64decode
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_nalanda_m1 import MonasteryJourney
from check_walk_motion import ROOT, frames


def exercise(browser,origin,output,touch):
    lang='zh' if touch else 'en'
    context=browser.new_context(viewport={'width':390 if touch else 1280,'height':800},has_touch=touch,is_mobile=touch)
    context.add_init_script('window.nativeRaf=requestAnimationFrame.bind(window);window.nativeCancel=cancelAnimationFrame.bind(window)')
    try:
        walk=MonasteryJourney(context,origin,lang,touch,'M11')
        trail=[]
        for name,axis,value,station in [
            ('approach','z',10.4,'west-portico'),('cross west doorway','z',8.1,'west-portico'),
            ('open court','z',0,'court'),('enter north gallery','x',-5.15,'north-gallery'),
            ('north doorway inbound','x',-5.68,'north-threshold'),('inside northern example','x',-6.45,'north-cell'),
            ('north doorway outbound','x',-5.68,'north-threshold'),('leave north gallery','x',-5.15,'north-gallery'),
            ('return to the sky','x',0,'court'),('return through original gate','z',8.1,'west-portico'),
            ('outside after north loop','z',10.4,'west-portico'),('turn towards south','z',2,'court'),('south colonnade','x',6.1,'south-gallery'),
            ('southern stone row','z',-3,'south-gallery'),
            ('align between columns','z',-4.55,'south-gallery'),('cross into court','x',3.52,'court'),
            ('east gallery','z',-6.65,'east-gallery'),('enter through sill','z',-7.32,'cell-sill'),
            ('inside east example','z',-8.1,'east-cell'),('back across sill','z',-7.32,'cell-sill'),
            ('back under east gallery','z',-6.65,'east-gallery'),('back in open court','z',-4.55,'court'),
            ('back under south gallery','x',6.1,'south-gallery'),('southwest corner','z',7.48,'southwest'),
            ('west portico inside','x',0,'west-portico'),('exit original doorway','z',10.6,'west-portico')]:
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            trail.append({'leg':name,'station':station,'pose':walk.pose()})
            if station.startswith('north-') or name in ['return to the sky','return through original gate','outside after north loop']:
                trail[-1]['gpu']=walk.canvas.evaluate('''c=>{const g=c.getContext("webgl"),p=g.getParameter(g.CURRENT_PROGRAM);
                    const read=k=>g.getUniform(p,g.getUniformLocation(p,k));return [...read("camera"),read("eye"),read("pitch")]}''')
            if name in ['return through original gate','outside after north loop']:
                expected='gateway' if name=='return through original gate' else 'open'
                expect(walk.canvas).to_have_attribute('data-space',expected)
                trail[-1]['space']=expected
            if station in ['north-gallery','north-threshold','north-cell','east-gallery','cell-sill','east-cell','court']:
                expected={'north-gallery':'gallery','north-threshold':'threshold','north-cell':'cell','east-gallery':'gallery','cell-sill':'threshold','east-cell':'cell','court':'open'}[station]
                expect(walk.canvas).to_have_attribute('data-space',expected)
                trail[-1]['space']=expected
            if name in ['approach','southern stone row','east gallery','inside east example','enter north gallery','inside northern example']:
                if name=='southern stone row':walk.drive('e',118)
                if name=='inside east example':walk.drive('e',118)
                if name=='enter north gallery':walk.drive('q',59)
                if name=='inside northern example':walk.drive('e',59)
                clip=walk.canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}')
                image=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (output/(lang+'-'+station+'.png')).write_bytes(b64decode(image['data']))
                if name in ['southern stone row','inside east example']:walk.drive('q',118)
                if name=='enter north gallery':walk.drive('e',59)
                if name=='inside northern example':walk.drive('q',59)
            if name in ['southwest corner','inside east example','inside northern example']:
                target=walk.page.locator('#visit-note').evaluate('a=>a.href')
                static=browser.new_page(java_script_enabled=False)
                static.goto(target)
                expect(static.locator('#observation-title h2')).to_contain_text('M11')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-'+station)
                static.close()
                walk.page.bring_to_front()
        walk.to('x',2.0);walk.press('w')
        frames(walk.page,1,0);frames(walk.page,100,1000/60)
        blocked=walk.pose()
        assert blocked[3]=='wall' and 8.90<blocked[1]<8.98,blocked
        walk.release('w');frames(walk.page,12,1000/60)
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=walk.page.locator('[data-m11-return]')
        if touch:back.tap(no_wait_after=True)
        else:back.click(no_wait_after=True)
        walk.page.wait_for_url('**/campus?**#nalanda-building-M11',wait_until='commit',timeout=60000)
        expect(walk.page.locator('#nalanda-building-M11 h4')).to_be_visible(timeout=60000)
        assert 'region=asia' in walk.page.url
        return {'lang':lang,'input':'emulated touch' if touch else 'keyboard','trail':trail,
                'doorFlankContact':blocked,'return':walk.page.url.split('/monastery/earth',1)[1]}
    finally:context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('output',type=Path)
    output=parser.parse_args().output;output.mkdir(parents=True,exist_ok=True)
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                            env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for touch in [False,True]:
                result=exercise(browser,origin,output,touch)
                (output/(result['lang']+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
            browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':
    main()
