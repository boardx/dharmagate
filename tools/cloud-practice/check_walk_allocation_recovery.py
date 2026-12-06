"""Check partial WebGL setup, manual recovery and low-quality landmarks across three real scenes."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]
PROBE="""(() => {
 const gl=WebGLRenderingContext.prototype,counts={};
 let fault='';
 for(const type of ['Program','Shader','Buffer','Texture']){
   const made=gl['create'+type],deleted=gl['delete'+type];
   const live=new Set();counts[type]=live;
   gl['create'+type]=function(...args){
     if(this.canvas.id==='campus-canvas' && fault==='no-program' && type==='Program'){fault='';return null;}
     const item=made.apply(this,args);
     if(this.canvas.id==='campus-canvas'&&item)live.add(item);
     return item;
   };
   gl['delete'+type]=function(item){live.delete(item);return deleted.call(this,item);};
 }
 const compile=gl.compileShader;
 gl.compileShader=function(shader){
   if(this.canvas.id==='campus-canvas'&&fault==='compile-interruption'){fault='';throw Error('injected compiler interruption');}
   return compile.call(this,shader);
 };
 window.walkAlloc={fail(mode){fault=mode},state(){return Object.fromEntries(Object.entries(counts).map(([type,set])=>[type,set.size]));}};
})();"""


def replay(root,output,before):
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                context=browser.new_context(viewport={'width':390,'height':750},has_touch=True,is_mobile=True,reduced_motion='reduce')
                context.add_init_script(PROBE)
                page=context.new_page()
                results=[]
                for site in ['DG-52','DG-57','DG-59']:
                    if not results:page.goto(origin+'/monastery/earth?lang=en')
                    page.locator('#'+site+' [data-site-primary]').tap()
                    page.wait_for_url(lambda url:urlsplit(url).path.endswith('/'+site))
                    start=page.locator('#campus-start');canvas=page.locator('#campus-canvas')
                    expect(start).to_be_visible()
                    site_data={'site':site,'failures':{}}
                    for failure in ['no-program','compile-interruption']:
                        page.evaluate('mode=>walkAlloc.fail(mode)',failure)
                        start.tap()
                        expect(start).to_have_text('Retry 3D walk')
                        expect(canvas).to_be_hidden()
                        snapshot=page.evaluate('walkAlloc.state()')
                        site_data['failures'][failure]=snapshot
                        if not before:assert not any(snapshot.values()),(site,failure,snapshot)
                    if before:
                        assert site_data['failures']['compile-interruption']['Shader']>0
                        results.append(site_data);break
                    start.tap()
                    expect(canvas).to_be_visible()
                    page.locator('#campus-quality').select_option('low')
                    page.locator('#visit-next').tap()
                    expect(canvas).to_have_attribute('data-stop','visit-0')
                    site_data['landmark']=page.locator('#stop-visit-0 a').inner_text()
                    site_data['active']=page.evaluate('walkAlloc.state()')
                    assert site_data['active']['Program']==1 and site_data['active']['Buffer']>0 and site_data['active']['Texture']>0
                    page.locator('#campus-close').tap()
                    expect(canvas).to_be_hidden()
                    site_data['closed']=page.evaluate('walkAlloc.state()')
                    assert not any(site_data['closed'].values())
                    assert canvas.evaluate('c=>[c.width,c.height]')==[1,1]
                    page.locator('nav a[href^="/monastery/earth?"]').first.tap()
                    expect(page.locator('#'+site+' [data-site-primary]')).to_have_attribute('aria-current','location')
                    results.append(site_data)
                browser.close()
            output.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
            print(json.dumps(results,ensure_ascii=False),flush=True)
        finally:server.terminate()

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('output',type=Path)
    p.add_argument('--prior',type=Path)
    args=p.parse_args()
    replay(args.prior or ROOT,args.output,bool(args.prior))
