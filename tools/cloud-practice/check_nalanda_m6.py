"""Walk the M6 west gate, hearth court and east verandah with keyboard and touch."""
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
        walk=MonasteryJourney(context,origin,lang,touch,'M6')
        def tilt(pixels):
            target=walk.page.locator('#touch-look') if touch else walk.canvas
            target.evaluate('el=>el.scrollIntoView({block:"center",behavior:"instant"})')
            box=target.bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2
            if touch:
                for kind,points in [('touchStart',[{'x':x,'y':y}]),('touchMove',[{'x':x,'y':y+pixels}]),('touchEnd',[])]:
                    walk.session.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':points})
            else:
                walk.page.mouse.move(x,y);walk.page.mouse.down()
                walk.page.mouse.move(x,y+pixels,steps=4);walk.page.mouse.up()
            frames(walk.page,3,1000/60)
        trail=[]
        for name,axis,value,station in [
            ('west gate','z',10.5,'west-gate'),('cross threshold','z',7.90,'west-gate'),
            ('west gallery','z',6.55,'west-verandah'),('turn into courtyard','z',4.25,'brick-court'),
            ('face the northwest well','x',-1.90,'northwest-well'),('turn around the rim','z',3,'brick-court'),
            ('reach the north gallery','x',-5.90,'north-gallery'),('return to the axis','x',0,'brick-court'),
            ('reach the south gallery','x',5.90,'south-verandah'),('return north to the court','x',0,'brick-court'),
            ('between hearths','z',.5,'brick-court'),('east gallery','z',-6.25,'east-verandah'),
            ('north along east gallery','x',-2.8,'east-verandah'),('back to door axis','x',0,'east-verandah'),
            ('back across court','z',1,'brick-court'),('exit west gate','z',10.5,'west-gate')]:
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            trail.append({'leg':name,'station':station,'pose':walk.pose()})
            if name in ['west gallery','east gallery','reach the north gallery','reach the south gallery']:
                expect(walk.canvas).to_have_attribute('data-space','gallery')
            if name=='cross threshold':
                expect(walk.canvas).to_have_attribute('data-space','gateway')
            if name in ['west gate','cross threshold','west gallery','turn into courtyard']:
                assert walk.pose()[2]==.12,walk.pose()
            if station=='northwest-well':
                walk.press('a');frames(walk.page,1,0);frames(walk.page,35,1000/60)
                hit=walk.pose();assert hit[3]=='wall',hit
                trail[-1]['rimContact']=hit
                walk.release('a');frames(walk.page,12,1000/60)
                walk.to('x',-1.90)
                walk.drive('q',59);tilt(120)
                trail[-1]['viewPitch']=float(walk.canvas.get_attribute('data-pitch'))
                assert trail[-1]['viewPitch']<-.6
            if name in ['between hearths','east gallery','face the northwest well']:
                clip=walk.canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}')
                image=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (output/(lang+'-'+station+'.png')).write_bytes(b64decode(image['data']))
            if station=='northwest-well':tilt(-120);walk.drive('e',59)
            if name in ['west gallery','reach the south gallery','face the northwest well','east gallery']:
                target=walk.page.locator('#visit-note').evaluate('a=>a.href')
                static=browser.new_page(java_script_enabled=False)
                static.goto(target)
                expect(static.locator('#observation-title h2')).to_contain_text('M6')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-'+station)
                static.close()
                walk.page.bring_to_front()
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=walk.page.locator('[data-m6-return]')
        if touch:back.tap(no_wait_after=True)
        else:back.click(no_wait_after=True)
        walk.page.wait_for_url('**/campus?**#nalanda-building-M6',wait_until='commit',timeout=60000)
        expect(walk.page.locator('#nalanda-building-M6 h4')).to_be_visible(timeout=60000)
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
