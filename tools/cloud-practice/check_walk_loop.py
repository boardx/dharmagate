"""Walk each complete public route with native-clock Chromium input, read, return and recover WebGL."""
import argparse
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import time
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_trace import PROBE,mark,phase
from check_walk_motion import ROOT


def difference(before,after):
    yaw=after['yaw']-before['yaw']
    return {'horizontalSceneUnits':math.hypot(after['x']-before['x'],after['z']-before['z']),
            'absoluteEyeHeightDifference':abs(after['eye']-before['eye']),
            'headingDegrees':abs(math.degrees(math.atan2(math.sin(yaw),math.cos(yaw)))),
            'pitchDegrees':abs(math.degrees(after['pitch']-before['pitch']))}


def exercise(browser,base,site,device,out):
    campus=site=='nalanda'
    touch=device=='touch'
    site_id='DG-28' if campus else 'DG-01'
    context=browser.new_context(viewport={'width':390 if touch else 1100,'height':844 if touch else 720},
        is_mobile=touch,has_touch=touch,device_scale_factor=1,reduced_motion='reduce')
    try:
        page=context.new_page()
        page.route('**/*',lambda route:route.continue_() if urlsplit(route.request.url).hostname=='127.0.0.1' else route.abort())
        page.set_default_timeout(7000)
        page.add_init_script(path=PROBE)
        cdp=context.new_cdp_session(page) if touch else None
        def activate(control):
            if touch:
                # Finish scrolling to the control before sending a distinct native tap.
                control.scroll_into_view_if_needed()
                page.wait_for_timeout(350)
                control.tap()
            else:control.click()
        def dispatch(kind,pts):cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':pts})
        def center(control):
            control.scroll_into_view_if_needed();rect=control.bounding_box()
            return {'id':1,'x':rect['x']+rect['width']/2,'y':rect['y']+rect['height']/2}
        page.goto(base+'/monastery/earth?lang=en&q='+site_id)
        activate(page.locator('#'+site_id+' [data-site-primary]'))
        if not campus:activate(page.locator('[data-area-entry=baoguo]'))
        activate(page.locator('#campus-start'))
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        def pose():return mark(page,'measurement')['pose']
        initial=pose()
        legs=[]
        def walk(axis,target,stop=None):
            p=pose();direction=1 if target>p[axis] else -1
            phase(page,f'walk {axis} to {target}')
            if touch:
                pt=center(page.locator('#touch-walk'))
                dx,dz=(direction,0) if axis=='x' else (0,direction)
                # Transform the desired world direction into the finger's local movement axes.
                yaw=p['yaw']
                drag_x=dx*math.cos(yaw)+dz*math.sin(yaw)
                drag_y=-dx*math.sin(yaw)+dz*math.cos(yaw)
                dispatch('touchStart',[pt])
                dispatch('touchMove',[{**pt,'x':pt['x']+32*drag_x,'y':pt['y']+32*drag_y}])
            else:
                key=(('d','a') if axis=='x' else ('s','w'))[direction<0]
                canvas.focus();page.keyboard.down(key)
            try:
                deadline=time.monotonic()+18
                while direction*(float(canvas.get_attribute('data-'+axis))-target)<0:
                    if time.monotonic()>deadline:raise AssertionError(f'{site}/{device} blocked before {axis}={target}: {pose()}')
                    page.wait_for_timeout(20)
            finally:
                if touch:dispatch('touchEnd',[])
                else:page.keyboard.up(key)
            page.wait_for_timeout(200)
            if stop:expect(canvas).to_have_attribute('data-stop',stop)
            legs.append({'axis':axis,'target':target,'stop':canvas.get_attribute('data-stop'),'pose':pose()})
        def look(dx,dy):
            if touch:
                pt=center(page.locator('#touch-look'));dispatch('touchStart',[pt])
                dispatch('touchMove',[{**pt,'x':pt['x']+dx,'y':pt['y']+dy}]);dispatch('touchEnd',[])
            else:
                pt=center(canvas);page.mouse.move(pt['x'],pt['y']);page.mouse.down()
                page.mouse.move(pt['x']+dx,pt['y']+dy,steps=4);page.mouse.up()
            page.wait_for_timeout(100)

        if campus:
            walk('z',7,'temple-3');walk('z',2.1);walk('x',4,'m9-court');walk('z',-.9,'gallery')
            walk('x',11.25,'cell')
            reading_stop='cell'
        else:
            walk('z',6,'visit-0');walk('z',-3.5,'visit-1')
            reading_stop='visit-1'
        phase(page,'look at observation')
        flat=pose();look(37,-22)
        before=pose()
        assert before['pitch']>flat['pitch']+.09 and before['yaw']>flat['yaw']+.15
        phase(page,'read notes')
        notes=page.locator('#route-text-link')
        expected=page.locator('#stop-'+reading_stop+' '+('strong' if campus else 'a')).inner_text()
        activate(notes)
        try:expect(page.locator('#route-observation')).to_have_text(expected)
        except AssertionError:
            print('navigation inputs',page.evaluate("walkTrace.snapshot().inputs.slice(-10)"),flush=True)
            raise
        sources=page.locator('#route-sources a').count();assert sources>0
        actual_notes=page.url.removeprefix(base)
        assert '/route-notes?' in actual_notes
        activate(page.locator('[data-return-stop]'))
        expect(canvas).to_be_focused()
        expect(canvas).to_have_attribute('data-stop',reading_stop)
        after=pose()
        notes_error=difference(before,after)
        assert all(v==0 for v in notes_error.values()),notes_error
        before_doc=page.evaluate("JSON.parse(sessionStorage.getItem('dg-local-walk-trace-before-notes'))")
        return_click=page.evaluate("JSON.parse(sessionStorage.getItem('dg-local-walk-trace-return-input'))")
        assert return_click['trusted'] and before_doc['inputs'][-1]['trusted']
        assert before_doc['frames'][-1]['pose']==before
        phase(page,'restore viewing direction by input');look(-37,22)
        if campus:
            walk('x',4.1,'gallery');walk('z',1.8,'m9-court');walk('x',.2);walk('z',-7.2,'temple-14')
        else:
            walk('z',-9.3);walk('z',-4,'visit-1')
        visited=page.locator('#campus-stops [data-visited=true]').evaluate_all('nodes=>nodes.map(el=>el.id)')
        assert len(visited)==(5 if campus else 2),visited
        phase(page,'WebGL loss at terminal');pre_loss=pose()
        canvas.evaluate("c=>{window.testLoss=c.getContext('webgl').getExtension('WEBGL_lose_context');testLoss.loseContext()}")
        expect(canvas).to_be_hidden()
        expect(notes).to_be_visible()
        failure=page.locator('#campus-status').inner_text()
        expect(page.locator('#campus-status')).to_contain_text('unavailable')
        page.evaluate('testLoss.restoreContext()')
        start=page.locator('#campus-start')
        expect(start).to_have_text('Resume 3D walk')
        activate(start);expect(canvas).to_be_focused()
        recovered=pose();fault_error=difference(pre_loss,recovered)
        assert all(v==0 for v in fault_error.values()),fault_error
        # Confirm recovery restored movement, then walk back to the final observation.
        final_stop='temple-14' if campus else 'visit-1'
        walk('z',pre_loss['z']+1.35);walk('z',pre_loss['z'],final_stop)
        current_doc=page.evaluate('walkTrace.snapshot()')
        assert 'SwiftShader' in current_doc['renderer']
        documents=[before_doc,current_doc]
        events=[e for doc in documents for e in doc['inputs']]
        for doc in documents:
            moves=[e for e in doc['inputs'] if e['phase'].startswith('walk ')]
            if touch:
                assert any(e['type']=='pointermove' and e.get('device')=='touch' and e['trusted'] for e in moves)
                assert not any(e['type']=='keydown' for e in moves)
            else:assert any(e['type']=='keydown' and e['trusted'] for e in moves)
        assert not any(e['type']=='click' and e['target'] in ['visit-next','visit-prev','visit-return'] for e in events)
        trace=gzip.compress(json.dumps(documents,separators=(',',':'),allow_nan=False).encode(),mtime=0)
        artifact=out/f'{site}-{device}-frames.json.gz';artifact.write_bytes(trace)
        return {'site':site,'device':device,'viewport':page.viewport_size,'renderer':current_doc['renderer'],
            'initialPose':initial,'walkedLegs':legs,'visited':visited,'reading':{'station':reading_stop,
            'url':actual_notes,'title':expected,'sources':sources,'trustedReturn':return_click['trusted'],
            'before':before,'after':after,'difference':notes_error},'graphicsRecovery':{'status':failure,
            'before':pre_loss,'after':recovered,'difference':fault_error,'postRecoveryWalking':True},
            'finalPose':pose(),'trace':artifact.name,'sha256':hashlib.sha256(trace).hexdigest()}
    finally:context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir',required=True,type=Path)
    parser.add_argument('--site',choices=['nalanda','emei'])
    parser.add_argument('--device',choices=['desktop','touch'])
    args=parser.parse_args()
    out=args.output_dir;out.mkdir(parents=True,exist_ok=True)
    preview=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        base='http://'+urlsplit(json.loads(preview.stdout.readline())['preview']).netloc
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                for site in [args.site] if args.site else ['nalanda','emei']:
                    for device in [args.device] if args.device else ['desktop','touch']:
                        report=exercise(browser,base,site,device,out)
                        (out/f'{site}-{device}.json').write_text(json.dumps(report,indent=2,ensure_ascii=False,allow_nan=False)+'\n')
                        print(site,device,'passed',report['reading']['difference'],flush=True)
            finally:browser.close()
    finally:preview.terminate();preview.wait()


if __name__=='__main__':main()
