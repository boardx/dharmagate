"""Original quiet hall choices in independent local browsers and authenticated loopback room."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class QuietHallTest(unittest.TestCase):
    def test_actions_and_observer(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('set DG_FIXED_ROOM_WS to the installed ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html';shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                pages=[];sockets=[]
                for i in range(5):
                    page=browser.new_page(viewport={'width':390 if i%2 else 940,'height':844},has_touch=bool(i%2));pages.append(page)
                    page.on('websocket',lambda socket:sockets.append(socket.url))
                    page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang=zh')
                    route=page.locator('[data-courtyards]');route.locator('[data-zone=hall]').click()
                    hall=page.locator('[data-quiet-hall]');expect(hall.get_by_role('button',name='安静观礼')).to_have_attribute('aria-pressed','true')
                    hall.get_by_role('button',name='合掌',exact=True).click();expect(hall).to_contain_text('仅本机可见')
                    hall.get_by_role('button',name='个人静坐',exact=True).click()
                    shared=page.locator('#shared-practice');shared.get_by_role('button',name='开始个人静坐').click()
                    expect(shared.get_by_role('button',name='暂停个人静坐')).to_be_enabled()
                    hall.get_by_role('button',name='退出静殿到前庭').click()
                    expect(route).to_have_attribute('data-zone','court');expect(shared).to_be_hidden()
                    expect(route.locator('[data-zone=court]')).to_be_focused()
                self.assertEqual(sockets,[])
                for i,page in enumerate(pages[:2]):
                    page.locator('[data-courtyards] [data-zone=hall]').click()
                    page.locator('#room-name').fill('合成访客'+str(i))
                    page.locator('#room-join').click();expect(page.locator('#room-peers li')).to_have_count(i+1)
                sender,observer=pages[:2];hall=sender.locator('[data-quiet-hall]')
                hall.get_by_role('button',name='合掌',exact=True).click()
                visible=observer.locator('[data-hall-observers]');expect(visible).to_contain_text('合成访客0')
                hall.get_by_role('button',name='安静观礼').click();expect(visible).to_be_hidden()
                hall.get_by_role('button',name='合掌',exact=True).click();expect(visible).to_be_visible()
                sender.locator('#room-leave').click();expect(visible).to_be_hidden()
                sender.locator('#room-join').click();expect(sender.locator('#room-peers li')).to_have_count(2)
                expect(visible).to_be_hidden()
                hall.get_by_role('button',name='个人静坐',exact=True).click();shared=sender.locator('#shared-practice')
                shared.get_by_role('button',name='开始个人静坐').click();shared.get_by_role('textbox').fill('synthetic ephemeral note')
                hall.get_by_role('button',name='安静观礼').click();expect(shared.get_by_role('button',name='开始个人静坐')).to_be_enabled()
                expect(shared.get_by_role('textbox')).to_have_value('')
                hall.locator('summary').click();link=hall.locator('details').get_by_role('link')
                self.assertEqual(sender.request.get(link.get_attribute('href') if link.get_attribute('href').startswith('http') else origin+link.get_attribute('href')).status,200)
                print(json.dumps(dict(chromium=browser.version,syntheticBrowserProfiles=5,preConsentSockets=0,activePeers=2,actualWebSockets=True,clearedOnObserveAndLeave=True,gestureRestoredOnReconnect=False,guideStatus=200,realVisitorInterviews=0)))
                browser.close()
if __name__=='__main__':unittest.main()
