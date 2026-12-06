"""Walk from the main-site router to the Huazang fixed room, then revoke the same session."""
import json
import os
from pathlib import Path
import subprocess
import shutil
import unittest
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[2]
ROOM='/monastery/earth/sites/DG-01/room/huazang'
GUIDE='/monastery/earth/sites/DG-01/guide/huazang'

class WorldRoomEntry(unittest.TestCase):
    def test_main_site_session_and_text_routes(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],
            cwd=ROOT,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        host=json.loads(proc.stdout.readline())['origin']
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
            out=[]
            for lang in ('zh','en'):
                en=lang=='en';ctx=browser.new_context(viewport={'width':390 if not en else 940,'height':780},has_touch=not en)
                ctx.route(lambda url:not url.startswith('http://127.0.0.1:'),lambda route:route.abort())
                page=ctx.new_page();received=[];logins=[]
                def socket(ws):ws.on('framereceived',lambda raw:received.append(json.loads(raw)))
                page.on('websocket',socket)
                ctx.on('request',lambda req:logins.append(req.method) if req.method=='POST' and '/login' in req.url else None)
                page.goto(host+'/?lang='+lang)
                with ctx.expect_page() as popup:page.locator('[data-main-login]').click()
                popup.value.get_by_role('button',name='Sign in as local test applicant' if en else '以本地开发申请人登录',exact=True).click()
                popup.value.close()
                page.locator('[data-world-entry]').click()
                page.locator('[data-world-chapters]').click();page.locator('#emei [data-gate]').click()
                page.locator('[data-chapter-guide]').click()
                sources=page.locator('#guide-sources')
                expect(sources).to_contain_text('Wikivoyage')
                expect(sources.locator('a[href^="https://www.emeishan.gov.cn/"]')).to_have_count(1)
                page.locator('[data-room-entry]').click()
                self.assertTrue(page.url.startswith(host+ROOM+'?'))
                expect(page.locator('[data-main-session]')).to_contain_text('Signed in' if en else '已通过主站登录')
                self.assertEqual(len(received),0)
                page.locator('#room-name').fill('Visitor');page.locator('#room-join').click()
                expect(page.locator('#room-peers li')).to_have_count(1)
                self.assertEqual(len(logins),1)
                self.assertFalse(page.evaluate("!!document.createElement('canvas').getContext('webgl2')"))
                # A separate tab signs out while the original room is connected.
                home=ctx.new_page();home.goto(host+page.locator('[data-main-return]').get_attribute('href'))
                home.locator('#development-sign-out').click()
                expect(page.locator('#room-peers li')).to_have_count(0,timeout=10000)
                expect(page.locator('[data-main-session]')).to_contain_text('Sign in through' if en else '请通过主站登录')
                self.assertEqual(home.request.get(host+'/development/room-session').status,401)
                page.locator('[data-room-guide]').click();self.assertTrue(page.url.startswith(host+GUIDE))
                expect(page.locator('#guide-sources')).to_contain_text('Wikivoyage')
                page.locator('[data-world-return]').click();expect(page.locator('[data-world-chapters]')).to_be_visible()
                page.locator('[data-main-return]').click();expect(page.locator('[data-world-entry]')).to_be_visible()
                legacy=ctx.new_page();legacy.goto(host+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=huazang-preview&view=text&lang='+lang)
                legacy.locator('[data-room-canonical]').click();self.assertTrue(legacy.url.startswith(host+ROOM+'?'))
                self.assertEqual(len(logins),1)
                out.append({'language':lang,'signIns':len(logins),'webSocketFrames':len(received),'signedOutStatus':401,'legacyToCanonical':True})
                ctx.close()
            solo=browser.new_context(java_script_enabled=False)
            p=solo.new_page();p.goto(host+ROOM+'?lang=en')
            link=p.get_by_role('link',name='Text guide and sources').last;link.click()
            expect(p.locator('#guide-sources')).to_be_visible()
            p.locator('[data-main-return]').click();expect(p.locator('[data-world-entry]')).to_be_visible()
            if output:=os.environ.get('DG_WORLD_ROOM_OUT'):
                Path(output).mkdir(exist_ok=True,parents=True)
                (Path(output)/'browser.json').write_text(json.dumps({'bilingual':out,'noscriptGuideAndHome':True,'renderer':'WebGL disabled'},indent=2))
            browser.close()

if __name__=='__main__':unittest.main()
