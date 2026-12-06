"""Count native canvas size observations across open, close, resize and re-entry."""
import argparse
import json
import os
from pathlib import Path
from time import monotonic
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--prior',type=Path)
args=parser.parse_args()
root=args.prior or Path(__file__).resolve().parents[2]
probe="""(() => {
 const Native=window.ResizeObserver;
 const observed=new Set();
 window.sceneObservation={count:()=>observed.size,hiddenCallbacks:0};
 window.ResizeObserver=class extends Native{
  constructor(callback){super((entries,observer)=>{
   if(entries.some(e=>e.target.id==='campus-canvas'&&e.target.hidden))sceneObservation.hiddenCallbacks++;
   callback(entries,observer);
  })}
  observe(target,options){super.observe(target,options);if(target.id==='campus-canvas')observed.add(this)}
  unobserve(target){super.unobserve(target);if(target.id==='campus-canvas')observed.delete(this)}
  disconnect(){super.disconnect();observed.delete(this)}
 };
})();"""
server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,text=True,stdout=subprocess.PIPE,
                        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
try:
    origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx=browser.new_context(viewport={'width':390,'height':750},has_touch=True,is_mobile=True)
        ctx.add_init_script(probe);page=ctx.new_page();results=[]
        for site in ['DG-52','DG-57','DG-59']:
            page.goto(origin+'/monastery/earth?lang=en&rank=top10&walk=available')
            page.locator('#'+site+' [data-site-primary]').tap()
            canvas=page.locator('#campus-canvas')
            start=page.locator('#campus-start')
            expect(start).to_be_visible()
            count=lambda:page.evaluate('sceneObservation.count()')
            initial=count()
            assert initial==int(bool(args.prior)),(site,initial)
            runs=[]
            for width in [400,390,412]:
                start.tap();expect(canvas).to_be_visible()
                page.locator('#campus-quality').select_option('low')
                assert count()==1
                page.set_viewport_size({'width':width,'height':750})
                deadline=monotonic()+10
                while not canvas.evaluate('c=>c.width===Math.round(c.clientWidth*.75)'):
                    assert monotonic()<deadline,'low-quality backing store did not resize'
                    page.wait_for_timeout(50)
                if not runs:page.locator('#visit-next').tap()
                label=canvas.get_attribute('data-stop')
                assert label.startswith('visit-'),label
                size=canvas.evaluate('c=>[c.width,c.height]')
                page.locator('#campus-close').tap()
                expect(canvas).to_be_hidden()
                page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
                assert canvas.evaluate('c=>[c.width,c.height]')==[1,1]
                closed=count()
                assert closed==int(bool(args.prior))
                runs.append({'viewport':width,'activeBackingStore':size,'landmark':label,'subscriptionsAfterClose':closed})
            results.append({'site':site,'subscriptionsBeforeStart':initial,'cycles':runs,
                            'hiddenCallbacks':page.evaluate('sceneObservation.hiddenCallbacks')})
        browser.close()
        print(json.dumps(results,indent=2))
finally:
    server.terminate()
    server.wait()
