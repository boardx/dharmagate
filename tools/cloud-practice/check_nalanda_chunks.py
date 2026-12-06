"""Track actual GL object creation, draws and deletion on the local campus route."""
import json
import os
import shutil
import subprocess
import time
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import Course
from check_walk_motion import ROOT


PROBE = """() => {
 const proto=WebGLRenderingContext.prototype, ids=new WeakMap();
 const live={Buffer:new Set(),Texture:new Set(),Program:new Set()};
 let id=0,draws=[],deleted=[];
 for(const kind of Object.keys(live)){
   const create=proto['create'+kind],drop=proto['delete'+kind];
   proto['create'+kind]=function(){
     if(kind==='Texture'&&window.failNextChunkTexture){window.failNextChunkTexture=false;return null;}
     const obj=create.call(this);if(obj){ids.set(obj,++id);live[kind].add(id);}return obj;
   };
   proto['delete'+kind]=function(obj){
     if(obj){const key=ids.get(obj);if(live[kind].delete(key))deleted.push(key);}
     return drop.call(this,obj);
   };
 }
 const sizes={},upload=proto.texImage2D;
 proto.texImage2D=function(...args){
   sizes[ids.get(this.getParameter(this.TEXTURE_BINDING_2D))]=args[3];
   return upload.apply(this,args);
 };
 const draw=proto.drawArrays,clear=proto.clear;
 proto.clear=function(mask){draws=[];return clear.call(this,mask);};
 proto.drawArrays=function(mode,start,count){
   const texture=ids.get(this.getParameter(this.TEXTURE_BINDING_2D));
   draws.push({buffer:ids.get(this.getParameter(this.ARRAY_BUFFER_BINDING)),texture,width:sizes[texture],vertices:count});
   return draw.call(this,mode,start,count);
 };
 const timers=new Set(),intervals=new Set(),frames=new Set(),owned=()=>new Error().stack.includes('/campus/walk.js');
 for(const [name,cancel,set,repeat] of [['setTimeout','clearTimeout',timers,false],['setInterval','clearInterval',intervals,true],
    ['requestAnimationFrame','cancelAnimationFrame',frames,false]]){
   const schedule=window[name].bind(window),stop=window[cancel].bind(window);
   window[name]=(fn,...args)=>{
     if(!owned())return schedule(fn,...args);
     const key=schedule((...values)=>{if(!repeat)set.delete(key);return fn(...values);},...args);
     set.add(key);return key;
   };
   window[cancel]=key=>{set.delete(key);return stop(key);};
 }
 window.glAudit=()=>({draws,live:Object.fromEntries(Object.entries(live).map(([key,set])=>[key,[...set]])),deleted,
   pending:[timers.size,intervals.size,frames.size]});
}"""


