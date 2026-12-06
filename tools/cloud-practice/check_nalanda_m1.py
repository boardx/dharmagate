"""Visit M1 from the campus register, walk its west entrance and gallery, and return."""
import argparse
from base64 import b64decode
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_nalanda_four_destinations import CampusJourney
from check_walk_motion import CLOCK, ROOT, frames


class MonasteryJourney(CampusJourney):
    def __init__(self,context,origin,lang,touch,building,via=None):
        self.page=context.new_page()
        self.touch=touch
        self.page.goto(origin+'/monastery/earth?q=DG-28&region=asia&lang='+lang)
        self.activate(self.page.locator('#DG-28 [data-site-primary]'))
        self.activate(self.page.locator('#bird-point-'+building))
        self.activate(self.page.locator('[data-'+building.lower()+'-walk]'))
        if via: self.activate(self.page.locator(via))
        self.activate(self.page.locator('#campus-start'))
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.locator('#campus-quality').select_option('low')
        self.canvas.focus()
        self.page.wait_for_timeout(200)
        self.page.evaluate(CLOCK,'fixedInput')
        self.session=context.new_cdp_session(self.page)

    def return_to_record(self,building):
        link=self.page.locator('[data-'+building.lower()+'-return]')
        if self.touch:
            point=link.evaluate("""element=>{
                element.scrollIntoView({block:'center',behavior:'instant'});
                const box=element.getBoundingClientRect();
                return [box.x+box.width/2,box.y+box.height/2];
            }""")
            self.page.touchscreen.tap(*point)
        else:
            link.focus()
            self.page.keyboard.press('Enter')
        self.page.wait_for_url('**/campus?**#nalanda-building-'+building,wait_until='commit',timeout=90000)
        expect(self.page.locator('#nalanda-building-'+building+' h4')).to_be_visible(timeout=90000)


def exercise(browser,origin,output,touch):
    lang='zh' if touch else 'en'
    context=browser.new_context(viewport={'width':390 if touch else 1280,'height':800},has_touch=touch,is_mobile=touch)
    context.add_init_script('window.nativeRaf=requestAnimationFrame.bind(window);window.nativeCancel=cancelAnimationFrame.bind(window)')
    try:
        walk=MonasteryJourney(context,origin,lang,touch,'M1')
        trail=[]
        for label,axis,target,stop in [
            ('exterior','z',8.5,'approach'),('clear gate','z',4.16,'west-gallery'),('open court','z',0,'court'),
            ('align with north cell','z',-1,'court'),('north gallery','x',-4.9,'north-gallery'),
            ('in doorway','x',-5.90,'path'),('inside north cell','x',-7.1,'north-cell'),
            ('return through doorway','x',-5.90,'path'),('back under gallery','x',-4.9,'north-gallery'),
            ('back in open court','x',0,'court'),('west gallery','z',3.25,'west-gallery'),('along west gallery','x',3.3,'west-gallery'),
            ('return to centre','x',0,'west-gallery'),('leave through same gate','z',8.45,'approach')]:
            walk.to(axis,target)
            expect(walk.canvas).to_have_attribute('data-stop',stop)
            space={'approach':'open','court':'open','north-gallery':'gallery','west-gallery':'gallery',
                   'north-cell':'cell','path':'threshold'}[stop]
            expect(walk.canvas).to_have_attribute('data-space',space)
            trail.append({'leg':label,'stop':stop,'pose':walk.pose(),'space':space,
                          'status':walk.page.locator('#campus-shelter').inner_text()})
            if label in ('inside north cell','along west gallery'):
                urls=[walk.page.locator(selector).get_attribute('href') for selector in
                      ['#route-text-link','#visit-note','[data-walk-text-mode]']]
                assert all('note='+stop in u and '/route-notes' not in u for u in urls),urls
                static=context.browser.new_page(java_script_enabled=False)
                static.goto(walk.page.locator('#visit-note').evaluate('a=>a.href'))
                expect(static.locator('#observation-title h2')).to_contain_text('M1')
                assert static.locator('[data-return-stop]').get_attribute('href').endswith('#stop-'+stop)
                static.close()
                walk.page.bring_to_front()
            if label in ['exterior','along west gallery','north gallery','inside north cell']:
                clip=walk.canvas.evaluate('c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}')
                picture=walk.session.send('Page.captureScreenshot',{'format':'png','clip':clip})
                (output/(lang+'-'+label.replace(' ','-')+'.png')).write_bytes(b64decode(picture['data']))
        walk.to('x',2.8)
        walk.press('w');frames(walk.page,1,0);frames(walk.page,145,1000/60)
        assert 5.33<walk.pose()[1]<5.44 and walk.pose()[3]=='wall',walk.pose()
        trail.append({'leg':'door flank blocked','pose':walk.pose()})
        walk.release('w');frames(walk.page,12,1000/60)
        walk.page.evaluate('()=>{delete performance.now;window.requestAnimationFrame=nativeRaf;window.cancelAnimationFrame=nativeCancel}')
        walk.return_to_record('M1')
        assert urlsplit(walk.page.url).fragment=='nalanda-building-M1' and 'region=asia' in walk.page.url
        return {'lang':lang,'input':'emulated touch' if touch else 'keyboard','trail':trail,'returned':walk.page.url.split('/monastery/earth',1)[1]}
    finally:context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    output=parser.parse_args().output
    output.mkdir(parents=True,exist_ok=True)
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
