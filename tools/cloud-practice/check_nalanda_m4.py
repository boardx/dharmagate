"""Walk the M4 west doorway, open court and east verandah with keyboard and touch."""
import argparse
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
        walk=MonasteryJourney(context,origin,lang,touch,'M4')
        trail=[]
        for name,axis,value,station,space in [
            ('west approach','z',8.4,'west-approach','open'),
            ('inside west doorway','z',5,'west-verandah','gallery'),
            ('cross court','z',0,'court','open'),
            ('east verandah','z',-4.8,'east-verandah','gallery'),
            ('follow east verandah north','x',-2,'east-verandah','gallery'),
            ('back to axis','x',0,'east-verandah','gallery'),
            ('cross open court again','z',0,'court','open'),
            ('leave by same west doorway','z',8.4,'west-approach','open')]:
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            expect(walk.canvas).to_have_attribute('data-space',space)
            trail.append({'leg':name,'station':station,'space':space,'pose':walk.pose()})
            if name=='east verandah':
                static=browser.new_page(java_script_enabled=False)
                static.goto(walk.page.locator('#visit-note').evaluate('a=>a.href'))
                expect(static.locator('#observation-title h2')).to_contain_text('M4')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-east-verandah')
                static.close()
                walk.page.bring_to_front()
        walk.to('x',-2.1);walk.press('w')
        frames(walk.page,1,0);frames(walk.page,100,1000/60)
        blocked=walk.pose()
        assert blocked[3]=='wall' and 6.42<blocked[1]<6.49,blocked
        walk.release('w');frames(walk.page,12,1000/60)
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=walk.page.locator('[data-m4-return]')
        if touch:back.tap(no_wait_after=True)
        else:back.click(no_wait_after=True)
        walk.page.wait_for_url('**/campus?**#nalanda-building-M4',wait_until='commit',timeout=60000)
        expect(walk.page.locator('#nalanda-building-M4 h4')).to_be_visible(timeout=60000)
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
