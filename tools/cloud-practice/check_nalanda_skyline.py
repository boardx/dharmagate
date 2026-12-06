"""Photograph the landmark groups from the south entrance, central junction and north end."""
import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_nalanda_teaching import face
from check_walk_collisions import Course
from check_walk_motion import ROOT


def model_positions():
    source="""
      import {campusPlanBuildings,campusPositionFromPlan} from './apps/web/src/earth/nalanda-plan-registration.mjs';
      import {campusBlocks} from './apps/web/src/earth/nalanda-campus-model.mjs';
      const ids=['M1','M4','T12','T13','T3','T14','M9'];
      console.log(JSON.stringify(Object.fromEntries(campusPlanBuildings.filter(([id])=>ids.includes(id)).map(([id,pixel])=>{
        const outline=campusBlocks.filter(b=>b.building===id&&b.part==='campus-outline');
        return [id,{pixel,scene:campusPositionFromPlan(...pixel),parts:outline.map(b=>[b.x,b.z,b.width,b.depth])}];
      }))));
    """
    positions=json.loads(subprocess.check_output(['node','--input-type=module','-e',source],cwd=ROOT))
    for id_ in ['M4','M1','T12','T13']:
        target=positions[id_]
        parts=target['parts']
        assert len(parts)==(4 if id_.startswith('M') else 2)
        for i,dim in enumerate(['x','z']):
            edges=[p[i]+sign*p[i+2]/2 for p in parts for sign in [1,-1]]
            assert abs((max(edges)+min(edges))/2-target['scene'][dim])<1e-6
    return positions


def run(browser,origin,dest):
    positions=model_positions()
    course=Course(browser,origin+'/monastery/earth?lang=en&q=DG-28','#DG-28 [data-site-primary]')
    views=[]
    def capture(point,id_,expected):
        expect(course.canvas).to_have_attribute('data-stop',expected)
        x,z=course.pose()[:2];target=positions[id_]['scene']
        angle=face(course,math.atan2(target['x']-x,z-target['z']))
        clip=course.canvas.evaluate('''c=>{c.scrollIntoView({block:"center"});const b=c.getBoundingClientRect();
            return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height,scale:1}}''')
        cdp=course.page.context.new_cdp_session(course.page)
        try:data=base64.b64decode(cdp.send('Page.captureScreenshot',{'format':'png','clip':clip})['data'])
        finally:cdp.detach()
        name=point+'-'+id_+'.png';(dest/name).write_bytes(data)
        views.append({'point':point,'at':[x,z],'target':id_,'yawRadians':angle,'bearing':course.page.locator('#campus-compass').inner_text(),
                      'cue':course.page.locator('#campus-landmark-cue').inner_text(),'image':name,'sha256':hashlib.sha256(data).hexdigest()})
    try:
        capture('south','T3','path');capture('south','M4','path')
        face(course,0);course.to('z',2.08)
        capture('junction','M9','path');capture('junction','T12','path')
        face(course,0);course.to('z',-8.25)
        capture('north','T14','temple-14');capture('north','T13','temple-14')
        return {'item':'EARTH-24.05','scope':'local directory, Chromium SwiftShader, keyboard walk and turns',
                'controls':'CA&A labelled plan, approximate centres, affine fit to compressed route; outline dimensions are authored',
                'positions':positions,'views':views}
    finally:course.page.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory',type=Path)
    dest=p.parse_args().directory;dest.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps(run(browser,origin,dest),ensure_ascii=False,indent=2));browser.close()
        finally:server.terminate()
