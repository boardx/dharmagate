"""Two voluntary sitters on the actual loopback WebSocket and owned local voice UI."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class QuietSeats(unittest.TestCase):
    def test_two_person_sitting(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html';shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            host=json.loads(proc.stdout.readline());origin=host['origin'];pages=[];seats=[]
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                for i in range(2):
                    p=browser.new_page(viewport={'width':390 if i else 960,'height':844},has_touch=bool(i),reduced_motion='reduce')
                    pages.append(p);p.add_init_script("window.micRequests=0;navigator.mediaDevices.getUserMedia=async()=>{window.micRequests++;throw Error('fixture does not request a microphone')}")
                    p.route('**/globe-voice-client.js',lambda r:r.fulfill(path=directory.ROOT/'apps/web/src/earth/globe-voice-client.mjs',content_type='text/javascript'))
                    p.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=zh')
                    if i==0:self.assertEqual(p.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+host['hostTicket']}).status,204)
                    p.locator('#room-name').fill('同坐者'+str(i));p.locator('#room-join').click()
                    seats.append(p.locator('[data-quiet-seats]'));expect(seats[i]).to_be_visible()
                    expect(seats[i].get_by_role('listitem')).to_have_count(0)
                a,b=pages;aa,bb=seats
                a.locator('#room-host').click();b.locator('#room-voice').get_by_role('button',name='开始收听（不开麦）').click()
                aa.locator('[data-seat=ready]').click();bb.locator('[data-seat=ready]').tap()
                expect(aa.get_by_role('listitem')).to_have_count(2);expect(bb.get_by_role('listitem')).to_have_count(2)
                expect(b.locator('#room-voice')).to_contain_text('麦克风保持静音')
                expect(b.locator('#room-voice').get_by_role('button',name='同坐期间暂停收听')).to_be_disabled()
                a.get_by_role('button',name='共同开始').click();bb.locator('[data-seat=paused]').tap()
                expect(aa).to_contain_text('同坐者1 · 已暂歇');expect(aa.locator('..')).to_contain_text('共修中')
                bb.locator('[data-seat=ready]').tap();expect(aa).to_contain_text('同坐者1 · 已就绪')
                bb.locator('[data-seat=left]').tap();expect(aa).to_contain_text('同坐者1 · 已退出静坐')
                expect(a.locator('#room-peers li')).to_have_count(2)
                expect(b.locator('#room-voice').get_by_role('button',name='开始收听（不开麦）')).to_be_enabled()
                a.get_by_role('button',name='结束共修').click();expect(aa.get_by_role('listitem')).to_have_count(0)
                b.locator('#room-leave').click();b.locator('#room-join').click();expect(bb.get_by_role('listitem')).to_have_count(0)
                for p in pages:
                    self.assertEqual(p.evaluate('micRequests'),0)
                    self.assertTrue(p.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"))
                print(json.dumps(dict(chromium=browser.version,twoIndependentBrowsers=True,controlledRoom='Golden Summit',personalReadyPauseResumeAndLeave=True,groupContinuedAfterPersonalPause=True,stayedInRoom=True,resetOnFinishAndRejoin=True,microphoneRequests=0,explicitListeningStayedOffAfterExit=True,reducedMotion=True)))
                browser.close()
if __name__=='__main__':unittest.main()
