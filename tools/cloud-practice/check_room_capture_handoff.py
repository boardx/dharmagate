"""Exercise a microphone disappearing as permission returns, then retry in the same room."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import expect,sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--before',action='store_true')
args=parser.parse_args()
root=Path(__file__).resolve().parents[2]
server=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],
                        cwd=root,stdout=subprocess.PIPE,text=True,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'})
try:
    cfg=json.loads(server.stdout.readline())
    origin=cfg['origin']
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl','--use-fake-device-for-media-stream'])
        ctx=browser.new_context(permissions=['microphone'])
        page=ctx.new_page()
        # Chromium creates real tracks on both gestures. End the first one at the
        # handoff boundary to model a device disappearing before listeners attach.
        page.add_init_script("""(()=>{
          const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          window.captures=[];
          navigator.mediaDevices.getUserMedia=async options=>{
            const stream=await capture(options),track=stream.getAudioTracks()[0];
            if(!captures.length)track.stop();
            captures.push(track);return stream;
          };
        })()""")
        page.goto(origin+'/en/login')
        page.get_by_role('button',name='Sign in as local test applicant',exact=True).click()
        page.goto(origin+'/monastery/earth/sites/DG-01/room/huazang?lang=en')
        page.locator('#room-name').fill('Visitor')
        assert page.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+cfg['hostTicket']}).status==204
        page.locator('#room-join').click()
        expect(page.locator('#room-peers li').first).to_be_visible()
        panel=page.locator('#room-voice')
        enable=panel.get_by_role('button',name='启用麦克风',exact=True)
        toggle=panel.get_by_role('button',name='解除静音',exact=True)
        enable.click()
        page.wait_for_function("captures[0]?.readyState==='ended'")
        if args.before:
            expect(enable).to_be_disabled();expect(toggle).to_be_enabled()
        else:
            expect(enable).to_be_enabled();expect(toggle).to_be_disabled()
            panel.get_by_role('button',name='开始收听（不开麦）').click()
            assert page.evaluate('captures.length')==1
            page.locator('#avatar-wave').click()
            expect(page.locator('#room-peers')).to_contain_text('waving')
            enable.click()
            expect(toggle).to_be_enabled()
            assert page.evaluate("captures[1].readyState==='live'&&!captures[1].enabled")
            page.locator('#room-leave').click()
            assert page.evaluate("captures.every(t=>t.readyState==='ended')")
        print(json.dumps({'firstTrack':'ended','retryAvailable':not args.before,'firstUnmuteAvailable':args.before,
                          'stayedInRoomAndWaved':not args.before,'allowListenWithoutCapture':not args.before,
                          'retryAndLeaveVerified':not args.before}))
        browser.close()
finally:
    server.terminate()
    server.wait()
