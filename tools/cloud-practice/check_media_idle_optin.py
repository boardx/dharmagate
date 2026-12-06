"""An already-open idle tab should offer a newer bookmark when opting in."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_media_resume_tabs import open_recording, play_and_pause

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--before',action='store_true')
args=parser.parse_args()
root=Path(__file__).resolve().parents[2]
server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,
                        text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
try:
    origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for device in ['Desktop Chrome','Pixel 7']:
            ctx=browser.new_context(**pw.devices[device])
            idle,active=ctx.new_page(),ctx.new_page()
            open_recording(idle,origin)
            open_recording(active,origin)
            active.locator('#remember').check()
            previous=play_and_pause(active,device,.65)
            idle.bring_to_front()
            expect(idle.locator('#remember')).not_to_be_checked()
            idle.locator('#remember').check()
            value=idle.locator('audio').evaluate("p=>Number(localStorage.getItem('dharmagate.media.position.'+p.dataset.media+'.'+p.dataset.digest))")
            resume=idle.locator('#resume')
            if args.before:
                assert value==0
                expect(resume).to_be_hidden()
            else:
                assert abs(value-previous)<.002,(value,previous)
                expect(resume).to_be_visible()
                assert idle.locator('audio').evaluate('p=>p.paused&&p.currentTime===0')
                resume.click()
                restored=idle.locator('audio').evaluate('p=>p.currentTime')
                assert abs(restored-previous)<.002
            print(json.dumps({'device':device,'saved':previous,'afterOptIn':value,
                              'restored':None if args.before else restored}),flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
