"""Three authenticated synthetic browser sessions on the real loopback WebSocket room."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class CourtyardChatTest(unittest.TestCase):
    def test_zone_sessions(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('set DG_FIXED_ROOM_WS to a local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'shell.html';shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            cfg=json.loads(proc.stdout.readline());origin=cfg['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                panels=[];pages=[]
                for i,zone in enumerate(['court','court','tea']):
                    p=browser.new_page(viewport={'width':390 if i==1 else 1024,'height':844});pages.append(p)
                    p.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    p.locator('[data-courtyards] button[data-zone='+zone+']').click();panel=p.locator('[data-courtyard-chat]');panels.append(panel)
                    p.locator('#room-name').fill('Visitor '+str(i))
                    if i==2:
                        grant=p.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+cfg['hostTicket']})
                        self.assertEqual(grant.status,204)
                    panel.get_by_role('button',name='Join room',exact=True).click();panel.get_by_role('button',name='Join zone chat').click()
                    expect(panel.get_by_role('textbox')).to_be_enabled()
                a,b,h=panels;p0,p1,ph=pages;ph.locator('#room-host').click()
                def send(panel,text):
                    panel.get_by_role('textbox').fill(text);panel.get_by_role('button',name='Send',exact=True).click()
                send(a,'synthetic first');expect(b.get_by_role('listitem')).to_contain_text('synthetic first');expect(h.get_by_role('listitem')).to_have_count(0)
                send(a,'too soon');expect(a.get_by_role('status')).to_contain_text('3 seconds')
                h.get_by_role('button',name='Leave zone chat').click()
                ph.locator('[data-courtyards] button[data-zone=hall]').click()
                expect(h.get_by_role('textbox')).to_be_hidden()
                b.get_by_role('button',name='Report message').click();expect(h).to_contain_text('Report: Visitor 0')
                for visitor in [a,b]:expect(visitor.get_by_role('button',name='Remove for 10 minutes')).to_have_count(0)
                expect(h.get_by_role('textbox')).to_be_hidden()
                b.get_by_role('button',name='Block for 10 minutes').click();expect(b.get_by_role('listitem')).to_have_count(0)
                h.get_by_role('button',name='Remove for 10 minutes').click();expect(p0.locator('#room-status')).to_contain_text('removed')
                expect(h.get_by_role('button',name='Remove for 10 minutes')).to_have_count(0)
                p0.locator('#room-join').click();expect(p0.locator('#room-join')).to_be_enabled();expect(a.get_by_role('textbox')).to_be_hidden()
                p1.locator('[data-courtyards] button[data-zone=tea]').click();expect(b.get_by_role('textbox')).to_be_hidden();b.get_by_role('button',name='Join zone chat').click()
                ph.locator('[data-courtyards] button[data-zone=tea]').click()
                h.get_by_role('button',name='Join zone chat').click()
                send(h,'synthetic tea');expect(b.get_by_role('listitem')).to_contain_text('synthetic tea')
                p1.locator('#room-leave').click();expect(b.get_by_role('textbox')).to_be_hidden()
                b.get_by_role('button',name='Join room').click();expect(b.get_by_role('button',name='Join zone chat')).to_be_visible()
                expect(b.get_by_role('listitem')).to_have_count(0)
                print(json.dumps(dict(chromium=browser.version,authenticatedLoopbackVisitors=3,zones=['court','tea'],checked=['separate opt-in','rate limit','cross-zone isolation','block','host resolves report from quiet hall without subscribing to chat','removal','rejoin denied','zone change and reconnect clear transcript'])))
                browser.close()
if __name__=='__main__':unittest.main()
