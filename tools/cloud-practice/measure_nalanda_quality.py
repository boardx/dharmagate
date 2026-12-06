"""Replay two sealed local patches, then measure matching live campus views with Chromium."""
import argparse
import contextlib
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import shutil
import statistics
import subprocess
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]
BASE='59386002c2c8817e3561eee464219c44b34d99c1'
PROBE=Path(__file__).with_name('nalanda_quality_probe.js').read_text()
# Same named-stop centres and mouse displacement, in CSS pixels, on both actual applications.
POSITIONS={'outdoor':('temple-3',-262,-18),'courtyard':('m9-court',-145,-16),'cell':('cell',-262,9)}
VARIANTS=['old','standard','low']


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


@contextlib.contextmanager
def replay(repo,patch,checkout):
    def git(*args,cwd=checkout):
        return subprocess.check_output(['git',*args],cwd=cwd,text=True).strip()
    git('clone','--quiet','--local','--no-hardlinks','--no-checkout',str(repo),str(checkout),cwd=checkout.parent)
    git('checkout','--quiet','--detach',BASE)
    git('apply','--index',str(patch))
    tree=git('write-tree')
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=checkout,text=True,stdout=subprocess.PIPE,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            yield origin,{'base':BASE,'patch':patch.name,'sha256':digest(patch),'tree':tree,
                'rendererSourceSha256':digest(checkout/'apps/web/src/earth/nalanda-campus-client.mjs')}
        finally:server.terminate()


def stats(data):
    values=sorted(data)
    return {'median':round(statistics.median(values),3),'p95':round(values[math.ceil(.95*len(values))-1],3)}


