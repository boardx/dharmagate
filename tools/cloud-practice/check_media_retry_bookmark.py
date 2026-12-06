"""Reopen a real bookmark when the initial media load fails; then retry."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--before',action='store_true')
args=parser.parse_args()
server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=Path(__file__).resolve().parents[2],
                        stdout=subprocess.PIPE,text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
try:
    origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for device in ['Desktop Chrome','Pixel 7']:
            ctx=browser.new_context(**pw.devices[device])
            page=ctx.new_page()
            page.goto(origin+'/practice/media')
            def open_audio():
                page.locator('a[href$="/recorded-bowl-struck"]').click()
                page.wait_for_url('**/recorded-bowl-struck')
            def wait(expression):
                deadline=time.monotonic()+10
                while time.monotonic()<deadline:
                    if page.evaluate(expression):return
                    page.wait_for_timeout(50)
                raise AssertionError(expression)
            open_audio()
            audio=page.locator('audio')
            wait('player.readyState>=2')
            page.locator('#remember').check()
            activate=audio.tap if device=='Pixel 7' else audio.click
            activate(position={'x':20,'y':25})
            wait('!player.paused&&player.currentTime>1.5')
            activate(position={'x':20,'y':25})
            wait('player.paused')
            key=audio.evaluate("p=>'dharmagate.media.position.'+p.dataset.media+'.'+p.dataset.digest")
            saved=float(page.evaluate('k=>localStorage.getItem(k)',key))
            assert saved>1
            page.locator('a[href="/practice/media"]').click()
            page.wait_for_url('**/practice/media')
            ctx.route('**/practice/audio/*.mp3',lambda route:route.abort('failed'))
            open_audio()
            expect(page.locator('#retry-media')).to_be_visible()
            ctx.unroute('**/practice/audio/*.mp3')
            page.locator('#retry-media').click()
            wait('player.readyState>=2')
            if args.before:
                wait('!player.paused&&player.currentTime>.10')
                activate(position={'x':20,'y':25})
                wait('player.paused')
                after=float(page.evaluate('k=>localStorage.getItem(k)',key))
                assert after<saved-.4,(after,saved)
                result={'overwrittenWith':after}
            else:
                resume=page.locator('#resume')
                expect(resume).to_be_visible()
                assert audio.evaluate('p=>p.paused&&p.currentTime===0')
                assert float(page.evaluate('k=>localStorage.getItem(k)',key))==saved
                resume.click()
                wait('player.paused&&!player.seeking&&player.currentTime>1')
                recovered=audio.evaluate('p=>p.currentTime')
                assert abs(recovered-saved)<.03
                result={'resumedByChoice':recovered}
            print(json.dumps({'device':device,'saved':saved,**result}),flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
