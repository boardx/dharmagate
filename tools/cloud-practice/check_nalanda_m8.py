"""Walk the M8 porches, court and surrounding verandah with keyboard and touch."""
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
        walk=MonasteryJourney(context,origin,lang,touch,'M8')
        trail=[]
        for name,axis,value,station in [
            ('front porch','z',10.5,'front-porch'),('rear porch','z',6.5,'rear-porch'),
            ('open court','z',1.4,'courtyard'),('southern verandah','x',6.1,'south-verandah'),
            ('back across court','x',0,'courtyard'),('return through rear porch','z',6.5,'rear-porch'),
            ('exit by front porch','z',10.5,'front-porch')]:
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            trail.append({'leg':name,'station':station,'pose':walk.pose()})
            if name in ['front porch','southern verandah']:
                clip=walk.canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}')
                image=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (output/(lang+'-'+station+'.png')).write_bytes(b64decode(image['data']))
            if name=='southern verandah':
                target=walk.page.locator('#visit-note').evaluate('a=>a.href')
                static=browser.new_page(java_script_enabled=False)
                static.goto(target)
                expect(static.locator('#observation-title h2')).to_contain_text('M8')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-south-verandah')
                static.close()
                walk.page.bring_to_front()
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=walk.page.locator('[data-m8-return]')
        if touch:back.tap(no_wait_after=True)
        else:back.click(no_wait_after=True)
        walk.page.wait_for_url('**/campus?**#nalanda-building-M8',wait_until='commit',timeout=60000)
        expect(walk.page.locator('#nalanda-building-M8 h4')).to_be_visible(timeout=60000)
        assert 'region=asia' in walk.page.url
        return {'lang':lang,'input':'emulated touch' if touch else 'keyboard','trail':trail,
                'return':walk.page.url.split('/monastery/earth',1)[1]}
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
