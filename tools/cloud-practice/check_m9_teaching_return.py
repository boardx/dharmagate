"""Follow the signed south entrance route to the teaching dais and back to the M9 map point."""
import json
import os
import re
import math
import time
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from check_walk_motion import ROOT


class TeachingJourney:
    def __init__(self, context, origin, touch, lang):
        self.touch=touch
        self.page=context.new_page()
        self.session=context.new_cdp_session(self.page) if touch else None
        self.page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-28')
        self.activate(self.page.locator('#DG-28 [data-site-primary]'))
        self.activate(self.page.locator('[data-teaching-route]'))
        self.activate(self.page.locator('#campus-start'))
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.locator('#campus-quality').select_option('low')

    def pose(self):
        return self.canvas.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.yaw]')

    def to(self,axis,target):
        i=0 if axis=='x' else 1
        pose=self.pose()
        sign=1 if target>pose[i] else -1
        key=(('d' if sign>0 else 'a') if i==0 else ('s' if sign>0 else 'w'))
        if self.touch:
            pad=self.page.locator('#touch-walk')
            pad.scroll_into_view_if_needed()
            rect=pad.bounding_box()
            pt={'id':1,'x':rect['x']+rect['width']/2,'y':rect['y']+rect['height']/2}
            dx,dz=(sign,0) if i==0 else (0,sign)
            yaw=pose[2]
            self.session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pt]})
            self.session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[
                {**pt,'x':pt['x']+32*(dx*math.cos(yaw)+dz*math.sin(yaw)),
                 'y':pt['y']+32*(-dx*math.sin(yaw)+dz*math.cos(yaw))}]})
        else:
            self.canvas.focus()
            self.page.keyboard.down(key)
        try:
            until=time.monotonic()+35
            while sign*(float(self.canvas.get_attribute('data-'+axis))-target)<0:
                if time.monotonic()>until:raise AssertionError((axis,target,self.pose()))
                self.page.wait_for_timeout(25)
        finally:
            if self.touch:self.session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            else:self.page.keyboard.up(key)
        self.page.wait_for_timeout(250)

    def activate(self, control):
        if self.touch:
            control.tap()
        else:
            control.focus()
            control.press('Enter')


def check(context, origin, touch, lang):
    course = TeachingJourney(context, origin, touch, lang)
    page = course.page
    start = course.pose()[:2]
    assert start[1] == 12
    for axis, value in [('z', 6.9), ('z', 2.08), ('x', 6.2), ('x', 8.82), ('z',2.38)]:
        course.to(axis, value)
    expect(course.canvas).to_have_attribute('data-stop','m9-court')
    pose = course.pose()[:2]
    assert math.hypot(pose[0]-9.08,pose[1]-3.5)<1.65,pose
    card = page.locator('#m9-teaching-evidence')
    course.activate(card.locator('summary'))
    expect(card).to_have_attribute('open','')
    print(lang,'at teaching seat',pose,flush=True)
    course.activate(card.locator('[data-teaching-reading]'))
    page.wait_for_url('**/route-notes?*')
    assert parse_qs(urlsplit(page.url).query)['stop'] == ['2']
    text = page.locator('section[aria-labelledby="route-observation"]').inner_text()
    assert 'M9' in text and ('讲席' in text or 'teaching' in text.lower())
    course.activate(page.locator('[data-return-stop]'))
    expect(course.canvas).to_be_focused()
    assert course.pose()[:2] == pose
    course.to('x', 8.25)
    resumed = course.pose()[:2]
    assert resumed != pose
    if card.get_attribute('open') is None:
        course.activate(card.locator('summary'))
    course.activate(card.locator('[data-bird-back="M9"]'))
    expect(page.locator('#bird-point-M9')).to_be_focused()
    assert urlsplit(page.url).fragment=='bird-point-M9'
    # A fresh entry with its real geometry request refused, before 3D could mount.
    fail = context.new_page()
    terrain_requests=[]
    def ground_failure(route):
        terrain_requests.append(route.request.url)
        route.abort('failed')
    fail.route('**/DG-28/campus/terrain.js*', ground_failure)
    fail.goto(origin+'/monastery/earth/sites/DG-28/campus?lang='+lang)
    course.activate(fail.locator('[data-teaching-route]'))
    recovery=fail.locator('[data-resource="walk-geometry"]')
    expect(recovery.locator('button')).to_be_enabled(timeout=20000)
    link=recovery.locator('a')
    expect(link).to_have_attribute('href',re.compile('.*stop=2.*'))
    context.set_offline(True)
    course.activate(link)
    expect(fail.locator('#stop-m9-court')).to_be_focused()
    assert urlsplit(fail.url).fragment=='stop-m9-court'
    context.set_offline(False)
    course.activate(link)
    fail.wait_for_url('**/route-notes?*')
    assert terrain_requests and parse_qs(urlsplit(fail.url).query)['stop']==['2']
    assert 'M9' in fail.locator('#route-observation').inner_text()
    weak_path=fail.url.split('/monastery')[1]
    # Retry from the same destination while the geometry script is cached as failed.
    fail.go_back()
    fail.unroute('**/DG-28/campus/terrain.js*',ground_failure)
    recovery=fail.locator('[data-resource="walk-geometry"]')
    retry=recovery.locator('button')
    if not fail.locator('#campus-start').is_visible():
        course.activate(retry)
    expect(fail.locator('#campus-start')).to_be_visible(timeout=20000)
    return {'readingHeading':text.splitlines()[0],'input':'touch emulation' if touch else 'desktop keyboard','language':lang,'southEntrance':start,'atTeachingDais':pose,
            'continued':resumed,'mapPoint':'bird-point-M9','weakNetworkInline':'stop-m9-court','failedResource':urlsplit(terrain_requests[0]).path,
            'weakNetworkText':weak_path}


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                reports=[]
                for touch,lang in [(False,'en'),(True,'zh')]:
                    ctx=browser.new_context(viewport={'width':390 if touch else 980,'height':844},has_touch=touch,is_mobile=touch,reduced_motion='reduce')
                    try:reports.append(check(ctx,origin,touch,lang))
                    finally:ctx.close()
                browser.close()
                Path(sys.argv[1]).write_text(json.dumps(reports,indent=2,ensure_ascii=False)+'\n')
        finally:server.terminate()
