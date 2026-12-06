"""Verify the eastern M5 room's text fallback when its normal walk module returns 503."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]

def replay(browser, origin, width, lang):
    context = browser.new_context(viewport={'width':width,'height':844},has_touch=width==390)
    page = context.new_page()
    def activate(locator):
        locator.tap() if width==390 else locator.click()
    try:
        page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-28')
        activate(page.locator('#DG-28 [data-site-primary]'))
        activate(page.locator('[data-segment-room="east"]'))
        card = page.locator('#stop-north-cell-example [data-direct-observation]')
        activate(card)
        back = page.locator('[data-return-stop]')
        expected = back.evaluate('a=>a.href')
        title = page.locator('#observation-title h2').inner_text()
        responses = []
        def terrain(route):
            if not responses:
                route.fulfill(status=503,body='Local development fault')
            else:
                route.continue_()
        def record(response):
            if urlsplit(response.url).path.endswith('/north-example/walk.js'):
                responses.append(response.status)
        page.route('**/north-example/walk.js*',terrain)
        page.on('response',record)
        activate(back)
        page.wait_for_url(expected)
        panel = page.locator('[data-resource="walk-geometry"]')
        retry = panel.locator('button')
        expect(retry).to_be_visible(timeout=20000)
        notes = panel.locator('a')
        note_url = notes.evaluate('a=>a.href')
        text = browser.new_page(java_script_enabled=False)
        try:
            text.goto(note_url)
            assert text.locator('#observation-title h2').inner_text()==title
            assert text.locator('[data-return-stop]').evaluate('a=>a.href')==expected
        finally:
            text.close()
        activate(retry)
        expect(page.locator('#walk-geometry')).to_have_attribute('data-ready','true')
        start = page.locator('#campus-start')
        if start.is_visible(): activate(start)
        expect(page.locator('#campus-canvas')).to_have_attribute('data-stop','north-cell-example')
        assert responses==[503,200],responses
        canvas=page.locator('#campus-canvas')
        canvas.focus()
        initial=canvas.get_attribute('data-yaw')
        page.keyboard.down('KeyE')
        try:
            expect(canvas).not_to_have_attribute('data-yaw',initial)
        finally:
            page.keyboard.up('KeyE')
        activate(page.locator('#route-text-link'))
        expect(page.locator('#observation-title h2')).to_have_text(title)
        yaw=page.evaluate("navigation.entries()[navigation.currentEntry.index-1].getState().walkReading.pose.yaw")
        switches=1 if width==1280 else 2
        for _ in range(switches):
            activate(page.locator('[data-observation-language]'))
        reading_lang=page.locator('html').get_attribute('lang')
        return_url=page.locator('[data-return-stop]').evaluate('a=>a.href')
        activate(page.locator('[data-return-stop]'))
        page.wait_for_url(return_url)
        assert page.locator('html').get_attribute('lang')==reading_lang
        expect(canvas).to_have_attribute('data-yaw',f'{yaw:.3f}')
        assert canvas.get_attribute('data-yaw')!=initial
        return {'width':width,'language':lang,'responses':responses,'title':title,
                'languageChanges':switches,'returnedLanguage':reading_lang,'restoredYaw':yaw,'text':note_url.removeprefix(origin),'restored':page.url.removeprefix(origin)}
    finally:
        context.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,
                          text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                rows=[replay(browser,origin,w,l) for w,l in [(1280,'en'),(390,'zh')]]
                browser.close()
            args.output.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
        finally:server.terminate()
