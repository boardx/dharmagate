"""Follow the public Songgwangsa first visit, check both real bank edges, cross the bridge, read and return."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_collisions import Course
from check_walk_motion import ROOT


def walk(browser,base,lang,dest):
    course=Course(browser,base+'/monastery/earth?lang='+lang+'&walk=available&q=DG-57','#DG-57 [data-site-primary]')
    page=course.page
    assert urlsplit(page.url).fragment=='first-walk'
    scene=course.canvas
    logs=[]
    def capture(label):
        clip=scene.evaluate('''c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();
            return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}''')
        cdp=page.context.new_cdp_session(page)
        try:data=base64.b64decode(cdp.send('Page.captureScreenshot',{'format':'png','clip':clip})['data'])
        finally:cdp.detach()
        name=lang+'-'+label+'.png';(dest/name).write_bytes(data)
        logs.append({'stage':label,'pose':course.pose(),'station':scene.get_attribute('data-stop'),
                     'image':name,'sha256':hashlib.sha256(data).hexdigest()})
    try:
        course.to('z',6);expect(scene).to_have_attribute('data-stop','visit-0')
        capture('stream-approach')
        course.to('x',3);course.hit('approach bank',['w'],'ledge')
        front=course.pose();assert 4.70<=front[1]<=4.78,front
        course.to('z',6);course.to('x',0);course.to('z',3)
        capture('bridge-to-gate')
        course.hit('bridge rail',['d'],'wall')
        course.to('x',0);course.to('z',.75);course.to('x',3)
        course.hit('courtyard bank',['s'],'ledge')
        rear=course.pose();assert 1.22<=rear[1]<=1.30,rear
        course.to('z',.72);course.to('x',1.78);course.hit('forecourt gate post',['w'],'wall')
        course.to('z',.8);course.to('x',0);course.to('z',-4)
        expect(scene).to_have_attribute('data-stop','visit-1')
        capture('forecourt')
        page.locator('#route-text-link').click()
        expect(page.locator('#route-observation')).to_have_text('Monastic forecourt' if lang=='en' else '寺院前庭')
        expect(page.locator('#route-sources a[href*="visitkorea.or.kr"]').first).to_be_visible()
        page.locator('[data-return-stop]').click()
        expect(scene).to_have_attribute('data-stop','visit-1',timeout=20000)
        return {'lang':lang,'views':logs,'contacts':course.log,'restored':course.pose()}
    finally:page.close()


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('directory',type=Path)
    dest=ap.parse_args().directory;dest.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps({'item':'EARTH-26.02','environment':'local public directory, Chromium SwiftShader, keyboard',
                    'walks':[walk(browser,origin,lang,dest) for lang in ['en','zh']]},ensure_ascii=False,indent=2))
                browser.close()
        finally:server.terminate()
