"""Sample two minutes of native keyboard walking and five resource lifecycles per selected public scene."""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import time
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_walk_motion import ROOT
from measure_nalanda_quality import PROBE as QUALITY, stats

PROBE = """(() => {
 const gl=WebGLRenderingContext.prototype, objects={};
 for(const kind of ['Buffer','Program','Texture']){
   const create=gl['create'+kind],remove=gl['delete'+kind],live=new Set();objects[kind]=live;
   gl['create'+kind]=function(...args){const obj=create.apply(this,args);if(obj)live.add(obj);return obj;};
   gl['delete'+kind]=function(obj){live.delete(obj);return remove.call(this,obj);};
 }
 const sockets=new Set(),WS=window.WebSocket;let opened=0;
 window.WebSocket=class extends WS {constructor(...args){super(...args);opened++;sockets.add(this);
   this.addEventListener('close',()=>sockets.delete(this),{once:true});}};
 const visibility=[];document.addEventListener('visibilitychange',()=>{
   visibility.push({state:document.visibilityState,hidden:document.hidden,at:performance.now(),frames:count});
 });
 let count=0,record=false,times=[],path=[],lastSample=-Infinity;
 const clear=gl.clear;
 gl.clear=function(...args){
   if(this.canvas.id==='campus-canvas'){
     count++;if(record){const t=performance.now();times.push(t);
       if(t-lastSample>240){const d=this.canvas.dataset;path.push([t,+d.x,+d.z]);lastSample=t;}
     }
   }
   return clear.apply(this,args);
 };
 window.sceneMonitor={begin(){times=[];path=[];record=true;lastSample=-Infinity;},finish(){record=false;return {times,path};},
   state(){return {objects:Object.fromEntries(Object.entries(objects).map(([k,v])=>[k,v.size])),
     socketsOpened:opened,liveSockets:sockets.size,frames:count,visibility};}};
})();"""


