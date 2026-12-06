"""Cross and brush the three physically scaled model doorways through ordinary controls."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from check_nalanda_m1 import MonasteryJourney
from check_walk_motion import ROOT,frames


def exercise(browser,origin,site,touch):
    gate,half,metres={'M1B':(26/6+1.8,1,.9144),'M10':(209.75/24,1.3,3.6576),
                      'M11':(212/24,1.4,3.6576)}[site]
    ctx=browser.new_context(viewport={'width':390 if touch else 1100,'height':844},has_touch=touch)
    ctx.add_init_script('window.nativeRaf=requestAnimationFrame.bind(window);window.nativeCancel=cancelAnimationFrame.bind(window)')
    try:
        walk=MonasteryJourney(ctx,origin,'zh' if touch else 'en',touch,site)
        record=[]
        for side in [-1,1]:
            for direction in [-1,1]:
                # Approach from the exterior first, then the interior.
                start=gate-direction
                target=gate+direction
                walk.to('z',start)
                walk.to('x',side*(half+.06))
                key='w' if direction==-1 else 's'
                walk.press(key)
                frames(walk.page,1,0)
                frames(walk.page,85,1000/60)
                contact=walk.pose()
                assert contact[3]=='wall' and (contact[1]-gate)*direction<.55,contact
                walk.release(key)
                frames(walk.page,12,1000/60)
                walk.to('z',start)
                walk.to('x',side*(half-.28/metres-.09))
                x=walk.pose()[0]
                clearance=(half-abs(x))*metres
                assert clearance>.28,(site,x,clearance)
                walk.to('z',target)
                record.append(dict(side=side,direction='in' if direction==-1 else 'out',
                                   contact=contact,passAtMetres=clearance,arrived=walk.pose()))
        return dict(site=site,input='emulated touch' if touch else 'keyboard',tests=record)
    finally:
        ctx.close()


if __name__=='__main__':
    site,output=sys.argv[1:]
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                            env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            result=exercise(browser,origin,site,site!='M10')
            Path(output).write_text(json.dumps(result,indent=2)+'\n')
            browser.close()
    finally:
        server.terminate()
        server.wait()
