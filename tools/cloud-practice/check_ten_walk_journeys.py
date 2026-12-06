"""Run the six-step ten-site journey in rendered walks, with independent per-site results."""
import argparse
import base64
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright
from check_walk_motion import CLOCK, ROOT, frames
from test_directory_history import DirectoryHistoryTest

DATA="""
import {sites} from './apps/web/src/earth/site-directory-data.mjs';
import {firstVisitLayout} from './apps/web/src/earth/first-visit.mjs';
import {gardenPath} from './apps/web/src/earth/bodh-gaya-garden.mjs';
import {forestTrail} from './apps/web/src/earth/tushita-forest.mjs';
import {canyonPath} from './apps/web/src/earth/deer-park-canyon.mjs';
const curved={'DG-25':gardenPath,'DG-30':forestTrail,'DG-71':canyonPath};
const routes={};
for(const id of ['DG-01','DG-23','DG-24','DG-25','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71']){
 const model=firstVisitLayout(id,id==='DG-01'?'foothill':undefined);
 routes[id]=curved[id]?.slice(1).map(p=>p.slice(0,2))||model.stops.map(stop=>[0,stop.z]);
}
console.log(JSON.stringify({sites,routes}));
"""
POSE="c=>['x','z','yaw','pitch','ground','eye'].map(k=>Number(c.dataset[k]))"

def walk(page,canvas,waypoints,expected_stops=None):
    page.wait_for_timeout(140)
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
    # Native key timestamps may pass a paused test clock between two segments.
    page.evaluate(CLOCK,True)
    trace=[]
    stops=set()
    for segment,(x,z) in enumerate(waypoints,1):
        before=canvas.evaluate(POSE)
        heading=math.atan2(x-before[0],before[1]-z)
        key='w'
        axis=None
        if expected_stops:
            # The campus lanes turn at right angles. Strafe in the D-pad axes so
            # the reader keeps facing the temple axis through the narrow doorway.
            axis=0 if abs(x-before[0])>abs(z-before[1]) else 1
            key=(('d','a') if axis==0 else ('s','w'))[(x if axis==0 else z)<before[axis]]
            heading=0
        delta=round(math.remainder(heading-before[2],2*math.pi)/.006)
        while delta:
            move=max(-85,min(85,delta))
            delta-=move
            canvas.evaluate("c=>c.scrollIntoView({block:'center',behavior:'instant'})")
            rect=canvas.bounding_box()
            cx,cy=rect['x']+rect['width']/2,rect['y']+rect['height']/2
            page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+move,cy);page.mouse.up()
            frames(page,2,50)
        canvas.focus();page.keyboard.down(key)
        try:
            leg=canvas.evaluate("""(c,[x,z,axis])=>{
              const d=c.dataset,samples=[];
              const left=()=>axis===0?Math.abs(x-Number(d.x)):axis===1?Math.abs(z-Number(d.z)):Math.hypot(x-Number(d.x),z-Number(d.z));
              const budget=Math.ceil(left()/.10)+50;
              for(let n=0;n<budget;n++){
                stepWalkFrame(50);
                samples.push([+d.x,+d.z,+d.eye-Number(d.ground),d.stop,d.obstruction]);
                if(left()<.25)return samples;
              }
              throw Error('Unable to reach '+[x,z]+' at '+[d.x,d.z,d.obstruction]);
            }""",[x,z,axis])
        finally:
            page.keyboard.up(key);frames(page,7,50)
        for px,pz,eye,stop,obstruction in leg:
            assert not obstruction and abs(eye-1.5)<.003,(px,pz,eye,obstruction)
            if stop!='path':stops.add(stop)
        trace+=leg
        if os.environ.get('DG_WALK_MATRIX_TRACE'):
            print('segment',segment,'of',len(waypoints),'pose',canvas.evaluate(POSE)[:2],flush=True)
    assert stops==(expected_stops or {'visit-0','visit-1'}),stops
    return {'frames':len(trace),'observations':sorted(stops),'modelDistance':round(sum(math.dist(a[:2],b[:2]) for a,b in zip(trace,trace[1:])),2)}

