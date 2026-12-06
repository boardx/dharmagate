"""Photograph the original teaching arrangement from two points reached on foot, using the local campus entry."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import Course, DT
from check_walk_motion import frames, ROOT


def face(course, target):
    yaw=float(course.canvas.get_attribute('data-yaw'))
    delta=math.remainder(target-yaw,2*math.pi)
    key='e' if delta>0 else 'q'
    count=max(1,math.ceil(abs(delta)/.06))
    course.page.keyboard.down(key)
    frames(course.page,1,0)
    frames(course.page,count,abs(delta)/1.6/count*1000)
    course.page.keyboard.up(key)
    frames(course.page,3,DT)
    actual=float(course.canvas.get_attribute('data-yaw'))
    assert abs(math.remainder(actual-target,2*math.pi))<.015,(actual,target)
    return actual


def photograph(course,name,dest):
    page=course.page
    x,z = course.pose()[:2]
    # The seat centre in the actual model, in walk units.
    target=math.atan2(9.08-x,z-3.50)
    yaw=face(course,target)
    path=dest/(name+'.png')
    course.canvas.screenshot(path=path)
    panel=page.locator('#m9-teaching-evidence')
    expect(panel).to_be_visible()
    before=course.canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')
    panel.locator('summary').click()
    expect(panel).to_have_attribute('open','')
    for a in panel.locator('a').all():expect(a).to_be_visible()
    record={'view':name,'position':before,'yawRadians':yaw,'interpretation':panel.inner_text(),
            'sources':panel.locator('a').evaluate_all('as=>as.map(a=>a.href)'),
            'image':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    panel.locator('summary').click()
    assert course.canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')==before
    course.canvas.focus()
    return record


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('directory',type=Path)
    dest=ap.parse_args().directory
    dest.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                reports=[]
                for lang in ['zh','en']:
                    course=Course(browser,origin+'/monastery/earth?lang='+lang+'&q=DG-28','#DG-28 [data-site-primary]')
                    expect(course.page.locator('#m9-teaching-evidence')).to_be_hidden()
                    course.to('z',2.08);course.to('x',2.3)
                    gate=photograph(course,lang+'-west-gate',dest)
                    face(course,0);course.to('x',6.2);course.to('z',-.95)
                    gallery=photograph(course,lang+'-north-gallery',dest)
                    assert abs(gate['yawRadians']-gallery['yawRadians'])>math.radians(40)
                    face(course,0);course.to('x',11.6)
                    expect(course.page.locator('#m9-teaching-evidence')).to_be_hidden()
                    reports.append({'lang':lang,'gate':gate,'gallery':gallery})
                    course.page.close()
                browser.close()
                print(json.dumps({'item':'EARTH-24.03','scope':'local public directory, Chromium SwiftShader, keyboard walk and turns','views':reports},ensure_ascii=False,indent=2))
        finally:server.terminate()
