"""Confirm the remember switch survives unavailable metadata and can be cleared."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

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
            ctx.route('**/practice/audio/*.mp3',lambda route:route.abort('failed'))
            page=ctx.new_page()
            page.goto(origin+'/practice/media')
            def open_audio():
                link=page.locator('a[href$="/recorded-bowl-struck"]')
                link.tap() if device=='Pixel 7' else link.click()
                page.wait_for_url('**/recorded-bowl-struck')
            def back():
                page.locator('a[href="/practice/media"]').click()
                page.wait_for_url('**/practice/media')
            open_audio()
            checkbox=page.locator('#remember')
            expect(page.locator('#retry-media')).to_be_visible()
            assert page.locator('audio').evaluate('p=>p.error!==null&&p.readyState===0')
            checkbox.check()
            key=page.locator('audio').evaluate("p=>'dharmagate.media.position.'+p.dataset.media+'.'+p.dataset.digest")
            value=page.evaluate('k=>localStorage.getItem(k)',key)
            back()
            ctx.unroute('**/practice/audio/*.mp3')
            open_audio()
            restored=checkbox.is_checked()
            assert restored== (not args.before),(device,restored)
            assert value==(None if args.before else '0')
            expect(page.locator('#resume')).to_be_hidden()
            if not args.before:
                checkbox.uncheck()
                back()
                open_audio()
                expect(checkbox).not_to_be_checked()
                assert page.evaluate('k=>localStorage.getItem(k)',key) is None
            print(json.dumps({'device':device,'noMetadataValue':value,'checkedOnReopen':restored,
                              'optOutVerified':not args.before}),flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