def sample(browser, origin, site, seconds):
    context=browser.new_context(viewport={'width':390,'height':750},device_scale_factor=1,reduced_motion='reduce')
    context.add_init_script(script=PROBE)
    context.add_init_script(script=QUALITY)
    page=context.new_page()
    cdp=context.new_cdp_session(page)
    suffix='/campus' if site=='DG-28' else ''
    page.goto(origin+'/monastery/earth/sites/'+site+suffix+'?lang=en')
    start=page.locator('#campus-start');canvas=page.locator('#campus-canvas')
    cycles=[];walk=None
    for cycle in range(5):
        start.click()
        expect(canvas).to_be_visible()
        page.wait_for_function("document.getElementById('campus-canvas').width>1")
        active=page.evaluate('campusQualityProbe.geometry()')
        if cycle==0:
            canvas.focus()
            page.evaluate('sceneMonitor.begin()')
            initial=time.monotonic()
            key='w';page.keyboard.down(key)
            # Short alternating walks stay within the public entrance path of each site.
            try:
                while time.monotonic()-initial<seconds:
                    remaining=seconds-(time.monotonic()-initial)
                    page.wait_for_timeout(min(1800,max(1,remaining*1000)))
                    if time.monotonic()-initial<seconds:
                        page.keyboard.up(key);key='s' if key=='w' else 'w';page.keyboard.down(key)
            finally:page.keyboard.up(key)
            elapsed=time.monotonic()-initial
            readings=page.evaluate('sceneMonitor.finish()')
            times=readings['times'];path=readings['path'];dt=[b-a for a,b in zip(times,times[1:])]
            distance=sum(math.dist(a[1:],b[1:]) for a,b in zip(path,path[1:]))
            assert elapsed>=seconds and len(dt)>seconds and distance>seconds*.3,(elapsed,len(dt),distance)
            walk={'elapsedSeconds':round(elapsed,3),'frames':len(times),'frameIntervalMs':stats(dt),
                  'frameIntervalSamplesMs':[round(v,2) for v in dt],
                  'sampledDistanceModelMetres':round(distance,2),
                  'positionSamples':[{'tMs':round(t-times[0]),'x':x,'z':z} for t,x,z in path]}
            # A synthetic hidden-state event exercises the application's guard even when
            # headless Chromium keeps all renderer targets visible to its debugger.
            page.keyboard.down('w')
            page.evaluate("""()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});
                document.dispatchEvent(new Event('visibilitychange'));window.hiddenFrameCount=sceneMonitor.state().frames;
                window.dispatchEvent(new Event('resize'));}""")
            page.wait_for_timeout(350)
            hidden=page.evaluate('({before:hiddenFrameCount,after:sceneMonitor.state().frames})')
            assert hidden['before']==hidden['after'],hidden
            page.keyboard.up('w')
            page.evaluate("""()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));}""")
            walk['syntheticHiddenGuard']=hidden
        page.locator('#campus-close').click()
        expect(canvas).to_be_hidden()
        state=page.evaluate('sceneMonitor.state()')
        assert not any(state['objects'].values()) and state['liveSockets']==0,state
        buffer=canvas.evaluate("c=>{const g=c.getContext('webgl');return [g.drawingBufferWidth,g.drawingBufferHeight]}")
        assert buffer==[1,1],buffer
        cycles.append({'entry':cycle+1,'active':active,'closed':state,'closedDrawingBuffer':buffer,
                       'v8UsedAfterCloseBytes':cdp.send('Runtime.getHeapUsage')['usedSize']})
    # A real document exit also delivers a native hidden visibility transition.
    page.evaluate("""()=>{addEventListener('pagehide',()=>{const s=sceneMonitor.state();
        sessionStorage.setItem('lastSceneExit',JSON.stringify(s));},{once:true});
        document.addEventListener('visibilitychange',()=>{if(document.hidden)
          sessionStorage.setItem('lastSceneVisibility',JSON.stringify(sceneMonitor.state()));});}""")
    page.goto(origin+'/monastery/earth?lang=en')
    exit_state=page.evaluate("JSON.parse(sessionStorage.getItem('lastSceneExit'))")
    hidden_state=page.evaluate("JSON.parse(sessionStorage.getItem('lastSceneVisibility'))")
    assert hidden_state and hidden_state['visibility'][-1]['hidden'],hidden_state
    assert exit_state and not any(exit_state['objects'].values()),exit_state
    context.close()
    return {'site':site,'walk':walk,'cycles':cycles,'documentExit':exit_state,'nativeHiddenOnExit':hidden_state}


def closed_buffer(browser,origin,site):
    page=browser.new_page(viewport={'width':390,'height':750},device_scale_factor=1)
    try:
        suffix='/campus' if site=='DG-28' else ''
        page.goto(origin+'/monastery/earth/sites/'+site+suffix+'?lang=en')
        cdp=page.context.new_cdp_session(page)
        canvas=page.locator('#campus-canvas')
        size="c=>{const g=c.getContext('webgl');return [g.drawingBufferWidth,g.drawingBufferHeight]}"
        cycles=[]
        for _ in range(5):
            page.locator('#campus-start').click()
            expect(canvas).to_be_visible()
            active=canvas.evaluate(size)
            page.locator('#campus-close').click()
            expect(canvas).to_be_hidden()
            before=cdp.send('Runtime.getHeapUsage')['usedSize']
            cdp.send('HeapProfiler.collectGarbage')
            cycles.append({'active':active,'closed':canvas.evaluate(size),'closedV8Bytes':before,
                           'afterForcedGcV8Bytes':cdp.send('Runtime.getHeapUsage')['usedSize']})
        return {'site':site,'cycles':cycles}
    finally:page.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('sites',nargs='+')
    parser.add_argument('--buffer-comparison',type=Path,help='Measure five retained drawing buffers and post-GC V8 heaps on the specified source tree')
    parser.add_argument('--seconds',type=int,default=120)
    args=parser.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=args.buffer_comparison or ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                for site in args.sites:
                    record=(closed_buffer(browser,origin,site) if args.buffer_comparison else
                            sample(browser,origin,site,args.seconds))
                    (args.out/(site+'.json')).write_text(json.dumps(record,indent=2)+'\n')
                browser.close()
        finally:server.terminate()
