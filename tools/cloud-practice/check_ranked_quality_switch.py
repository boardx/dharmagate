"""Track normal WebGL uploads and inject an allocation ceiling calibrated to each scene."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from time import monotonic
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT

PROBE="""(() => {
 const proto=WebGLRenderingContext.prototype,live=new Map(),read=()=>[...live.values()].reduce((a,b)=>a+b,0);
 const upload=proto.bufferData,remove=proto.deleteBuffer,get=proto.getError;
 let limit=null,peak=0,rejected=0,failed=false,highestAttempt=0;
 proto.bufferData=function(target,data,...args){
   if(this.canvas.id!=='campus-canvas'||target!==this.ARRAY_BUFFER)return upload.call(this,target,data,...args);
   const buffer=this.getParameter(this.ARRAY_BUFFER_BINDING),amount=typeof data==='number'?data:data.byteLength;
   const next=read()-(live.get(buffer)||0)+amount;
   highestAttempt=Math.max(highestAttempt,next);
   if(limit!==null&&next>limit){failed=true;rejected++;return;}
   const result=upload.call(this,target,data,...args);
   live.set(buffer,amount);peak=Math.max(peak,read());return result;
 };
 proto.getError=function(){if(this.canvas.id==='campus-canvas'&&failed){failed=false;return this.OUT_OF_MEMORY;}return get.call(this)};
 proto.deleteBuffer=function(buffer){const r=remove.call(this,buffer);live.delete(buffer);return r;};
 window.meshBudget={reset(guard){limit=guard?read():null;peak=highestAttempt=read();rejected=0;return read()},
   state:()=>({liveBytes:read(),liveBuffers:live.size,peak,limit,rejected,highestAttempt})};
})();"""

def wait_for_mesh(page,normal,low):
    end=monotonic()+15
    while monotonic()<end:
        size=page.evaluate('meshBudget.state().liveBytes')
        if (low and 0<size<normal) or (not low and size==normal):
            return
        page.wait_for_timeout(30)
    raise AssertionError(page.evaluate('meshBudget.state()'))

def measure(root,prior):
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                context=browser.new_context(viewport={'width':390,'height':750},has_touch=True,is_mobile=True)
                context.add_init_script(PROBE);page=context.new_page();records=[]
                for site in ['DG-52','DG-57','DG-59']:
                    page.goto(origin+'/monastery/earth?lang=en&rank=top10&walk=available')
                    page.locator('#'+site+' [data-site-primary]').tap()
                    canvas=page.locator('#campus-canvas');quality=page.locator('#campus-quality')
                    start=page.locator('#campus-start');start.tap()
                    quality.select_option('normal')
                    page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
                    page.locator('#visit-next').tap()
                    expect(canvas).to_have_attribute('data-stop','visit-0')
                    label=page.locator('#stop-visit-0 a').inner_text()
                    pose=lambda:canvas.evaluate('c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,c.dataset.pitch]')
                    entered=pose();normal=page.evaluate('meshBudget.reset(false)')
                    quality.select_option('low')
                    wait_for_mesh(page,normal,True)
                    native=page.evaluate('meshBudget.state()')
                    if prior:assert native['peak']>normal
                    else:assert native['peak']==normal
                    quality.select_option('normal')
                    wait_for_mesh(page,normal,False)
                    assert page.evaluate('meshBudget.reset(true)')==normal
                    checks=[]
                    for _ in range(1 if prior else 3):
                        quality.select_option('low')
                        if prior:
                            expect(start).to_have_text('Retry 3D walk')
                            expect(canvas).to_be_hidden()
                        else:
                            wait_for_mesh(page,normal,True)
                            expect(canvas).to_be_visible()
                            assert pose()==entered
                        state=page.evaluate('meshBudget.state()')
                        assert state['rejected']==(1 if prior else 0)
                        checks.append(state)
                        if not prior:
                            quality.select_option('normal')
                            wait_for_mesh(page,normal,False)
                    if not prior:page.locator('#campus-close').tap()
                    end=page.evaluate('meshBudget.state()')
                    assert end['liveBuffers']==end['liveBytes']==0 and canvas.evaluate('c=>[c.width,c.height]')==[1,1]
                    records.append({'site':site,'landmark':label,'pose':entered,'normalBytes':normal,'nativeSwitch':native,'constrainedSwitches':checks,'closed':end})
                browser.close()
                return records
        finally:server.terminate()

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('output',type=Path);p.add_argument('--prior',type=Path)
    args=p.parse_args();args.output.write_text(json.dumps(measure(args.prior or ROOT,bool(args.prior)),indent=2)+'\n')
