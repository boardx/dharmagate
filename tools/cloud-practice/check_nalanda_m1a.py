"""Walk the M1A north antechamber, open court and interrupted verandah with keyboard and touch."""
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
        walk=MonasteryJourney(context,origin,lang,touch,'M1A')
        trail=[]
        def leg(axis,value,station):
            walk.to(axis,value)
            expect(walk.canvas).to_have_attribute('data-stop',station)
            space=walk.canvas.get_attribute('data-space')
            if station=='court':assert space=='open',space
            trail.append({'stop':station,'pose':walk.pose(),'space':space})
        def probe(key,sign):
            walk.press(key)
            frames(walk.page,1,0);frames(walk.page,180,1000/60)
            pose=walk.pose()
            assert pose[3]=='wall' and 3.55<sign*pose[1]<3.75,pose
            trail.append({'partition':'northwest' if sign>0 else 'southeast','pose':pose})
            walk.release(key);frames(walk.page,12,1000/60)
        def entrance_leg(z,station,space):
            leg('z',z,station)
            expect(walk.canvas).to_have_attribute('data-space',space)
            assert abs(walk.pose()[2]-.12)<.001

        entrance_leg(9,'antechamber','open')
        entrance_leg(7,'antechamber','gateway')
        entrance_leg(5.3,'north-gallery','gallery')
        leg('z',0,'court')
        leg('x',-4.25,'east-gallery')
        leg('z',4.88,'north-gallery')
        expect(walk.canvas).to_have_attribute('data-space','gallery')
        leg('z',5.90,'path')
        expect(walk.canvas).to_have_attribute('data-space','threshold')
        leg('z',7.55,'north-room')
        expect(walk.canvas).to_have_attribute('data-space','cell')
        room_note=browser.new_page(java_script_enabled=False)
        room_note.goto(walk.page.locator('#visit-note').evaluate('a=>a.href'))
        expect(room_note.locator('#observation-title h2')).to_contain_text('M1A')
        assert room_note.locator('[data-return-stop]').get_attribute('href').endswith('#stop-north-room')
        room_note.close()
        walk.page.bring_to_front()
        leg('z',4.88,'north-gallery')
        leg('x',-3.2,'north-gallery')
        walk.press('s');frames(walk.page,1,0);frames(walk.page,100,1000/60)
        contact=walk.pose()
        assert contact[3]=='wall' and 5.42<contact[1]<5.53,contact
        trail.append({'doorJamb':contact})
        walk.release('s');frames(walk.page,12,1000/60)
        leg('z',0,'court')
        leg('x',4.9,'west-gallery')
        probe('s',1)
        leg('x',0,'court')
        leg('z',0,'court')
        leg('x',-4.9,'east-gallery')
        probe('w',-1)
        target=walk.page.locator('#visit-note').evaluate('a=>a.href')
        static=browser.new_page(java_script_enabled=False)
        static.goto(target)
        expect(static.locator('#observation-title h2')).to_contain_text('M1A')
        assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-east-gallery')
        static.close()
        walk.page.bring_to_front()
        leg('x',0,'court')
        entrance_leg(5.3,'north-gallery','gallery')
        entrance_leg(7,'antechamber','gateway')
        entrance_leg(9,'antechamber','open')
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        back=walk.page.locator('[data-m1a-return]')
        if touch:back.tap(no_wait_after=True)
        else:back.click(no_wait_after=True)
        walk.page.wait_for_url('**/campus?**#nalanda-building-M1A',wait_until='commit',timeout=60000)
        expect(walk.page.locator('#nalanda-building-M1A h4')).to_be_visible(timeout=60000)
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
