"""Follow the continuous campus route with keyboard or touch, and read the corresponding register records."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import DT
from check_walk_motion import CLOCK, ROOT, frames


class CampusJourney:
    def __init__(self,context,origin,touch,lang,route=None):
        self.page=context.new_page()
        self.touch=touch
        self.page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-28')
        self.activate(self.page.locator('#DG-28 [data-site-primary]'))
        if route:self.activate(self.page.locator(route))
        self.activate(self.page.locator('#campus-start'))
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.wait_for_timeout(120)
        quality=self.page.locator('#campus-quality')
        if not quality.is_visible():self.activate(self.page.locator('#campus-options-toggle'))
        quality.select_option('low')
        self.canvas.focus()
        self.page.evaluate(CLOCK,'fixedInput' if route else False)
        self.session=context.new_cdp_session(self.page) if touch else None
        yaw=float(self.canvas.get_attribute('data-yaw'))
        key='q' if yaw>0 else 'e'
        self.press(key)
        frames(self.page,1,0)
        frames(self.page,1,abs(yaw)/1.6*1000)
        self.release(key)
        frames(self.page,2,DT)

    def activate(self,el):
        el.tap() if self.touch else el.click()

    def press(self,key):
        if self.touch:
            action={'w':'forward','a':'left','s':'back','d':'right','e':'turn-right','q':'turn-left'}[key]
            button=self.page.locator('[data-action='+action+']')
            button.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
            r=button.bounding_box()
            self.session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[
                {'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}]})
        else:
            self.page.keyboard.down(key)

    def release(self,key):
        if self.touch:self.session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else:self.page.keyboard.up(key)

    def pose(self):
        return self.canvas.evaluate("c=>[+c.dataset.x,+c.dataset.z,+c.dataset.ground,c.dataset.obstruction]")

    def to(self,axis,target):
        coordinate=0 if axis=='x' else 1
        for attempt in range(5):
            remaining=target-self.pose()[coordinate]
            if abs(remaining)<.08:return
            key=('d' if remaining>0 else 'a') if axis=='x' else ('s' if remaining>0 else 'w')
            self.drive(key,max(2,round((abs(remaining)+.06)*60/2.34)))
        assert abs(target-self.pose()[coordinate])<.08,(axis,target,self.pose())

    def drive(self,key,count):
        self.press(key)
        frames(self.page,1,0)
        frames(self.page,count,DT)
        self.release(key)
        frames(self.page,12,DT)


def journey(context,origin,touch,lang):
    course=CampusJourney(context,origin,touch,lang)
    page=course.page
    buildings=page.locator('[data-building-record]').evaluate_all("""rows=>rows.map(row=>({
      id:row.dataset.buildingRecord, upper:row.querySelector('dd').textContent,
      access:row.querySelector('[data-access-state]').dataset.accessState,
      links:[...row.querySelectorAll('a[href^="https://"]')].map(a=>a.href)}))""")
    assert len({r['id'] for r in buildings})==17 and all(r['links'] and r['upper'] for r in buildings)
    visited=[]
    def visit(stop,building):
        expect(course.canvas).to_have_attribute('data-stop',stop)
        active=page.locator('#campus-current-building')
        expect(active).to_have_attribute('href','#nalanda-building-'+building)
        pose=course.pose()
        target=page.locator('#route-text-link').evaluate('a=>a.href')
        # Exercise the text-only journey independently of the active 3D document.
        notes=context.browser.new_page(java_script_enabled=False)
        notes.goto(target)
        title=notes.locator('#route-observation').inner_text()
        register=notes.locator('[data-stop-building-record]')
        register_href=register.get_attribute('href',timeout=5000)
        assert register_href.endswith('#nalanda-building-'+building),(target,register_href)
        notes.goto(notes.locator('[data-stop-building-record]').evaluate('a=>a.href'))
        expect(notes.locator('#nalanda-building-'+building)).to_be_in_viewport()
        assert urlsplit(notes.url).fragment=='nalanda-building-'+building
        row=notes.locator('#nalanda-building-'+building)
        expect(row.locator('h4')).to_be_in_viewport()
        assert row.locator('dd').count()==2
        bounds=row.locator('dd').first.inner_text()
        assert bounds and row.locator('a[href^="https://"]').count()>=2
        visited.append({'stop':stop,'building':building,'pose':pose,'textTitle':title,'scope':bounds})
        notes.close()
        page.bring_to_front()
    page.bring_to_front()
    for axis,value,stop,building in [
        ('z',6.9,'temple-3','T3'),('z',2.08,None,None),('x',2.1,None,None),
        ('x',6.2,'m9-court','M9'),('z',-.95,'gallery','M9'),('x',11.6,'cell','M9'),
        ('x',6.2,None,None),('z',2.08,None,None),('x',2.1,None,None),('x',0,None,None),('z',-8.25,'temple-14','T14')]:
        course.to(axis,value)
        if stop:
            visit(stop,building)
            print(lang,stop,course.pose(),flush=True)
    return {'lang':lang,'input':'touch emulation' if touch else 'keyboard','buildings':buildings,'visited':visited}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--device',choices=['desktop','touch','both'],default='both')
    args=parser.parse_args()
    output=args.output
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                reports=[]
                try:
                    for touch,lang in [(False,'en'),(True,'zh')]:
                        if args.device!='both' and touch!=(args.device=='touch'):continue
                        ctx=browser.new_context(viewport={'width':390 if touch else 980,'height':844},
                                                has_touch=touch,is_mobile=touch,reduced_motion='reduce')
                        try:reports.append(journey(ctx,origin,touch,lang))
                        finally:ctx.close()
                finally:browser.close()
        finally:server.terminate()
    output.write_text(json.dumps({'scope':'loopback Chromium with controlled 60 Hz scene scheduler','runs':reports},
                                 ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':main()
