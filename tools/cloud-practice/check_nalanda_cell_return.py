"""Walk the M9 gallery, try its two closed bays, enter the open cell, read and retrace the route."""
import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_collisions import Course
from check_walk_motion import CLOCK,ROOT
from check_nalanda_teaching import face


def exercise(browser,origin,lang,dest):
    course=Course(browser,origin+'/monastery/earth?lang='+lang+'&q=DG-28','#DG-28 [data-site-primary]')
    page=course.page
    trail=[]
    def stop(label,id_):
        expect(course.canvas).to_have_attribute('data-stop',id_)
        trail.append({'leg':label,'station':id_,'pose':course.pose()})
    def image(label):
        path=dest/(lang+'-'+label+'.png')
        # The exercise drives rAF itself. Capture the compositor surface directly.
        clip=course.canvas.evaluate('''c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();
            return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}''')
        cdp=page.context.new_cdp_session(page)
        try:path.write_bytes(base64.b64decode(cdp.send('Page.captureScreenshot',{'format':'png','clip':clip})['data']))
        finally:cdp.detach()
        return {'file':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    try:
        stop('south entrance','path')
        course.to('z',2.08);stop('main axis junction','path')
        course.to('x',6.2);stop('through west gate','m9-court')
        course.to('z',-.95);stop('north gallery','gallery')
        images=[]
        for x in [5.9,8.55]:
            course.to('x',x)
            if x==5.9:images.append(image('closed-bay'))
            course.hit('double rail at '+str(x),['w'],'wall',1.3)
            assert -2.6<course.pose()[1]<-1.95,course.pose()
            course.to('z',-.95)
        course.to('x',7.2)
        face(course,math.pi/2);images.append(image('open-door'));face(course,0)
        course.to('x',11.6);stop('across open sill','cell')
        before=course.canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')
        page.locator('#route-text-link').click()
        notes=page.locator('#route-observation')
        expect(notes).to_have_text('Example monastic cell' if lang=='en' else '示例僧房')
        notePath=urlsplit(page.url)
        back=page.locator('[data-return-stop]')
        assert urlsplit(back.get_attribute('href')).fragment=='stop-cell'
        back.click()
        expect(course.canvas).to_be_visible()
        resumed=course.canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')
        assert resumed==before,(before,resumed)
        page.evaluate(CLOCK);course.canvas.focus()
        stop('reading return','cell')
        course.to('x',6.2);stop('back across sill','gallery')
        course.to('z',2.08);stop('down gallery steps','m9-court')
        course.to('x',2.1);stop('west gate','path')
        course.to('x',0);stop('rejoined main axis','path')
        return {'lang':lang,'trail':trail,'closedBayContacts':course.log,'note':notePath.path+'?'+notePath.query,
                'beforeReading':before,'afterReading':resumed,'images':images}
    finally:page.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    dest=p.parse_args().directory;dest.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps({'item':'EARTH-24.04','environment':'local directory, Chromium SwiftShader, keyboard',
                    'visits':[exercise(browser,origin,lang,dest) for lang in ['en','zh']]},ensure_ascii=False,indent=2))
                browser.close()
        finally:server.terminate()