def sample(browser,origin,variant,view,out,iteration):
    stop,dx,dy=POSITIONS[view]
    context=browser.new_context(viewport={'width':1000,'height':700},device_scale_factor=1,reduced_motion='reduce')
    try:
        context.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).hostname=='127.0.0.1' else r.abort())
        context.add_init_script(script=PROBE)
        page=context.new_page()
        page.set_default_timeout(10000)
        cdp=context.new_cdp_session(page)
        cdp.send('Network.enable')
        cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
        path='/monastery/earth/sites/DG-28/campus?lang=en#stop-'+stop
        canvas=page.locator('#campus-canvas')
        def enter():
            page.goto(origin+path,wait_until='commit')
            page.locator('#campus-start').click()
            expect(canvas).to_have_attribute('data-stop',stop)
            if variant=='low':
                page.locator('#campus-quality').select_option('low')
                expect(canvas).to_have_js_property('width',canvas.evaluate('c=>Math.round(.75*c.clientWidth)'))
            elif variant=='old':
                assert page.locator('#campus-quality').count()==0
            else:
                expect(page.locator('#campus-quality')).to_have_value('normal')
        enter()
        ready=page.evaluate('performance.now()')
        canvas.focus();page.keyboard.down('w')
        try:
            for _ in range(100):
                times=page.evaluate('window.campusQualityProbe.startup')
                if 'firstMove' in times:break
                page.wait_for_timeout(10)
            else:raise AssertionError('No submitted walking displacement')
        finally:page.keyboard.up('w')
        resources=page.evaluate("""()=>[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
          .filter(r=>new URL(r.name).origin===location.origin).map(r=>({path:new URL(r.name).pathname,encoded:r.encodedBodySize,
          decoded:r.decodedBodySize,transfer:r.transferSize}))""")
        assert any(r['path'].endswith('/walk.js') and r['encoded'] for r in resources)
        # New document to reset the real camera after onset measurement. No app state injection.
        page.goto('about:blank');enter()
        canvas.scroll_into_view_if_needed()
        box=canvas.bounding_box();cx=box['x']+box['width']/2;cy=box['y']+box['height']/2
        page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+dx,cy+dy);page.mouse.up()
        page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
        fixed=page.evaluate('window.campusQualityProbe.geometry()')
        assert abs(fixed['pose'][2]-dx*.006)<.002 and abs(fixed['pose'][3]+dy*.006)<.002,(view,variant,fixed)
        png=None
        if iteration==0:
            dest=out/variant/(view+'.png');dest.parent.mkdir(exist_ok=True)
            canvas.screenshot(path=dest)
            png={'path':str(dest.relative_to(out)),'sha256':digest(dest)}
        frames=page.evaluate('window.campusQualityProbe.frames(39)')[6:]
        intervals=[round(b['t']-a['t'],3) for a,b in zip(frames,frames[1:])]
        submissions=[round(f['submit'],3) for f in frames[1:]]
        assert page.evaluate('window.campusQualityProbe.geometry().pose')==fixed['pose']
        return {'sample':iteration+1,'variant':variant,'view':view,'target':path,'screenshot':png,**fixed,
            'timingMs':{'firstSubmittedFrame':round(times['firstDraw'],2),'qualityReadyObserved':round(ready,2),
                'firstSubmittedMovement':round(times['firstMove'],2),'keydownToMovement':round(times['firstMove']-times['input'],2)},
            'resources':resources,'encodedPageBytes':sum(r['encoded'] for r in resources),
            'encodedScriptBytes':sum(r['encoded'] for r in resources if r['path'].endswith('.js')),
            'intervalMs':intervals,'intervalStatsMs':stats(intervals),'callbackMs':submissions,'callbackStatsMs':stats(submissions),
            'drawCallsPerFrame':sorted({f['draws'] for f in frames[1:]})}
    finally:context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo',type=Path,default=ROOT)
    parser.add_argument('--old-patch',type=Path,required=True)
    parser.add_argument('--current-patch',type=Path,required=True)
    parser.add_argument('--output-dir',type=Path,required=True)
    args=parser.parse_args()
    out=args.output_dir.resolve();out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='nalanda-quality-') as tmp,contextlib.ExitStack() as stack:
        old,old_rev=stack.enter_context(replay(args.repo.resolve(),args.old_patch.resolve(),Path(tmp)/'old'))
        current,new_rev=stack.enter_context(replay(args.repo.resolve(),args.current_patch.resolve(),Path(tmp)/'current'))
        assert old_rev['rendererSourceSha256']!=new_rev['rendererSourceSha256']
        with sync_playwright() as driver:
            cmd=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=cmd)
            rows=[]
            for i in range(3):
                for view_index,view in enumerate(POSITIONS):
                    for j in range(3):
                        variant=VARIANTS[(i+j+view_index)%3]
                        rows.append(sample(browser,old if variant=='old' else current,variant,view,out,i))
            conditions={'browser':browser.version,'chromiumArgs':cmd,'os':platform.platform(),'machine':platform.machine(),
                'cpu':next((line.split(':',1)[1].strip() for line in Path('/proc/cpuinfo').read_text().splitlines() if line.startswith('model name')),None),
                'viewport':[1000,700],'DPR':1,'httpCache':'disabled; new context per sample','network':'loopback only; no throttling',
                'motion':'reduced','cpuThrottling':1,'replicates':3,'order':'balanced cyclic rotation by repetition and view'}
            browser.close()
    summary={}
    for view in POSITIONS:
        same=[r for r in rows if r['view']==view]
        assert all(r['pose']==same[0]['pose'] and r['css']==same[0]['css'] for r in same),view
        summary[view]={}
        for variant in VARIANTS:
            group=[r for r in same if r['variant']==variant]
            summary[view][variant]={'pose':group[0]['pose'],'buffer':group[0]['buffer'],
                'screenshot':group[0]['screenshot'],**{k:group[0][k] for k in ['encodedPageBytes','encodedScriptBytes','geometryBytes','textureBytes']},
                'firstMovementMs':stats([r['timingMs']['firstSubmittedMovement'] for r in group]),
                'frameIntervalsMs':stats([v for r in group for v in r['intervalMs']]),
                'submissionCallbackMs':stats([v for r in group for v in r['callbackMs']])}
    report={'item':'EARTH-23.09','snapshots':{'old':old_rev,'current':new_rev},'conditions':conditions,
        'definitions':{'old':'R39 sealed campus, before the R40–R45 reconstruction, materials, lighting and chunk changes.',
        'timingMs':'From named-campus navigation start (ms). First movement is the first GL draw with displacement after a genuine W keydown. Low uses its shipped select after ordinary startup and includes that step. qualityReadyObserved is the automation observation time.',
        'intervalMs':'Native scene redraw callback start-to-start at one fixed view, requested through the resize handler each browser frame. Discard six warmup draws; retain 32 intervals per sample. Includes browser scheduling.',
        'callbackMs':'Main-thread time inside the application render callback. No GPU fence or GPU timer; queued driver execution is not measured separately.',
        'resources':'Navigation and same-origin PerformanceResourceTiming encoded/decoded body bytes; transfer uses browser-reported transferSize including browser header accounting. No remote assets.',
        'geometryBytes':'Live WebGL ARRAY_BUFFER payload sizes. textureBytes is live uploaded texture texel storage including generated mip levels; excludes framebuffer, driver overhead, CPU heap and shader binaries.',
        'screenshots':'PNG of the real canvas at CSS display size on the first repeat. Internal drawing-buffer pixels are listed separately.'},
        'summary':summary,'samples':rows}
    (out/'summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':main()
