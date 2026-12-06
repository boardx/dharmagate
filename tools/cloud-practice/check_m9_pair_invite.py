"""Open the M9 meeting from the public directory and exercise an invitation in a second browser session."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]

def check(browser, origin):
    sender = browser.new_context(viewport={'width':1024,'height':800}, permissions=['clipboard-read','clipboard-write'])
    recipient = browser.new_context(viewport={'width':390,'height':844}, has_touch=True, is_mobile=True)
    try:
        page = sender.new_page()
        page.goto(origin+'/monastery/earth?lang=en&q=DG-28')
        page.locator('#DG-28 [data-site-primary]').click()
        page.locator('#bird-point-M9').click()
        page.locator('[data-building-stop="m9-court"]').click()
        canvas = page.locator('#campus-canvas')
        expect(canvas).to_have_attribute('data-stop','m9-court')
        field = page.locator('[data-campus-pair]')
        field.get_by_role('button').click()
        share = field.get_by_role('textbox')
        share.click()
        page.keyboard.press('Control+c')
        invite = page.evaluate('navigator.clipboard.readText()')
        assert invite == share.input_value()
        assert parse_qs(urlsplit(invite).fragment)['meetAt'] == ['m9-court']
        def at(control):
            return control.evaluate("c=>[Number(c.dataset.x),Number(c.dataset.z)]")
        host_point = at(canvas)
        other = recipient.new_page()
        sent = []
        other.on('request', lambda req: sent.append(req.headers.get('x-campus-action')) if req.url.endswith('/campus-pair') else None)
        panel = other.locator('[data-campus-pair]')
        view = other.locator('#campus-canvas')
        def open_invitation():
            other.goto(invite)
            expect(other.locator('[data-campus-invite-arrival="m9-court"]')).to_contain_text('Meeting point: M9 courtyard')
            other.locator('#campus-start').tap()
            expect(view).to_have_attribute('data-stop','m9-court')
            expect(panel).to_contain_text('Meeting point: M9 courtyard')
            assert at(view)==host_point,(at(view),host_point)
        def walk_alone():
            before = at(view)
            view.focus()
            other.keyboard.down('w')
            try:
                other.wait_for_function('z=>Math.abs(Number(document.querySelector("#campus-canvas").dataset.z)-z)>.1',arg=before[1])
            finally:other.keyboard.up('w')
            assert at(view)!=before
        open_invitation()
        panel.get_by_role('link',name='Decline and keep walking alone').tap()
        walk_alone()
        assert not sent and 'campusPair' not in other.url
        open_invitation()
        assert not sent
        panel.get_by_role('button',name='Share my campus position and join').tap()
        expect(panel).to_have_attribute('data-partner-stop','m9-court')
        assert 'join' in sent
        page.bring_to_front()
        expect(field).to_have_attribute('data-partner-stop','m9-court',timeout=15000)
        for visitor in [page,other]:
            visitor.bring_to_front()
            visitor.locator('[data-meeting-confirm]').click()
        for writer,reader,message in [(page,other,'M9 courtyard'),(other,page,'M9 courtyard confirmed')]:
            writer.bring_to_front()
            writer.get_by_role('textbox',name='Message to partner').fill(message)
            writer.locator('[data-meeting-kind=chat]').click()
            reader.bring_to_front()
            expect(reader.locator('[data-meeting-event=chat]').last).to_have_text('Partner: '+message,timeout=15000)
        other.bring_to_front()
        panel.get_by_role('button',name='Stop sharing my position').tap()
        walk_alone()
        assert 'leave' in sent and 'campusPair' not in other.url
        page.bring_to_front()
        expect(field.get_by_role('status')).to_have_text('Waiting for a partner.',timeout=15000)
        other.bring_to_front()
        other.goto(invite)
        other.locator('[data-light-meeting]').tap()
        expect(other.locator('canvas')).to_have_count(0)
        assert sent.count('join')==1
        panel.get_by_role('button',name='Share my campus position and join').tap()
        expect(panel).to_have_attribute('data-partner-stop','m9-court')
        expect(field).to_have_attribute('data-partner-stop','m9-court',timeout=15000)
        other.locator('[data-meeting-confirm]').tap()
        other.get_by_role('textbox',name='Message to partner').fill('Lightweight reader at M9')
        other.locator('[data-meeting-kind=chat]').tap()
        page.bring_to_front()
        expect(page.locator('[data-meeting-event=chat]').last).to_have_text('Partner: Lightweight reader at M9',timeout=15000)
        page.locator('[data-meeting-confirm]').click()
        page.get_by_role('textbox',name='Message to partner').fill('Welcome back to M9')
        page.locator('[data-meeting-kind=chat]').click()
        other.bring_to_front()
        expect(other.locator('[data-meeting-event=chat]').last).to_have_text('Partner: Welcome back to M9',timeout=15000)
        assert '/m9-light.js' in other.evaluate("performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname).join(' ')")
        assert not other.evaluate("performance.getEntriesByType('resource').some(x=>new URL(x.name).pathname.endsWith('/walk.js'))")
        panel.get_by_role('button',name='Stop sharing my position').tap()
        return dict(mixedModeTwoWayText=True,lightGeometryRequests=0,twoWayText=True,explicitRejoin=True,site='DG-28',stop='m9-court',clipboardCopied=True,hostXZ=host_point,
                    recipientXZ=host_point,separateBrowserContexts=2,requestsBeforeConfirmation=0,
                    declinedThenWalked=True,bothReportedSameStop=True,leftThenWalked=True,
                    environment='local Chromium SwiftShader with a simulated touch recipient')
    finally:
        sender.close();recipient.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,
                          stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                          args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:args.output.write_text(json.dumps(check(browser,origin),indent=2)+'\n')
                finally:browser.close()
        finally:server.terminate()
