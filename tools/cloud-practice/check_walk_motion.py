"""Compare the same real walk and input at controlled 30/60 Hz animation timestamps."""
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
SITES={'Nalanda':'/monastery/earth/sites/DG-28/campus?lang=en',
       'Emei foothill':'/monastery/earth/sites/DG-01?lang=en&point=baoguo#first-walk'}

# Only the scene's frame scheduler is replaced. Keyboard input, collisions,
# acceleration, rendering, geometry and the canvas coordinates use the application.
CLOCK="""(clockMode=false) => {
  const followNativeInput=clockMode===true;
  const queue=new Map();
  let id=0,now=performance.now();
  if(clockMode==='fixedInput'){
    // Events and callbacks must use one clock when measuring exact simulated seconds.
    Object.defineProperty(performance,'now',{value:()=>now,configurable:true});
    for(const type of ['keydown','pointerdown','pointermove']){
      document.addEventListener(type,e=>Object.defineProperty(e,'timeStamp',{value:now}),true);
    }
  }
  window.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};
  window.cancelAnimationFrame=key=>queue.delete(key);
  window.stepWalkFrame=delta=>{
    now=followNativeInput ? Math.max(now+delta,performance.now()) : now+delta;
    const batch=[...queue.values()];queue.clear();
    for(const callback of batch)callback(now);
    return batch.length;
  };
}"""


def frames(page, count, delta):
    return page.evaluate('([n,d])=>{let calls=0;for(let i=0;i<n;i++)calls+=stepWalkFrame(d);return calls;}',[count,delta])


def position(canvas):
    return canvas.evaluate("c => [Number(c.dataset.x),Number(c.dataset.z)]")


def controlled_walk(browser, url, fps):
    page=browser.new_page(viewport={'width':390,'height':844})
    try:
        page.goto(url)
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        renderer=canvas.evaluate("""c=>{const gl=c.getContext('webgl');
          return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);}""")
        assert 'SwiftShader' in renderer
        # Let the initial resize and start draw run on the native page clock.
        page.wait_for_timeout(140)
        page.evaluate(CLOCK,'fixedInput')
        start=position(canvas)
        page.keyboard.down('w')
        assert frames(page,1,0)==1
        tenth=fps//10
        assert frames(page,tenth,1000/fps)==tenth
        first_tenth=math.dist(start,position(canvas))
        assert frames(page,tenth,1000/fps)==tenth
        first_fifth=math.dist(start,position(canvas))
        assert 0.05<first_tenth<0.08 and 0.23<first_fifth<0.28
        remaining=fps*10-2*tenth
        assert frames(page,remaining,1000/fps)==remaining
        end=position(canvas)
        page.keyboard.up('w')
        settling_frames=frames(page,fps,1000/fps)
        stopped=position(canvas)
        assert frames(page,fps*2,1000/fps)==0
        assert position(canvas)==stopped
        run=math.dist(start,end)
        coast=math.dist(end,stopped)
        assert 23<run<23.4 and 0.12<coast<0.18,(start,end,stopped)
        before_yaw=float(canvas.get_attribute('data-yaw'))
        page.keyboard.down('e')
        frames(page,1,0);frames(page,fps,1000/fps)
        page.keyboard.up('e')
        turned=round(float(canvas.get_attribute('data-yaw'))-before_yaw,3)
        assert abs(turned-1.6)<.012 and position(canvas)==stopped
        return {'distanceAfter100ms':round(first_tenth,4),'distanceAfter200ms':round(first_fifth,4),
                'keyboardYawRadiansInOneSecond':turned,'fps':fps,'simulatedSeconds':10,'frames':fps*10,'start':start,'end':end,
                'distance':round(run,4),'stopped':stopped,'coast':round(coast,4),
                'framesToRest':settling_frames,'stationarySecondsChecked':2,'renderer':renderer}
    finally:page.close()