def run(browser,origin,site,lang,data,folder,*,live_map=False):
    result={'site':site,'language':lang,'steps':[]}
    ctx=browser.new_context(viewport={'width':760,'height':580},reduced_motion='reduce')
    try:
        page=ctx.new_page()
        if not live_map:
            shell=DirectoryHistoryTest.map_shell({'sites':data['sites'],'samples':[]})
            page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=shell))
        page.goto(origin+'/preview/globe?site='+site+'&q='+site+'&lang='+lang+'&view=text&focus=list')
        page.locator('#sites button[data-site="'+site+'"]').click()
        page.locator('#selection [data-site-primary]').click()
        if site=='DG-01':page.locator('[data-area-entry=baoguo]').click()
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_visible()
        result['steps'].append('enter')
        # Lower the raster workload only. The live position, collision field and source scene are unchanged.
        page.locator('#campus-quality').select_option('low')
        canvas.evaluate("c=>{c.style.width='250px';c.style.height='150px';window.dispatchEvent(new Event('resize'))}")
        result['mapEntry']=page.url.removeprefix(origin)
        campus=site=='DG-28'
        final_stop='temple-14' if campus else 'visit-1'
        stops={'temple-3','gallery','cell','m9-court','temple-14'} if campus else None
        result['walk']=walk(page,canvas,data['routes'][site],stops)
        result['steps'].append('walk')
        expect(canvas).to_have_attribute('data-stop',final_stop)
        row=page.locator('#stop-'+final_stop)
        name=row.locator('strong' if campus else 'a').first.inner_text()
        # The campus notes place Temple 14 to the west of the main path.
        if site=='DG-23' or campus:
            canvas.evaluate("c=>c.scrollIntoView({block:'center',behavior:'instant'})")
            rect=canvas.bounding_box()
            x,y=rect['x']+rect['width']*.9,rect['y']+rect['height']/2
            page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-210,y);page.mouse.up()
            frames(page,2,50)
        picture=canvas.evaluate("""c=>{
            c.style.width='480px';c.style.height='240px';
            window.dispatchEvent(new Event('resize'));stepWalkFrame(50);
            return c.toDataURL('image/jpeg',.9).split(',')[1];
        }""")
        (folder/(site+'.jpg')).write_bytes(base64.b64decode(picture))
        result.update(observation=name,screenshot=site+'.jpg')
        result['steps'].append('landmark')
        before=canvas.evaluate(POSE)
        page.locator('#route-text-link' if campus else '[data-walk-text-mode]').press('Enter')
        expect(page.locator('#route-observation')).to_have_text(name)
        result['references']=page.locator('#route-sources a').count()
        result['sourceLinks']=page.locator('#route-sources a').evaluate_all('links=>links.map(a=>({label:a.textContent.trim(),href:a.href}))')
        assert result['references']>0
        if campus:
            expect(page.locator('#route-sources #source-vmis-nalanda-labelled-plan')).to_have_count(1)
            expect(page.locator('#route-sources a[href*="rajgir"], #route-sources #source-nma-rajgir-monuments, #route-sources #source-district-nalanda-venuvan')).to_have_count(0)
            expect(page.locator('[data-phase-evidence]')).to_have_attribute('data-phase-evidence','unknown')
        result['steps'].append('read')
        page.locator('[data-return-stop]').press('Enter')
        expect(canvas).to_be_visible()
        expect(canvas).to_be_focused()
        after=canvas.evaluate(POSE)
        assert before==after,(before,after)
        result['restoredPose']=after
        result['steps'].append('restore')
        page.locator('[data-map-return]').press('Enter')
        expect(page.locator('#sites [aria-current=location]')).to_have_attribute('data-site',site)
        assert parse_qs(urlsplit(page.url).query)['q']==[site]
        result['returnedMap']=page.url.removeprefix(origin)
        result['steps'].append('map')
    except Exception as err:
        result['blocker']=str(err)
    finally:
        ctx.close()
        (folder/(site+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print(site,result['steps'],result.get('blocker',''),flush=True)
    return 'blocker' not in result

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output',type=Path);cli.add_argument('--sites',nargs='+')
    args=cli.parse_args();args.output.mkdir(parents=True,exist_ok=True)
    data=json.loads(subprocess.check_output(['node','--input-type=module','-e',DATA],cwd=ROOT))
    assert len(data['sites'])==81
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True) as host:
        try:
            origin=json.loads(host.stdout.readline())['preview'].split('/practice')[0]
            with sync_playwright() as pw:
                b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                results=[run(b,origin,site,'zh' if list(data['routes']).index(site)%2 else 'en',data,args.output)
                         for site in (args.sites or data['routes'])]
                b.close()
        finally:host.terminate()
    if not all(results):raise SystemExit(1)
