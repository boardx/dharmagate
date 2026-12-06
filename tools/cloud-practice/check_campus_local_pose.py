"""Walk away from the campus entrance and verify a local-model round trip."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT
from check_nalanda_threshold_camera import GPU_TAP

def pose(page):
    return page.evaluate('()=>({camera:sceneUniforms.camera,eye:sceneUniforms.eye,pitch:sceneUniforms.pitch,stop:document.querySelector("#campus-canvas").dataset.stop})')

def journey(browser,origin,room,touch):
    width=390 if touch else 1280
    ctx=browser.new_context(viewport={'width':width,'height':800},has_touch=touch,is_mobile=touch,reduced_motion='reduce')
    ctx.add_init_script(GPU_TAP)
    try:
        p=ctx.new_page()
        activate=lambda loc:loc.tap() if touch else loc.click()
        p.goto(origin+'/monastery/earth?q=DG-28&region=asia&lang=en')
        activate(p.locator('#DG-28 [data-site-primary]'))
        activate(p.locator('#campus-start'))
        activate(p.locator('[data-building-entry=M9]'))
        c=p.locator('#campus-canvas')
        c.focus()
        # Move and turn with the actual control present at this width.
        for key,action in [('w','forward'),('e','turn-right')]:
            if touch:
                control=p.locator('[data-action='+action+']')
                control.scroll_into_view_if_needed()
                bounds=control.bounding_box();cdp=ctx.new_cdp_session(p)
                cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':bounds['x']+bounds['width']/2,'y':bounds['y']+bounds['height']/2}]})
                p.wait_for_timeout(280);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
            else:
                p.keyboard.down(key);p.wait_for_timeout(280);p.keyboard.up(key)
        if not touch:
            c.scroll_into_view_if_needed()
            bounds=c.bounding_box()
            px,py=bounds['x']+bounds['width']/2,bounds['y']+bounds['height']/2
            p.mouse.move(px,py);p.mouse.down();p.mouse.move(px+18,py-45,steps=4);p.mouse.up()
        p.wait_for_timeout(400)
        activate(p.locator('#bird-point-'+room))
        before=pose(p)
        if not touch:assert abs(before['pitch'][0])>.05
        activate(p.locator('[data-'+room.lower()+'-walk]'))
        activate(p.locator('#campus-start'))
        local=pose(p)
        assert before['camera']!=local['camera']
        if room=='M10':
            activate(p.locator('#visit-note'))
            expect(p.locator('[data-return-stop]')).to_be_visible()
        activate(p.locator('[data-campus-record-return]'))
        expect(p.locator('#nalanda-building-'+room+' h4')).to_be_visible()
        assert urlsplit(p.url).fragment=='nalanda-building-'+room and 'region=asia' in p.url
        if p.locator('#campus-start').is_visible():activate(p.locator('#campus-start'))
        after=pose(p)
        assert before==after,(room,before,local,after)
        fresh=ctx.new_page();fresh.goto(p.url);activate(fresh.locator('#campus-start'))
        direct=pose(fresh)
        assert direct['camera']!=before['camera']
        return {'room':room,'width':width,'parentBefore':before,'localEntry':local,'parentAfter':after,'freshDirectVisit':direct}
    finally:ctx.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('output',type=Path)
    output=parser.parse_args().output;output.mkdir(parents=True,exist_ok=True)
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for r,t in [('M1',False),('M10',True),('M5',False)]:
                result=journey(b,origin,r,t)
                (output/(r+'.json')).write_text(json.dumps(result,indent=2)+'\n')
            b.close()
    finally:server.terminate();server.wait()
if __name__=='__main__':
    main()
