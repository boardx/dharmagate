"""Walk both M9 sample rooms through their distinct doors from the public campus entrance."""
import argparse
import base64
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_nalanda_four_destinations import CampusJourney
from check_walk_motion import ROOT

def walk(browser, origin, out, touch):
    lang='zh' if touch else 'en'
    context=browser.new_context(viewport={'width':390 if touch else 1280,'height':844},
                                has_touch=touch,is_mobile=touch,reduced_motion='reduce')
    try:
        course=CampusJourney(context,origin,touch,lang,'[data-teaching-route]')
        c=course.canvas
        cdp=context.new_cdp_session(course.page)
        trail=[]
        for axis,target,stop,space in [
            ('z',2.08,None,'open'),('x',3.95,'m9-court','open'),('z',-1,'gallery','gallery'),
            ('z',-3.15,None,'threshold'),('z',-4.55,'m9-north-cell','cell'),
            ('z',-3.15,None,'threshold'),('z',-1,'gallery','gallery'),
            ('x',10,None,'threshold'),('x',11.6,'cell','cell'),('x',3.95,'gallery','gallery'),
            ('z',2.08,'m9-court','open'),('x',0,None,'open')]:
            course.to(axis,target)
            if stop:expect(c).to_have_attribute('data-stop',stop)
            expect(c).to_have_attribute('data-space',space)
            pose=c.evaluate("""c=>{const gl=c.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);
                return [...gl.getUniform(p,gl.getUniformLocation(p,'camera')),gl.getUniform(p,gl.getUniformLocation(p,'eye'))]}""")
            trail.append({'stop':c.get_attribute('data-stop'),'space':space,'pose':pose})
            if stop in ('cell','m9-north-cell'):
                url=course.page.locator('#route-text-link').evaluate('a=>a.href')
                static=browser.new_page(java_script_enabled=False)
                try:
                    static.goto(url)
                    expect(static.locator('#route-observation')).to_contain_text('M9' if stop=='m9-north-cell' else ('僧房' if touch else 'cell'))
                    assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-'+stop)
                    if stop=='m9-north-cell':
                        expect(static.locator('a[href$="/21777.pdf"]')).to_have_count(1)
                finally:static.close();course.page.bring_to_front()
                trail[-1]['notes']=urlsplit(url).path+'?'+urlsplit(url).query
                clip=c.evaluate('c=>{c.scrollIntoView({block:"center"});const r=c.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}}')
                shot=cdp.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (out/(lang+'-'+stop+'.png')).write_bytes(base64.b64decode(shot['data']))
        (out/(lang+'.json')).write_text(json.dumps({'lang':lang,'width':390 if touch else 1280,
            'input':'emulated touch' if touch else 'keyboard','stops':trail},ensure_ascii=False,indent=2))
    finally:context.close()

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('output',type=Path)
    out=p.parse_args().output;out.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
            env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    for touch in (False,True):walk(browser,origin,out,touch)
                finally:browser.close()
        finally:server.terminate()
