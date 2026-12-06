"""Compare every walking frame with upward-facing triangles actually submitted to WebGL."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]
PROBE=Path(__file__).with_name('walk_mesh_probe.js').read_text() + """
(() => {
 window.groundFrames=[];
 window.onWalkRenderFrame=function(gl,program,v){
   const camera=gl.getUniform(program,gl.getUniformLocation(program,'camera'));
   const eye=gl.getUniform(program,gl.getUniformLocation(program,'eye'));
   const [x,z]=camera;
   let support=-Infinity;
   for(let i=0;i<v.length;i+=18){
     const ax=v[i],ay=v[i+1],az=v[i+2],bx=v[i+6],by=v[i+7],bz=v[i+8],cx=v[i+12],cy=v[i+13],cz=v[i+14];
     const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
     if(det>=-1e-6)continue;
     const b=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det,c=((bx-ax)*(z-az)-(bz-az)*(x-ax))/det;
     if(b<-.000001||c<-.000001||b+c>1.000001)continue;
     const height=ay+(by-ay)*b+(cy-ay)*c;
     if(height<eye)support=Math.max(support,height);
   }
   groundFrames.push({x,z,eye,support:Number.isFinite(support)?support:null});
 };
})();"""


class WalkGroundTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        preview=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
            env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
        cls.addClassCleanup(preview.wait);cls.addClassCleanup(preview.terminate);cls.addClassCleanup(preview.stdout.close)
        address=urlsplit(json.loads(preview.stdout.readline())['preview'])
        cls.base='http://'+address.netloc
        driver=sync_playwright().start();cls.addClassCleanup(driver.stop)
        cls.browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        cls.addClassCleanup(cls.browser.close)

    def exercise(self,site,legs):
        for run in range(1,6):
            page=self.browser.new_page(viewport={'width':390,'height':844})
            try:
                page.add_init_script(script=PROBE)
                page.goto(self.base+'/monastery/earth/sites/'+site)
                page.locator('#campus-start').click()
                canvas=page.locator('#campus-canvas')
                legs_report=[]
                for key,axis,target,stop in legs:
                    sign=1 if key in ('ArrowRight','ArrowDown') else -1
                    first=page.evaluate('groundFrames.length')
                    page.keyboard.down(key)
                    try:
                        deadline=time.monotonic()+18
                        while (float(canvas.get_attribute('data-'+axis))-target)*sign<0:
                            if time.monotonic()>deadline:self.fail(f'{site} #{run} stalled at {axis}={canvas.get_attribute("data-"+axis)}')
                            page.wait_for_timeout(25)
                    finally:page.keyboard.up(key)
                    # Keep the braking frames with the leg that generated them.
                    # Otherwise a turn can count the previous leg's coast as rollback.
                    page.evaluate("""() => new Promise(resolve => {
                      let count=groundFrames.length, idle=0;
                      function sample() {
                        const latest=groundFrames.length;
                        idle=latest===count ? idle+1 : 0;
                        count=latest;
                        if(idle===2)resolve(); else requestAnimationFrame(sample);
                      }
                      requestAnimationFrame(sample);
                    })""")
                    expect(canvas).to_have_attribute('data-stop',stop)
                    frames=page.evaluate('(i)=>groundFrames.slice(i)',first)
                    self.assertTrue(frames)
                    self.assertTrue(all(f['support'] is not None for f in frames),'No visible ground triangle')
                    offsets=[abs(f['eye']-f['support']-1.50) for f in frames]
                    rise=max([abs(a['support']-b['support']) for a,b in zip(frames,frames[1:])] or [0])
                    reverse=max([max(0,(a[axis]-b[axis])*sign) for a,b in zip(frames,frames[1:])] or [0])
                    self.assertLess(max(offsets),.00001)
                    self.assertLessEqual(rise,.22)
                    self.assertLess(reverse,.02)
                    legs_report.append({'stop':stop,'xz':[round(frames[-1]['x'],2),round(frames[-1]['z'],2)],
                        'support_range':[round(min(f['support'] for f in frames),3),round(max(f['support'] for f in frames),3)],
                        'last_eye':round(frames[-1]['eye'],3),'max_frame_rise':round(rise,3),
                        'max_eye_error':round(max(offsets),6),'reverse':round(reverse,3),'frames':len(frames)})
                all_ground=page.evaluate('groundFrames.map(f=>f.support)')
                if 'campus' in site:
                    for tread in [.06,.115,.17,.25,.16]:
                        self.assertTrue(any(abs(g-tread)<.001 for g in all_ground),f'Missed tread {tread}')
                else:
                    self.assertGreater(len({round(g,3) for g in all_ground if .05<g<.9}),20)
                    self.assertAlmostEqual(max(all_ground),.96,places=3)
                print(json.dumps({'site':site,'run':run,'legs':legs_report}),flush=True)
            finally:page.close()

    def test_nalanda_gallery_to_cell(self):
        self.exercise('DG-28/campus?lang=en',[
            ('ArrowUp','z',2.1,'path'),('ArrowRight','x',4,'m9-court'),
            ('ArrowUp','z',-.9,'gallery'),('ArrowRight','x',11.25,'cell'),('ArrowLeft','x',7,'gallery')])

    def test_emei_slope(self):
        self.exercise('DG-01?lang=en&point=wannian',[
            ('ArrowUp','z',-3.5,'visit-1'),('ArrowDown','z',6.2,'visit-0')])


if __name__=='__main__':unittest.main()
