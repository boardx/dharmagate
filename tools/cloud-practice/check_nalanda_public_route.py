"""Walk the main axis and M9 branch continuously from the directory, then reopen the earlier named links."""
import argparse
import hashlib
import json
import math
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import parse_qs,urlsplit

from playwright.sync_api import expect,sync_playwright
from check_walk_collisions import Course
from check_walk_motion import ROOT

PATH='/monastery/earth/sites/DG-28/campus'
OLD_IDS=['temple-3','m9-court','gallery','temple-14']
TRACE=Path(__file__).with_name('walk_trace_probe.js').read_text()


def follow(browser,origin,lang,branch,images):
    class Traced:
        def new_page(self,**options):
            page=browser.new_page(**options)
            page.add_init_script(script=TRACE)
            return page
    course=Course(Traced(),origin+'/monastery/earth?lang='+lang+'&q=DG-28','#DG-28 [data-site-primary]')
    page=course.page
    landmarks=[]
    def record(leg,station):
        expect(course.canvas).to_have_attribute('data-stop',station)
        hint=page.locator('#campus-landmark-cue').inner_text()
        assert hint
        landmarks.append({'leg':leg,'station':station,'pose':course.pose(),'landmarkCue':hint,'compass':page.locator('#campus-compass').inner_text()})
        if images and ((not branch and leg=='western tower') or (branch and leg=='open court')):
            dest=images/('axis-ahead.png' if not branch else 'branch-gallery-ahead.png')
            course.canvas.screenshot(path=dest)
            landmarks[-1]['screenshot']={'file':dest.name,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
    try:
        page.evaluate('walkTrace.attachClock()')
        record('southern entrance','path')
        course.to('z',6.9);record('western tower','temple-3')
        course.to('z',2.08);record('junction on the main axis','path')
        if branch:
            course.to('x',2.1);record('in M9 west gateway','path')
            course.to('x',6.2);record('open court','m9-court')
            course.to('z',-.95);record('north gallery','gallery')
            course.to('x',11.6);record('past the sill','cell')
            course.to('x',6.2);record('back across the sill','gallery')
            course.to('z',2.08);record('down the two steps','m9-court')
            course.to('x',2.1);record('leaving through west gateway','path')
            course.to('x',0);record('rejoined same junction','path')
        course.to('z',-8.25);record('north end of axis','temple-14')
        trace=page.evaluate('walkTrace.snapshot()')
        coordinates=[(f['pose']['x'],f['pose']['z']) for f in trace['frames']]
        deltas=[math.dist(a,b) for a,b in zip(coordinates,coordinates[1:])]
        assert max(deltas)<.12 and all(f['contact']=='' for f in trace['frames']),max(deltas)
        assert not any(i['type']=='click' and i['target'] in ['visit-next','visit-prev','visit-return','walk-guide'] for i in trace['inputs'])
        keys=sorted({i['code'] for i in trace['inputs'] if i['type']=='keydown' and i['trusted']})
        assert 'KeyW' in keys and (not branch or {'KeyA','KeyD','KeyS'}.issubset(keys))
        return {'entry':'/monastery/earth?lang='+lang+'&q=DG-28 → site primary action → walk start',
            'language':lang,'branch':branch,'landmarks':landmarks,'actualDrawnPoses':len(coordinates),
            'largestFrameDisplacement':max(deltas),'distanceSceneUnits':sum(deltas),'trustedMovementKeys':keys,
            'visited':page.locator('#campus-stops [data-visited=true]').evaluate_all('els=>els.map(e=>e.id)')}
    finally:page.close()


def earlier_links(browser,origin):
    cases=[]
    for id_ in [*OLD_IDS,'cell']:
        page=browser.new_page()
        path=PATH+'?lang=en#stop-'+id_
        page.goto(origin+path)
        expect(page.locator('#stop-'+id_)).to_be_in_viewport()
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_have_attribute('data-stop',id_)
        pose=canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')
        page.locator('#route-text-link').click()
        note=urlsplit(page.url)
        assert parse_qs(note.query)['area']==['campus']
        back=page.locator('[data-return-stop]');assert urlsplit(back.get_attribute('href')).fragment=='stop-'+id_
        back.click()
        expect(canvas).to_have_attribute('data-stop',id_)
        assert canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')==pose
        cases.append({'legacyPath':path,'role':'named checklist station' if id_ in OLD_IDS else 'additional existing sample cell',
            'stop':id_,'pose':pose,'textStop':parse_qs(note.query)['stop'][0]})
        page.close()
    return cases


if __name__=='__main__':
    options=argparse.ArgumentParser(description=__doc__)
    options.add_argument('--images',type=Path,help='save the two landmark views beside the JSON evidence')
    images=options.parse_args().images
    if images:images.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                report={'item':'EARTH-24.02','scope':'local public directory/campus, Chromium SwiftShader, keyboard with 60 Hz controlled frame timestamps',
                    'legacySource':'R21 cumulative patch: campusPath plus li id="stop-"+stop.id; original Mac URL examples unavailable',
                    'legacyPatchSha256':'64c34bec7b512175b12a134a27275ecf927f5d6bd098a2cdbafd59e922602839',
                    'manual':[follow(browser,origin,'en',False,images),follow(browser,origin,'zh',True,images)],'links':earlier_links(browser,origin)}
                print(json.dumps(report,ensure_ascii=False,indent=2))
                browser.close()
        finally:server.terminate()
