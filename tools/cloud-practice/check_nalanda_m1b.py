"""Walk the M1B north doorway, oblong court and continuous colonnade with keyboard and touch."""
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
        walk=MonasteryJourney(context,origin,lang,touch,'M1B')
        trail=[]
        for name,axis,value,station in [
            ('approach','z',9,'north-gate'),('cross north doorway','z',5.7,'north-gate'),
            ('oblong court','z',-1.7,'court'),('west colonnade','x',3.45,'west-gallery'),
            ('turn south','z',-5.2,'south-gallery'),('opposite south sanctuary','x',0,'south-gallery'),
            ('north through court','z',0,'court'),('under north verandah','z',5.03,'north-gallery'),
            ('align with separate cell door','x',2.3,'north-gallery'),('cross cell sill','z',6.14,'north-sill'),
            ('inside northern cell','z',7.55,'north-cell'),('leave cell through same sill','z',6.14,'north-sill'),
            ('back under north verandah','z',5.03,'north-gallery'),('back to centre','x',0,'north-gallery'),
            ('return to open court','z',0,'court'),('exit north doorway','z',9,'north-gate')]:
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            trail.append({'leg':name,'station':station,'pose':walk.pose()})
            spaces={'court':'open','north-gallery':'gallery','north-sill':'threshold','north-cell':'cell'}
            if station in spaces:
                expect(walk.canvas).to_have_attribute('data-space',spaces[station])
                trail[-1]['space']=spaces[station]
            if name in ['approach','opposite south sanctuary','inside northern cell']:

                clip=walk.canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}')
                image=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (output/(lang+'-'+station+'.png')).write_bytes(b64decode(image['data']))

            if name in ['opposite south sanctuary','inside northern cell']:
                target=walk.page.locator('#visit-note').evaluate('a=>a.href')
                static=browser.new_page(java_script_enabled=False)
                static.goto(target)
                expect(static.locator('#observation-title h2')).to_contain_text('M1B')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-'+station)
                static.close()
                walk.page.bring_to_front()
        walk.to('x',-2.1);walk.press('w')
        frames(walk.page,1,0);frames(walk.page,100,1000/60)
        blocked=walk.pose()
        assert blocked[3]=='wall' and 6.55<blocked[1]<6.63,blocked
        walk.release('w');frames(walk.page,12,1000/60)
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=walk.page.locator('[data-m1b-return]')
        walk.page.bring_to_front()
        if touch:
            point=back.evaluate('el=>{el.scrollIntoView({block:"center",behavior:"instant"});const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)===el}}')
            assert point.pop('hit'),point
            walk.page.touchscreen.tap(point['x'],point['y'])
        else:
            back.focus()
            walk.page.keyboard.press('Enter')
        walk.page.wait_for_url('**/campus?**#nalanda-building-M1B',wait_until='commit',timeout=60000)
        expect(walk.page.locator('#nalanda-building-M1B h4')).to_be_visible(timeout=60000)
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