def run(browser,origin):
    page=browser.new_page(viewport={'width':390,'height':844})
    page.add_init_script(script='('+PROBE+')()')
    page.goto(origin+'/monastery/earth/sites/DG-28/campus?lang=en')
    page.locator('#campus-start').click()
    canvas=page.locator('#campus-canvas')
    def pose():
        return canvas.evaluate("c=>[+c.dataset.x,+c.dataset.z,+c.dataset.ground,c.dataset.obstruction]")
    seats=page.locator('#walk-seat-action').count()
    output=[]
    def sample(name):
        expect(page.locator('#campus-stream-state')).to_be_hidden(timeout=20000)
        result=page.evaluate('window.glAudit()')
        active=result['live']
        assert len(active['Buffer'])==3+seats and len(active['Texture'])==4+seats and len(active['Program'])==1,result
        assert len(result['draws'])==3+seats and all(d['buffer'] in active['Buffer'] and d['texture'] in active['Texture'] for d in result['draws']),result
        assert result['pending'][:2]==[0,seats],result
        output.append({'step':name,'pose':pose(),'draws':result['draws'],'liveCounts':list(map(len,active.values())),
                       'sceneTimeoutsAndIntervals':result['pending'][:2]})
        return result
    def released(previous,current,index):
        asset=previous['draws'][index]
        assert all(asset[k] in current['deleted'] for k in ['buffer','texture']),(asset,current)
    def empty(result):
        assert all(not values for values in result['live'].values()) and result['pending']==[0,0,0],result
    start=sample('south entrance')
    for i in range(3):
        page.locator('#visit-next' if i==0 else '#visit-prev').click()
        expect(canvas).to_have_attribute('data-stop','temple-3')
        close_m9=sample('main path '+str(i))
        released(start,close_m9,2)
        for _ in range(3):page.locator('#visit-next').click()
        expect(canvas).to_have_attribute('data-stop','cell')
        cell=sample('M9 cell '+str(i))
        released(close_m9,cell,1)
        for index,high,low in [(1,start,cell),(2,cell,start)]:
            assert high['draws'][index]['vertices']>low['draws'][index]['vertices']
            assert [high['draws'][index]['width'],low['draws'][index]['width']]==[128,1]
        for _ in range(3):page.locator('#visit-prev').click()
        back=sample('Temple 3 '+str(i));released(cell,back,1)
        canvas.focus()
        page.keyboard.down('s')
        # This probe checks resource ownership at the path boundary. Frame timing is measured separately.
        deadline=time.monotonic()+45
        try:
            while pose()[1]<12:
                if time.monotonic()>deadline:raise AssertionError(pose())
                page.wait_for_timeout(35)
        finally:page.keyboard.up('s')
        canvas.blur()
        start=sample('south path '+str(i));released(back,start,2)
        page.locator('#campus-close').click()
        expect(canvas).to_be_hidden()
        result=page.evaluate('window.glAudit()')
        empty(result)
        output.append({'step':'closed '+str(i),'live':result['live'],'pending':result['pending']})
        page.locator('#campus-start').click()
        start=sample('resumed '+str(i))
    # Simulate a one-shot driver allocation failure during a far-to-near change.
    page.evaluate('window.failNextChunkTexture=true')
    page.locator('#visit-prev').click()
    expect(canvas).to_be_visible()
    retry=page.locator('#campus-stream-state button')
    expect(retry).to_be_visible()
    before_retry=pose()
    prior=page.evaluate('window.glAudit()')
    assert [len(prior['live'][kind]) for kind in ['Buffer','Texture','Program']]==[3+seats,4+seats,1],prior
    retry.click()
    sample('recovered locally after texture allocation failure')
    assert pose()==before_retry
    # Register after the scene's own pagehide cleanup so the read observes the final live set.
    page.evaluate("""()=>addEventListener('pagehide',()=>sessionStorage.setItem('lastCampusGL',JSON.stringify(window.glAudit())),{once:true})""")
    page.locator('a[data-directory-return]').click()
    last=page.evaluate("JSON.parse(sessionStorage.getItem('lastCampusGL'))")
    empty(last)
    output.append({'step':'left campus','live':last['live'],'pending':last['pending']})
    page.close()
    # At each outdoor edge, both the near detail and the far silhouette leave GPU memory.
    class ProbedBrowser:
        def new_page(self,**options):
            page=browser.new_page(**options)
            page.add_init_script(script='('+PROBE+')()')
            return page
    edges=Course(ProbedBrowser(),origin+'/monastery/earth/sites/DG-28/campus?lang=en')
    try:
        for index,id_,target_z,target_x in [(2,'m9',12.9,-7.55),(1,'temple-3',-11.6,13.8)]:
            edges.to('x',0);edges.to('z',12)
            before=edges.page.evaluate('window.glAudit()')
            edges.to('z',target_z);edges.to('x',target_x)
            off=edges.page.evaluate('window.glAudit()')
            assert [len(off['live'][kind]) for kind in ['Buffer','Texture','Program']]==[2+seats,3+seats,1],off
            released(before,off,index)
            output.append({'step':'outside '+id_,'pose':edges.pose(),'live':off['live'],'draws':off['draws']})
            edges.to('x',0);edges.to('z',12)
            restored=edges.page.evaluate('window.glAudit()')
            assert len(restored['draws'])==3+seats
            output.append({'step':'re-entered '+id_,'pose':edges.pose(),'draws':restored['draws']})
    finally:edges.page.close()
    return output


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps({'item':'EARTH-23.06','runtime':'Local Chromium / SwiftShader',
                    'drawOrder':['grounds','temple-3','m9'],'cycles':run(browser,origin)},indent=2))
                browser.close()
        finally:server.terminate()
