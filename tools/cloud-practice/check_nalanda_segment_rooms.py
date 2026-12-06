"""Trace four current campus branches with their enlarged models kept in distinct frames."""
import argparse
import gzip
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_nalanda_four_destinations import CampusJourney
from check_nalanda_threshold_camera import GPU_TAP, SAMPLE, RecordedWalk
from compare_nalanda_room_thresholds import ROUTES
from check_walk_motion import CLOCK, ROOT

APPROACH = {
    'south':[('temple-3','z',6.9)],
    'middle':[('temple-3','z',6.9),('junction','z',2.08),('west gate','x',2.2),
              ('m9-court','x',3.95),('gallery','z',-1),('north sill','z',-3.15),
              ('m9-north-cell','z',-4.55),('north sill outward','z',-3.15),('gallery','z',-1),
              ('east sill','x',10),('cell','x',11.6),('east sill outward','x',10),
              ('gallery','x',3.95),('m9-court','z',2.08),('west gate outward','x',2.2),('open axis','x',0)],
    'north':[('temple-3','z',6.9),('main junction','z',2.05),('temple-14','z',-8.25)],
    'east':[('south turn','z',10.65),('east branch','x',17.78),('m5-east','z',7.42)]
}
EAST_ROOM=[
    ('M4 side','z',8.1,'open'),('M4 doorway','z',5.1,'gateway'),('south gallery','z',2.3,'gallery'),
    ('gallery axis','z',.35,'gallery'),('court','x',-4.8,'open'),('north gallery','x',-7.45,'gallery'),
    ('M5 cell','x',-10.1,'cell'),('north gallery return','x',-7.45,'gallery'),
    ('court return','x',-4.8,'open'),('south gallery return','x',0,'gallery'),
    ('M4 doorway return','z',5.1,'gateway'),('outside','z',8.1,'open')]
ROOMS={'south':('M1',ROUTES['M1']),'north':('M10',ROUTES['M10']),'east':('M5',EAST_ROOM)}
COLUMNS=['camera.x','camera.z','camera.yaw','eye','pitch','ground','stop','space']


class SegmentWalk(CampusJourney):
    def __init__(self,ctx,origin,touch):
        self.page=ctx.new_page()
        self.touch=touch
        self.session=ctx.new_cdp_session(self.page) if touch else None
        self.page.goto(origin+'/monastery/earth?lang='+('zh' if touch else 'en')+'&q=DG-28')
        self.follow(self.page.locator('#DG-28 [data-site-primary]'))

    def follow(self,element):
        if self.touch:
            point=element.evaluate("""a=>{a.scrollIntoView({block:'center',behavior:'instant'});let b=a.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}""")
            self.page.touchscreen.tap(*point)
        else:
            element.focus()
            self.page.keyboard.press('Enter')

    def start(self):
        self.follow(self.page.locator('#campus-start'))
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.locator('#campus-quality').select_option('low')
        self.canvas.focus()
        self.page.wait_for_function('window.sceneUniforms.pitch')
        self.page.wait_for_timeout(150)
        self.page.evaluate(CLOCK,'fixedInput')
        take=lambda count,dt:self.page.evaluate(SAMPLE,[count,dt])
        frames=take(1,0)
        yaw=frames[-1][2]
        if abs(yaw)>.001:
            key='q' if yaw>0 else 'e'
            self.press(key)
            frames+=take(1,0)+take(1,abs(yaw)/1.6*1000)
            self.release(key)
            frames+=take(2,1000/60)
        return {'path':urlsplit(self.page.url).path,'frames':frames,'legs':[]}


def travel(walk,scene,route):
    for title,axis,target,*expected in route:
        frames=RecordedWalk.travel(walk,axis,target)
        if expected: assert frames[-1][-1]==expected[0],(title,frames[-1])
        scene['legs'].append({'name':title,'start':len(scene['frames']),'end':len(scene['frames'])+len(frames)-1})
        scene['frames'].extend(frames)


def measure(browser,origin,part,width,out):
    touch=width==390
    ctx=browser.new_context(viewport={'width':width,'height':844 if touch else 800},has_touch=touch,is_mobile=touch,reduced_motion='reduce')
    ctx.add_init_script(GPU_TAP)
    try:
        walk=SegmentWalk(ctx,origin,touch)
        if part=='east': walk.follow(walk.page.locator('[data-east-walk]'))
        campus=walk.start()
        scenes=[campus]
        travel(walk,campus,APPROACH[part])
        if part=='middle':
            assert campus['frames'][-1][-1]=='open'
            assert {'m9-court','gallery','m9-north-cell','cell'}<={f[-2] for f in campus['frames']}
        else:
            stop=APPROACH[part][-1][0]
            assert campus['frames'][-1][-2]==stop
            link=walk.page.locator('#campus-current-room')
            expect(link).to_be_visible()
            target=link.evaluate('a=>a.href')
            walk.follow(link)
            walk.page.wait_for_url(target,wait_until='domcontentloaded',timeout=45000)
            expect(walk.page.locator('[data-segment-return]')).to_be_visible()
            room=walk.start()
            scenes.append(room)
            travel(walk,room,ROOMS[part][1])
            assert room['frames'][-1][-1]=='open' and any(f[-1]=='cell' for f in room['frames'])
            walk.follow(walk.page.locator('[data-segment-return]'))
            walk.page.wait_for_url('**#stop-'+stop)
            resumed=walk.start()
            scenes.append(resumed)
            assert resumed['frames'][-1][-2]==stop
            if part=='east':
                travel(walk,resumed,[('east spine','x',17.78),('cross road','z',.35),('east-t2','x',14.57),('east-sarai','x',18.55)])
                assert {'east-sarai','east-t2'}<={f[-2] for f in resumed['frames']}
        for scene in scenes:
            frames=scene['frames']
            pairs=list(zip(frames,frames[1:]))
            scene['maxHorizontalStep']=max((math.dist(a[:2],b[:2]) for a,b in pairs),default=0)
            scene['maxCameraStep3D']=max((math.dist((a[0],a[1],a[3]),(b[0],b[1],b[3])) for a,b in pairs),default=0)
            scene['spaceTransitions']=[{'frame':i,'previous':a[-1],'next':b[-1]} for i,(a,b) in enumerate(pairs,1) if a[-1]!=b[-1]]
            assert scene['maxHorizontalStep']<.05
        target={'part':part,'width':width,'input':'CDP emulated touch' if touch else 'keyboard','columns':COLUMNS,'scenes':scenes}
        with gzip.open(out/f'{part}-{width}.json.gz','wt') as fp:json.dump(target,fp,separators=(',',':'))
        print(part,width,[len(s['frames']) for s in scenes],flush=True)
    finally:ctx.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--part',choices=APPROACH)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for part in [args.part] if args.part else APPROACH:
                for width in [1280,390]:measure(browser,origin,part,width,args.output)
            browser.close()
    finally:server.terminate();server.wait()