def delayed_input(browser,url):
    """Hold a real key event in the main thread, then observe movement before a later frame."""
    page=browser.new_page(viewport={'width':390,'height':844})
    try:
        page.goto(url)
        canvas=page.locator('#campus-canvas')
        page.locator('#campus-start').click()
        expect(canvas).to_have_attribute('data-z','12.00')
        page.wait_for_timeout(200)
        canvas.focus()
        page.evaluate("""() => {
          const canvas=document.querySelector('#campus-canvas');
          let pending,input;
          window.requestAnimationFrame=callback=>{pending=callback;return 1;};
          window.replayEarlierFrame=offset=>{
            const callback=pending;pending=null;
            callback(input+offset);
            return Number(canvas.dataset.z);
          };
          document.addEventListener('keydown',event=>{
            input=event.timeStamp;
            const end=performance.now()+48;
            while(performance.now()<end){}
          },{once:true,capture:true});
          window.addEventListener('keydown',()=>{
            window.queuedWalkPose=Number(canvas.dataset.z);
          },{once:true});
        }""")
        page.keyboard.down('w')
        z=page.evaluate('queuedWalkPose')
        earlier=[page.evaluate('offset=>replayEarlierFrame(offset)',offset) for offset in (1,32)]
        page.keyboard.up('w')
        assert earlier==[z,z],(earlier,z)
        # The ordinary integrator caps the first step at 60ms with 13m/s² acceleration.
        assert 11.97<=z<12,z
        return {'startZ':12,'dispatchEndZ':z,'earlierFrames':earlier}
    finally:page.close()


def input_checks(browser,url):
    page=browser.new_page(viewport={'width':650,'height':620},has_touch=True)
    try:
        page.goto(url)
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        sensitivity=page.locator('#walk-sensitivity')
        def angle():return float(canvas.get_attribute('data-yaw'))
        turns={}
        for name in ['Low','Standard','High']:
            sensitivity.select_option(label=name)
            canvas.scroll_into_view_if_needed()
            r=canvas.bounding_box()
            x=r['x']+r['width']/2;y=r['y']+r['height']/2
            before=angle()
            page.mouse.move(x,y);page.mouse.down()
            page.mouse.move(x+50,y-10,steps=5)
            page.mouse.up()
            page.wait_for_timeout(100)
            turns[name]=round(angle()-before,3)
            assert abs(turns[name]-{'Low':.15,'Standard':.30,'High':.45}[name])<.012
        assert float(canvas.get_attribute('data-pitch'))>0.1
        # Drag capture is cancelled by blur, even if the physical button remains down.
        page.mouse.move(x,y);page.mouse.down()
        sensitivity.focus();old=angle()
        page.mouse.move(x+55,y,steps=4);page.mouse.up()
        page.wait_for_timeout(60)
        assert angle()==old
        canvas.focus()
        page.keyboard.down('e')
        try:
            page.wait_for_function("angle=>Number(document.querySelector('#campus-canvas').dataset.yaw)>angle",
                                   arg=old+.08,timeout=3000)
        finally:page.keyboard.up('e')
        start=position(canvas)
        canvas.focus();page.keyboard.down('w')
        expect(canvas).not_to_have_attribute('data-z',f'{start[1]:.2f}')
        sensitivity.focus();frozen=position(canvas)
        page.wait_for_timeout(180)
        assert position(canvas)==frozen
        # The physical key is still down when focus returns. The browser marks
        # this second keydown as a repeat, until a real release and new press.
        canvas.focus();page.keyboard.down('w');page.wait_for_timeout(200)
        page.keyboard.up('w')
        assert position(canvas)==frozen
        session=page.context.new_cdp_session(page)
        button=page.locator('[data-action=forward]')
        button.scroll_into_view_if_needed();rect=button.bounding_box()
        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':rect['x']+rect['width']/2,'y':rect['y']+rect['height']/2}]})
        expect(canvas).not_to_have_attribute('data-z',f'{frozen[1]:.2f}')
        session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        page.wait_for_timeout(280);stopped=position(canvas)
        page.wait_for_timeout(200);assert position(canvas)==stopped
        return {'mouseRadiansPer50CssPixels':turns,'blurClearedDragAndMovement':True,
                'repeatAfterRefocusStayedStill':True,'nativeClockKeyboardAndTouch':True}
    finally:page.close()


def main():
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,
        text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
    try:
        address=urlsplit(json.loads(server.stdout.readline())['preview'])
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                result={}
                for site,path in SITES.items():
                    url='http://'+address.netloc+path
                    low,high=[controlled_walk(browser,url,fps) for fps in (30,60)]
                    difference=abs(high['distance']-low['distance'])/high['distance']*100
                    assert difference<=5,difference
                    result[site]={'samples':[low,high],'differencePercent':round(difference,4),
                                  'inputs':input_checks(browser,url),'delayedNativeInput':delayed_input(browser,url)}
                print(json.dumps(result,indent=2))
            finally:browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':main()
