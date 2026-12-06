"""Alternate two local Nalanda builds on a cold cache, then walk the low-quality M9 junction."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import shutil
import statistics
from contextlib import ExitStack
from playwright.sync_api import expect,sync_playwright
from compare_walk_startup import preview
from check_walk_collisions import Course
from check_walk_motion import CLOCK,frames

CAMPUS='/monastery/earth/sites/DG-28/campus?lang=en'
PROBE=Path(__file__).with_name('walk_startup_probe.js').read_text()


def cold(browser,host,settings,touch):
    ctx=browser.new_context(**settings)
    try:
        ctx.add_init_script(script=PROBE)
        page=ctx.new_page();cdp=ctx.new_cdp_session(page)
        cdp.send('Network.enable');cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
        page.goto(host+CAMPUS,wait_until='commit')
        page.locator('#campus-start').click()
        c=page.locator('#campus-canvas');expect(c).to_be_focused()
        initial_z=c.get_attribute('data-z')
        if touch:
            b=page.locator('button[data-action="forward"]');b.scroll_into_view_if_needed()
            box=b.bounding_box()
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
        else:page.keyboard.down('w')
        expect(c).not_to_have_attribute('data-z',initial_z)
        if touch:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else:page.keyboard.up('w')
        result=page.evaluate('({...coldWalkStats,resources:coldWalkResources()})')
        assert result['startInteractionMs']<=result['firstFrameMs']<=result['inputMs']<=result['motionMs']
        return result
    finally:ctx.close()


def landmark(browser,host,settings,folder,label):
    ctx=browser.new_context(**settings)
    try:
        ctx.add_init_script(path=str(Path(__file__).with_name('nalanda_landmark_probe.js')))
        page=ctx.new_page();page.goto(host+CAMPUS)
        page.locator('#campus-start').click();c=page.locator('#campus-canvas')
        quality=page.locator('#campus-quality')
        options=page.locator('#campus-options-toggle')
        if not quality.is_visible():options.click()
        quality.select_option('low')
        if options.is_visible() and options.get_attribute('aria-expanded')=='true':options.click()
        expect(c).to_have_js_property('width',c.evaluate('e=>Math.round(.75*e.clientWidth)'))
        page.wait_for_timeout(150);page.evaluate(CLOCK,'fixedInput')
        course=Course.__new__(Course);course.page=page;course.canvas=c;course.log={}
        yaw=float(c.get_attribute('data-yaw'))
        key='q' if yaw>0 else 'e'
        page.keyboard.down(key);frames(page,1,0);frames(page,1,abs(yaw)/1.6*1000)
        page.keyboard.up(key);frames(page,2,1000/60)
        course.to('z',2.08)
        # Face east, where the double blue bars and open west gate guide the branch.
        page.keyboard.down('e');frames(page,1,0);frames(page,59,1000/60)
        page.keyboard.up('e');frames(page,2,1000/60)
        samples=[]
        for name,n in [('junction',0),('gate',48),('court',78)]:
            if n:
                poses=course.drive(['w'],n)
                assert not any(p[3] for p in poses),(name,poses[-1])
            rec=c.evaluate("""c=>({x:+c.dataset.x,z:+c.dataset.z,yaw:+c.dataset.yaw,stop:c.dataset.stop,
              cue:document.querySelector('#campus-landmark-cue').textContent,
              target:document.querySelector('#campus-junction-map').dataset.target,
              quality:document.querySelector('#campus-quality').value,buffer:[c.width,c.height]})""")
            rec['submittedCornerMasks']=page.evaluate('walkLandmarkCorners()')
            assert all(v==255 for v in rec['submittedCornerMasks'].values()) and len(rec['submittedCornerMasks'])==3,rec
            assert rec['quality']=='low'
            if name=='junction':assert rec['target']=='gate' and rec['x']<1
            elif name=='gate':assert 1<rec['x']<2.2
            else:assert rec['stop']=='m9-court' and rec['x']>3
            png=folder/(label+'-'+name+'.png')
            # Capture after the actual submitted frame without asking a paused test clock to advance.
            session=ctx.new_cdp_session(page);rect=c.evaluate("e=>{const r=e.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}}")
            shot=session.send('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':rect})
            png.write_bytes(base64.b64decode(shot['data']));session.detach()
            samples.append({**rec,'landmark':name,'image':png.name,'sha256':hashlib.sha256(png.read_bytes()).hexdigest()})
        return samples
    finally:ctx.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline',type=Path);parser.add_argument('candidate',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--repeats',type=int,default=3,choices=range(3,11))
    args=parser.parse_args();args.output.mkdir(parents=True,exist_ok=True)
    with ExitStack() as stack,sync_playwright() as pw:
        hosts={k:stack.enter_context(preview(v.resolve())) for k,v in [('baseline',args.baseline),('candidate',args.candidate)]}
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        profiles={'desktop':{'viewport':{'width':1280,'height':800}},'touch390':{**pw.devices['Pixel 7'],'viewport':{'width':390,'height':844}}}
        report={'browser':browser.version,'conditions':profiles,'entry':CAMPUS,'cache':'disabled, fresh context; loopback, native CPU, SwiftShader','repetitions':args.repeats,'samples':[],'comparison':{},'low':{}}
        def save():(args.output/'measurements.json').write_text(json.dumps(report,indent=2)+'\n')
        for i in range(args.repeats):
            for p,settings in profiles.items():
                for label in (['baseline','candidate'] if (i+(p=='touch390'))%2==0 else ['candidate','baseline']):
                    report['samples'].append({'iteration':i+1,'profile':p,'snapshot':label,**cold(browser,hosts[label],settings,p=='touch390')});save()
        for p in profiles:
            report['comparison'][p]={}
            for metric in ['firstFrameMs','motionMs']:
                med={k:statistics.median(s[metric] for s in report['samples'] if s['profile']==p and s['snapshot']==k) for k in hosts}
                report['comparison'][p][metric]={**med,'ratio':med['candidate']/med['baseline']}
        save()
        for label,host in hosts.items():
            for p,settings in profiles.items():
                report['low'][label+'-'+p]=landmark(browser,host,settings,args.output,label+'-'+p);save()
        browser.close()

if __name__=='__main__':main()
