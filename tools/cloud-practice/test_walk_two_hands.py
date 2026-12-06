"""Drive independent trusted Chromium touch pointers at each public walking entrance."""
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]
SITES={'nalanda':'DG-28/campus?lang=en','emei':'DG-01?lang=en&point=baoguo#first-walk'}
RECORD="""() => {
  const canvas=document.querySelector('#campus-canvas');
  window.pose=()=>['x','z','yaw','pitch'].map(k=>Number(canvas.dataset[k]));
  window.events=[];
  for(const name of ['pointerdown','pointerup','pointercancel','lostpointercapture','touchcancel','blur']){
    document.addEventListener(name,e=>{
      if(!['campus-canvas','touch-walk','touch-look'].includes(e.target.id))return;
      events.push({name,id:e.target.id,pointer:e.pointerId,trusted:e.isTrusted,remaining:[...(e.touches||[])].map(t=>t.target.id),pose:pose()});
    },true);
  }
}"""


class TwoHandWalkTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
            env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
        cls.addClassCleanup(server.wait);cls.addClassCleanup(server.terminate);cls.addClassCleanup(server.stdout.close)
        url=urlsplit(json.loads(server.stdout.readline())['preview']);cls.base='http://'+url.netloc
        driver=sync_playwright().start();cls.addClassCleanup(driver.stop)
        cls.browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--enable-gpu-benchmarking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        cls.addClassCleanup(cls.browser.close)

    def test_independent_release_cancel_capture_and_blur(self):
        for site,path in SITES.items():
            for width,height in [(390,844),(844,390)]:
                for mode in ['release-move','release-look','lost-move','lost-look','blur','cancel-look','cancel-move','system-cancel']:
                    with self.subTest(site=site,width=width,mode=mode):
                        # Single-finger system cancellation can end a synthetic hardware stream
                        # before its other finger receives up. Use a new surface for each stream.
                        page=self.browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
                        try:
                            page.set_default_timeout(6000)
                            page.goto(self.base+'/monastery/earth/sites/'+path)
                            page.locator('#campus-start').tap()
                            page.evaluate(RECORD)
                            self.sequence(page,site,width,mode)
                        finally:page.close()

    def sequence(self,page,site,width,mode):
        canvas=page.locator('#campus-canvas');canvas.focus()
        strip=page.locator('#walk-touch')
        strip.scroll_into_view_if_needed()
        expect(strip).to_be_in_viewport(ratio=1)
        boxes=[page.locator('#touch-'+name).bounding_box() for name in ('walk','look')]
        self.assertTrue(all(box['height']>=44 and box['width']>=44 for box in boxes))
        centers=[(round(b['x']+b['width']/2),round(b['y']+b['height']/2)) for b in boxes]
        page.evaluate('events.length=0')
        before=page.evaluate('pose()')
        if mode=='system-cancel':
            session=page.context.new_cdp_session(page)
            fingers=[{'id':n+1,'x':x,'y':y} for n,(x,y) in enumerate(centers)]
            session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':fingers})
            fingers[0]['y']-=30;fingers[1]['x']+=20;fingers[1]['y']-=10
            session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':fingers})
            page.wait_for_timeout(270)
            session.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
            session.detach()
            expect(page.locator('#walk-touch [data-held]')).to_have_count(0)
            after=page.evaluate('pose()')
            cancels=page.evaluate("events.filter(e=>e.trusted&&e.name==='pointercancel').map(e=>e.id)")
            self.assertEqual(set(cancels),{'touch-look','touch-walk'})
            self.assertGreater(math.dist(before[:2],after[:2]),.13)
            self.assertGreater(after[2]-before[2],.05)
            page.wait_for_timeout(160);self.assertEqual(after,page.evaluate('pose()'))
            print(json.dumps({'site':site,'width':width,'mode':mode,'start':before,'end':after}),flush=True)
            return
        if mode in ('blur','lost-move','lost-look'):
            # Browser focus() / releasePointerCapture() produce actual blur / lostpointercapture.
            page.evaluate("""([mode,start])=>{
              const pad=document.querySelector(mode==='lost-look'?'#touch-look':'#touch-walk');
              pad.addEventListener('pointermove',event=>{
                function interruptAfterMovement(){
                  if(!pad.hasPointerCapture(event.pointerId))return;
                  const [x,z,yaw,pitch]=window.pose();
                  if(Math.hypot(x-start[0],z-start[1])<.16 || yaw-start[2]<.05 || pitch-start[3]<.025){
                    requestAnimationFrame(interruptAfterMovement);
                    return;
                  }
                  if(mode==='blur')document.querySelector('#walk-sensitivity').focus({preventScroll:true});
                  else pad.releasePointerCapture(event.pointerId);
                }
                requestAnimationFrame(interruptAfterMovement);
              },{once:true});
            }""",[mode,before])
        pause={'name':'pause','duration':340}
        fingers=[]
        for i,(x,y) in enumerate(centers):
            moving=i==0
            down={'name':'pointerDown','x':x,'y':y}
            initial={'name':'pointerMove','x':x+(0 if moving else 16),'y':y-(30 if moving else 10)}
            later={'name':'pointerMove','x':x+(0 if moving else 33),'y':y-(32 if moving else 20)}
            up={'name':'pointerUp'}
            ends_here=mode.endswith('move') if moving else mode.endswith('look')
            if mode in ('lost-move','lost-look','blur'):ends_here=False
            early={'name':'pointerCancel'} if mode.startswith('cancel') else up
            actions=[down,initial,pause,early if ends_here else later,pause,{'name':'pause'} if ends_here else up]
            fingers.append({'source':'touch','actions':actions})
        page.evaluate("""fingers=>new Promise(resolve=>chrome.gpuBenchmarking.pointerActionSequence(fingers,resolve))""",fingers)
        page.wait_for_timeout(110)
        after=page.evaluate('pose()')
        events=page.evaluate('events')
        downs=[e for e in events if e['name']=='pointerdown']
        self.assertEqual({e['id'] for e in downs},{'touch-walk','touch-look'})
        self.assertEqual(len({e['pointer'] for e in downs}),2)
        self.assertTrue(all(e['trusted'] for e in events))
        if mode=='blur':
            point=next(e['pose'] for e in events if e['name']=='blur' and e['id']=='campus-canvas')
        elif mode.startswith('lost-'):
            pad='touch-walk' if mode.endswith('move') else 'touch-look'
            point=next(e['pose'] for e in events if e['name']=='lostpointercapture' and e['id']==pad)
        else:
            kind='pointercancel' if mode.startswith('cancel') else 'pointerup'
            role='touch-walk' if mode.endswith('move') else 'touch-look'
            point=next(e['pose'] for e in events if e['name']==kind and e['id']==role)
        self.assertGreater(math.dist(before[:2],point[:2]),.13)
        self.assertGreater(point[2]-before[2],.05)
        self.assertGreater(point[3]-before[3],.025)
        if mode.endswith('move') or mode=='blur':
            self.assertLess(math.dist(after[:2],point[:2]),.055)
        else:self.assertGreater(math.dist(after[:2],point[:2]),.23)
        if mode.endswith('look') or mode=='blur':
            self.assertAlmostEqual(after[2],point[2],places=2)
            self.assertAlmostEqual(after[3],point[3],places=2)
        elif mode!='cancel-move':self.assertGreater(after[2]-point[2],.05)
        if mode.startswith('cancel'):
            # Chromium's single-finger cancel ends this synthetic action batch before the
            # survivor's queued up. Its trusted touchcancel still lists the surviving contact.
            role='touch-walk' if mode.endswith('look') else 'touch-look'
            native=next(e for e in events if e['name']=='touchcancel')
            self.assertEqual(native['remaining'],[role])
            self.assertFalse(any(e['name']=='pointerup' and e['id']==role for e in events))
            self.assertEqual(page.evaluate("Array.from(document.querySelectorAll('#walk-touch [data-held]'),p=>p.id)"),[role])
            page.locator('#walk-sensitivity').focus()
            after=page.evaluate('pose()')
        expect(page.locator('#walk-touch [data-held]')).to_have_count(0)
        page.wait_for_timeout(160)
        self.assertEqual(page.evaluate('pose()'),after)
        print(json.dumps({'site':site,'width':width,'mode':mode,'start':before,'release':point,'end':after}),flush=True)


if __name__=='__main__':unittest.main()
