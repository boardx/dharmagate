"""Close and resume low-quality Earth walks while their first seat-status request is stalled."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
PROBE="""(() => {
 const native=window.fetch.bind(window);
 window.pollAudit={reads:0,aborts:0};
 window.fetch=(url,init={})=>{
  if(String(url).includes('/walk-seats/')&&(!init.method||init.method==='GET')){
   pollAudit.reads++;
   init.signal?.addEventListener('abort',()=>pollAudit.aborts++,{once:true});
  }
  return native(url,init);
 };
})()"""

class SeatPollLifetime(unittest.TestCase):
    def test_delayed_status(self):
        server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,
                   stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
        self.addCleanup(server.stdout.close);self.addCleanup(server.wait);self.addCleanup(server.terminate)
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        pw=self.enterContext(sync_playwright())
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        self.addCleanup(browser.close)
        results=[]
        for site in ['DG-01','DG-28']:
            page=browser.new_page(viewport={'width':390,'height':750},reduced_motion='reduce')
            page.add_init_script(PROBE)
            intercepted=[]
            def delay_first(route):
                if route.request.method=='GET' and not intercepted:intercepted.append(route)
                else:route.continue_()
            page.route('**/walk-seats/**',delay_first)
            target='/monastery/earth/sites/'+('DG-01?lang=en&point=baoguo#first-walk' if site=='DG-01' else 'DG-28/campus?lang=en')
            page.goto(origin+target)
            page.locator('#campus-start').click()
            page.locator('#campus-quality').select_option('low')
            page.wait_for_function('pollAudit.reads===1')
            canvas=page.locator('#campus-canvas')
            samples=[]
            for _ in range(3):
                page.locator('#campus-close').click()
                expect(canvas).to_be_hidden()
                self.assertEqual(canvas.evaluate('c=>[c.width,c.height]'),[1,1])
                page.locator('#campus-start').click()
                expect(canvas).to_be_visible()
                self.assertEqual(page.locator('#campus-quality').input_value(),'low')
                samples.append(page.evaluate('({...pollAudit})'))
                self.assertGreaterEqual(samples[-1]['reads'],len(samples)+1,samples)
                self.assertGreaterEqual(samples[-1]['aborts'],1,samples)
            expect(page.locator('fieldset').filter(has=page.locator('#walk-seat-action'))).to_contain_text('Follow the entrance path')
            intercepted[0].abort('aborted')
            results.append({'site':site,'cycles':samples,'quality':'low','closedDrawingBuffer':[1,1]})
            page.close()
        print(json.dumps({'browser':browser.version,'realWebGL':'Chromium SwiftShader','sites':results}),flush=True)

if __name__=='__main__':unittest.main()
