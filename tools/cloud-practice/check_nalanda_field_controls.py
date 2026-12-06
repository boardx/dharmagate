"""Check the visible west gate and walking surface during a held touch turn, then read and return."""
from base64 import b64decode
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect,sync_playwright
from check_nalanda_four_destinations import CampusJourney
from check_walk_motion import ROOT,CLOCK,frames
from check_walk_collisions import DT


def pose(canvas):
    return canvas.evaluate('c=>[c.dataset.stop,c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')


def point_in_view(course,target):
    # Project a point from actual campus coordinates with the scene's camera.
    canvas=course.canvas
    box=canvas.bounding_box()
    _,x,z,yaw,pitch=pose(canvas);x,z,yaw,pitch=map(float,[x,z,yaw,pitch])
    dx=target[0]-x; dz=target[2]-z
    dy=target[1]-float(canvas.get_attribute('data-eye'))
    depth=dx*math.sin(yaw)-dz*math.cos(yaw)
    right=dx*math.cos(yaw)+dz*math.sin(yaw)
    forward=depth*math.cos(pitch)+dy*math.sin(pitch)
    up=dy*math.cos(pitch)-depth*math.sin(pitch)
    assert forward>0
    px=box['x']+(box['width']+1.46*right*box['height']/forward)/2
    py=box['y']+box['height']*(1-1.46*up/forward)/2
    hit=course.page.evaluate('([x,y])=>document.elementFromPoint(x,y)?.id==="campus-canvas"',[px,py])
    return {'screen':[round(px,1),round(py,1)],'visible':hit}


def check(server_root,output,before):
    output.mkdir(parents=True,exist_ok=True)
    host=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=server_root,stdout=subprocess.PIPE,
                          text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    results=[]
    try:
        origin='http://'+urlsplit(json.loads(host.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for width,lang in [(320,'zh'),(390,'en')]:
                ctx=browser.new_context(viewport={'width':width,'height':800},is_mobile=True,has_touch=True,reduced_motion='reduce')
                ctx.add_init_script("window.nativeWalkRaf=requestAnimationFrame.bind(window);window.nativeWalkCancel=cancelAnimationFrame.bind(window)")
                course=CampusJourney(ctx,origin,True,lang);page=course.page
                entry=page.locator('[data-building-entry=M9]')
                entry.focus();page.keyboard.press('Enter')
                expect(course.canvas).to_be_focused()
                page.evaluate(CLOCK,'fixedInput')
                # Step back along the authored approach to frame the doorway and its two supports.
                course.drive('s',40)
                course.press('e');frames(page,1,0);frames(page,5,DT)
                assert abs(float(course.canvas.get_attribute('data-yaw'))-math.pi/2)<.22
                points={name:point_in_view(course,t) for name,t in [('gateOpening',(2.42,1.4,2.1)),('gateSupport',(2.2,1.55,3.38)),('groundBeyondGate',(4.5,.02,2.1))]}
                if not before:
                    expect(page.locator('#campus-option-panel')).to_be_hidden()
                    assert all(r['visible'] for r in points.values()),points
                else:assert not all(r['visible'] for r in points.values()),points
                cdp=course.session
                shot=cdp.send('Page.captureScreenshot',{'format':'png','captureBeyondViewport':False})
                (output/f'{width}-held-turn.png').write_bytes(b64decode(shot['data']))
                course.release('e');frames(page,4,DT)
                result={'width':width,'lang':lang,'turnPose':pose(course.canvas),'screenPoints':points}
                results.append(result)
                if not before:
                    panel=page.locator('#campus-option-panel');toggle=page.locator('#campus-options-toggle')
                    expect(panel).to_be_visible()
                    # Continue through the opening using the same heading and scene.
                    course.drive('w',120)
                    expect(course.canvas).to_have_attribute('data-stop','m9-court')
                    saved=pose(course.canvas)
                    # Controlled rAF cannot advance Playwright's animation-stability checks.
                    page.evaluate("()=>{delete performance.now;window.requestAnimationFrame=window.nativeWalkRaf;window.cancelAnimationFrame=window.nativeWalkCancel}")
                    toggle.tap();expect(panel).to_be_hidden();expect(course.canvas).to_be_focused()
                    assert pose(course.canvas)==saved
                    toggle.tap();expect(panel).to_be_visible();assert pose(course.canvas)==saved
                    toggle.tap();expect(panel).to_be_hidden()
                    page.locator('#route-text-link').tap()
                    expect(page.locator('#route-observation')).to_contain_text('M9')
                    page.locator('[data-return-stop]').tap()
                    expect(course.canvas).to_be_focused(timeout=20000)
                    assert pose(course.canvas)==saved
                    expect(panel).to_be_hidden()
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    result.update(beforeReading=saved,afterReading=pose(course.canvas),restoredFocus='campus-canvas',restoredSettings='folded')
                (output/'result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
                ctx.close()
            browser.close()
    finally:
        host.terminate();host.wait()

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('output',type=Path)
    p.add_argument('--prior',type=Path)
    args=p.parse_args();check(args.prior or ROOT,args.output,bool(args.prior))
