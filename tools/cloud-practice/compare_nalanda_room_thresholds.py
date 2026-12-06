"""Measure the three existing room walks in their own coordinate systems."""
import argparse
import gzip
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from check_nalanda_m1 import MonasteryJourney
from check_nalanda_threshold_camera import GPU_TAP, ROUTE, RecordedWalk
from check_walk_motion import ROOT

ROUTES = {
    'M1': [
        ('west approach','z',8.5,'open'),('west entrance','z',4.16,'gallery'),
        ('court','z',0,'open'),('north doorway alignment','z',-1,'open'),
        ('north gallery','x',-4.9,'gallery'),('sill inward','x',-5.9,'threshold'),
        ('cell','x',-7.1,'cell'),('sill outward','x',-5.9,'threshold'),
        ('north gallery return','x',-4.9,'gallery'),('open court','x',0,'open'),
        ('west gallery return','z',3.25,'gallery'),('outside west gate','z',8.5,'open')],
    'M9': ROUTE,
    'M10': [
        ('west approach','z',10.4,'open'),('west lintel','z',8.59,'gateway'),
        ('court','z',1.35,'open'),('north gallery','x',-4.85,'gallery'),
        ('sill inward','x',-5.78,'threshold'),('cell','x',-6.49,'cell'),
        ('sill outward','x',-5.78,'threshold'),('north gallery return','x',-4.85,'gallery'),
        ('open court','x',0,'open'),('west lintel return','z',8.59,'gateway'),
        ('outside west gate','z',10.6,'open')]
}

def measure(browser, origin, room, width, output):
    touch = width == 390
    context = browser.new_context(viewport={'width':width,'height':844 if touch else 800},
                                  is_mobile=touch,has_touch=touch,reduced_motion='reduce')
    try:
        if room=='M9':
            walk=RecordedWalk(context,origin,touch)
        else:
            context.add_init_script(GPU_TAP)
            walk=MonasteryJourney(context,origin,'en',touch,room)
        url=urlsplit(walk.page.url)
        legs=[]
        all_frames=[]
        crossings=[]
        previous_space=None
        for label,axis,target,space in ROUTES[room]:
            frames=RecordedWalk.travel(walk,axis,target)
            assert frames[-1][-1]==space,(room,label,frames[-1])
            for frame in frames:
                assert all(math.isfinite(v) for v in frame[:6])
                if previous_space!=frame[-1] and frame[-1]=='threshold':
                    crossings.append({'leg':label,'frame':len(all_frames),'pose':frame[:5]})
                previous_space=frame[-1]
                all_frames.append(frame)
            legs.append({'leg':label,'end':frames[-1],'frameCount':len(frames)})
        intervals=list(zip(all_frames,all_frames[1:]))
        horizontal=[math.dist(a[:2],b[:2]) for a,b in intervals]
        spatial=[math.hypot(step,b[3]-a[3]) for step,(a,b) in zip(horizontal,intervals)]
        assert max(horizontal)<.05 and len(crossings)==2 and all_frames[-1][-1]=='open'
        # Record transitions relative to the occupied cell, independent of the leg labels.
        cell=next(i for i,f in enumerate(all_frames) if f[-1]=='cell')
        assert crossings[0]['frame']<cell<crossings[1]['frame']
        record={'room':room,'width':width,'input':'CDP touch emulation' if touch else 'keyboard',
                'url':url.path+'?'+url.query,'legs':legs,'thresholds':crossings,'frames':len(all_frames),
                'maxHorizontalStep':max(horizontal),'maxCameraStep3D':max(spatial)}
        with gzip.open(output/f'{room}-{width}.json.gz','wt') as fp:
            json.dump({'columns':['camera.x','camera.z','camera.yaw','eye','pitch','ground','stop','space'],
                       'record':record,'frames':all_frames},fp,separators=(',',':'))
        return record
    finally:
        context.close()

def compare_inputs(records):
    comparisons = {}
    for room in ROUTES:
        desktop, touch = [r for r in records if r['room']==room]
        assert desktop['width']==1280 and touch['width']==390
        points = []
        for key,pose_field in [('legs','end'),('thresholds','pose')]:
            for a,b in zip(desktop[key],touch[key],strict=True):
                assert a['leg']==b['leg']
                if key=='legs':
                    assert a['end'][-1]==b['end'][-1]
                pa,pb = a[pose_field],b[pose_field]
                points.append({'kind':key,'leg':a['leg'],
                               'stations':[a['end'][-2],b['end'][-2]] if key=='legs' else None,
                               'cameraDistance':math.dist([pa[0],pa[1],pa[3]],[pb[0],pb[1],pb[3]]),
                               'yawDifference':abs(math.remainder(pa[2]-pb[2],math.tau)),
                               'pitchDifference':abs(pa[4]-pb[4])})
        comparisons[room]=points
    return comparisons


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    output=parser.parse_args().output
    output.mkdir(parents=True,exist_ok=True)
    records=[]
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,
                            stdout=subprocess.PIPE,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                                       args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for room in ROUTES:
                pair=[measure(browser,origin,room,width,output) for width in [1280,390]]
                records.extend(pair)
                print(room,[r['frames'] for r in pair],flush=True)
            browser.close()
        (output/'comparison.json').write_text(json.dumps({'runs':records,'pairedPoses':compare_inputs(records)},indent=2)+'\n')
    finally:
        server.terminate()
        server.wait()

if __name__=='__main__':
    main()
