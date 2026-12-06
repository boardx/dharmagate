"""Walk the early M4 east-wall doorway to the M5 south verandah and back."""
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
        walk=MonasteryJourney(context,origin,lang,touch,'M5',via='[data-related-walk]')
        expect(walk.page.locator('h1')).to_contain_text('推演' if touch else 'hypothesis')
        trail=[]
        for name,axis,value,station,space in [
            ('M4 side','z',8.1,'m4-side','open'),
            ('cross M4 east wall','z',5.1,'threshold','gateway'),
            ('enter M5 south verandah','z',2.3,'south-verandah','gallery'),
            ('own doorway axis','z',.35,'south-verandah','gallery'),
            ('cross open court','x',-4.8,'open-court','open'),
            ('north gallery','x',-7.45,'north-verandah','gallery'),
            ('cross sample sill','x',-9.05,'north-cell-example','cell'),
            ('inside sample cell','x',-10.1,'north-cell-example','cell'),
            ('leave by same door','x',-7.45,'north-verandah','gallery'),
            ('return across court','x',-4.8,'open-court','open'),
            ('back under south gallery','x',0,'south-verandah','gallery'),
            ('return through M4 doorway','z',5.1,'threshold','gateway'),
            ('M4 side again','z',8.1,'m4-side','open')]:
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            expect(walk.canvas).to_have_attribute('data-space',space)
            trail.append({'leg':name,'station':station,'space':space,'pose':walk.pose()})
            if name=='inside sample cell':
                walk.drive('e',60)
                clip=walk.canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}')
                image=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (output/(lang+'-sample-cell.png')).write_bytes(b64decode(image['data']))
                walk.drive('q',60)
            if name in ['north gallery','inside sample cell']:
                static=browser.new_page(java_script_enabled=False)
                static.goto(walk.page.locator('#visit-note').evaluate('a=>a.href'))
                expect(static.locator('#observation-title h2')).to_contain_text('M5')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-'+station)
                expect(static.locator('#observation-title')).to_contain_text('类型推演' if touch else 'hypothesis')
                assert '/north-example?' in static.url
                static.close()
                walk.page.bring_to_front()
        walk.to('x',-2.1);walk.press('w')
        frames(walk.page,1,0);frames(walk.page,100,1000/60)
        blocked=walk.pose()
        assert blocked[3]=='wall' and 5.51<blocked[1]<5.65,blocked
        walk.release('w');frames(walk.page,12,1000/60)
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        walk.return_to_record('M5')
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
