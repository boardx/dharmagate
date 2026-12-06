"""Exercise in-room GPU loss and recovery with two separate Chromium clients."""
import argparse
import json
import os
from contextlib import ExitStack
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]


def replay(ws,sdk,output,prior):
    with ExitStack() as stack:
        server=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-',sdk],
            stdout=subprocess.PIPE,text=True,cwd=prior or ROOT,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'})
        stack.callback(server.stdout.close)
        stack.callback(server.wait)
        stack.callback(server.terminate)
        origin=json.loads(server.stdout.readline())['origin']
        pw=stack.enter_context(sync_playwright())
        def client(touch):
            options=['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if touch else ['--disable-webgl']
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=options)
            stack.callback(browser.close)
            return browser.new_page(viewport={'width':390 if touch else 900,'height':720},has_touch=touch,is_mobile=touch,reduced_motion='reduce')
        mobile,observer=client(True),client(False)
        snapshots=[]
        observer.on('websocket',lambda ws:ws.on('framereceived',lambda payload:snapshots.append(json.loads(payload))))
        for page,role,name in [(observer,'local test applicant','Cedar'),(mobile,'second applicant','Lotus')]:
            page.goto(origin+'/en/login')
            page.get_by_role('button',name='Sign in as '+role,exact=True).click()
            page.goto(origin+'/development/quiet-hall/rehearsal?lang=en')
            page.locator('#rehearsal-entry').click()
            page.locator('#sample-enter').click()
            page.locator('#room-name').fill(name)
            page.locator('#room-join').click()
            expect(page.locator('#room-peers li').first).to_be_visible()
        def state():
            return next(msg for msg in reversed(snapshots) if msg.get('type')=='state' and len(msg['peers'])==2)
        def observed(mode):
            for _ in range(200):
                observer.wait_for_timeout(100)
                rows=state()['peers']
                if next(p['mode'] for p in rows if p['name']=='Lotus')==mode:return rows
            raise AssertionError('Observer did not receive mode '+mode)
        def enable():
            mobile.locator('#enable').press('Enter')
            expect(mobile.locator('#globe canvas').first).to_be_visible(timeout=75000)
            return observed('3d')
        before=enable()
        def lose(focus):
            mobile.locator('#globe canvas').first.evaluate("""(canvas,focus)=>{
             window.lastLostCanvas=canvas;
             if(focus){canvas.tabIndex=0;canvas.focus();}
             const context=canvas.getContext('webgl2')||canvas.getContext('webgl');
             const extension=context.getExtension('WEBGL_lose_context');
             if(!extension)throw Error('GPU loss extension unavailable');
             extension.loseContext();
            }""",focus)
            mobile.wait_for_function("()=>{const c=window.lastLostCanvas;return !c.isConnected || (c.getContext('webgl2')||c.getContext('webgl')).isContextLost()}")
        lose(True)
        if prior:
            mobile.wait_for_timeout(800)
            assert not mobile.locator('#flat-map').is_visible()
            assert mobile.locator('#enable').inner_text()!='Retry 3D map'
            assert next(p for p in state()['peers'] if p['name']=='Lotus')['mode']=='3d'
            result={'before':'GPU context lost; no 2D fallback or retry; peer still sees 3D'}
        else:
            def flat():
                expect(mobile.locator('#flat-map')).to_be_visible()
                expect(mobile.locator('#globe')).to_be_hidden()
                expect(mobile.locator('#status')).to_contain_text('3D graphics were interrupted')
                expect(mobile.locator('#room-peers li')).to_have_count(2)
                rows=observed('2d')
                assert [(p['id'],p['position']) for p in rows]==[(p['id'],p['position']) for p in before]
                assert 'view=text' in mobile.url
            flat()
            expect(mobile.locator('#enable')).to_be_focused()
            after=enable()
            assert [p['id'] for p in after]==[p['id'] for p in before]
            mobile.evaluate("()=>window.lastLostCanvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))")
            expect(mobile.locator('#globe canvas').first).to_be_visible()
            mobile.locator('#room-name').focus()
            lose(False)
            flat()
            expect(mobile.locator('#room-name')).to_be_focused()
            mobile.locator('#room-leave').tap()
            expect(observer.locator('#room-peers li')).to_have_count(1)
            result={'twoRealGpuLosses':True,'observerModes':['3d','2d','3d','2d'],'sameMemberAndPose':True,
                'roomMembershipKept':True,'canvasFocusReturnedToRetry':True,'unrelatedInputRetainedFocus':True,
                'oldCanvasEventIgnored':True,'manualExitRemovedMember':True,'touchViewport':'390x720',
                'scope':'loopback WebSocket, two Chromium processes, SwiftShader and WebGL disabled'}
        output.write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(result),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--ws',required=True)
    p.add_argument('--sdk',required=True)
    p.add_argument('--output',required=True,type=Path)
    p.add_argument('--prior',type=Path,help='Unmodified application root for the before check')
    replay(**vars(p.parse_args()))
