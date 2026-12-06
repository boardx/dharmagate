"""Development replay through the real fixed room on constrained mobile profiles."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory


class ConstrainedWalk(unittest.TestCase):
    def test_mobile_walk(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:
            self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html'
            shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],
                                  cwd=directory.ROOT,env={**os.environ,'DG_FIXED_ROOM_LINK':'constrained'},
                                  stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close)
            self.addCleanup(proc.wait)
            self.addCleanup(proc.terminate)
            host=json.loads(proc.stdout.readline())
            with sync_playwright() as driver:
                pages=[]
                for name in ['Lotus','Cedar']:
                    browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,
                                          is_mobile=True,reduced_motion='reduce')
                    cdp=page.context.new_cdp_session(page)
                    cdp.send('Network.enable')
                    cdp.send('Network.emulateNetworkConditions',dict(offline=False,latency=220,
                             downloadThroughput=32768,uploadThroughput=8192,connectionType='cellular3g'))
                    page.goto(host['origin']+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    page.locator('#room-name').fill(name)
                    page.locator('#room-join').tap()
                    expect(page.locator('[data-walk-pair]')).to_be_visible(timeout=20000)
                    pages.append(page)
                a,b=pages
                pair=lambda p:p.locator('[data-walk-pair]')
                walk=lambda p:p.locator('[data-courtyards]')
                meet=lambda p:p.locator('[data-walk-meetup]')
                seat=lambda p:p.locator('[data-quiet-seats]')
                for page,zone in [(a,'hall'),(b,'tea')]:
                    expect(page.locator('#room-peers li')).to_have_count(2)
                    walk(page).get_by_role('button',name='Low quality · text route').tap()
                    walk(page).locator('[data-zone='+zone+']').tap()
                    expect(walk(page).locator('canvas')).to_be_hidden()
                pair(a).get_by_role('combobox').select_option(label='Cedar')
                pair(a).get_by_role('button',name='Invite to pair').tap()
                pair(b).get_by_role('button',name='Accept invitation').tap()
                expect(meet(a)).to_have_attribute('data-partner-zone','tea',timeout=15000)
                expect(meet(b)).to_have_attribute('data-partner-zone','hall',timeout=15000)
                for page in pages:
                    meet(page).get_by_role('button',name='Meet at the public forecourt').tap()
                    expect(walk(page)).to_have_attribute('data-zone','court')

                # Capture intermediate feedback even when the automation driver is scheduled late.
                seat(b).evaluate("""root=>{
                  window.ack={};
                  root.addEventListener('click',e=>{
                    if(e.target.dataset.seat==='ready')window.ack.start=performance.now();
                  },true);
                  new MutationObserver(()=>{
                    const status=root.querySelector('[role=status]').textContent;
                    if(status.startsWith('Waiting')&&root.querySelector('[data-seat=ready]').disabled)ack.waiting=true;
                    if(status.startsWith('The room updated')&&!ack.end)ack.end=performance.now();
                  }).observe(root,{childList:true,subtree:true,attributes:true});
                }""")
                seat(b).locator('[data-seat=ready]').tap()
                expect(seat(a)).to_contain_text('Cedar · Ready',timeout=12000)
                b.wait_for_function('ack.end && ack.waiting')
                elapsed=b.evaluate('Math.round(ack.end-ack.start)')
                self.assertGreaterEqual(elapsed,2*host['roomLink']['delayMs']-5)
                seat(b).locator('[data-seat=paused]').tap()
                expect(seat(a)).to_contain_text('Cedar · Personally paused')
                seat(b).locator('[data-seat=left]').tap()
                expect(seat(a)).to_contain_text('Cedar · Left sitting')
                b.locator('#room-leave').tap()
                expect(a.locator('#room-peers li')).to_have_count(1)
                expect(meet(a)).to_be_hidden()
                a.locator('#room-leave').tap()
                expect(a.locator('#room-join')).to_be_enabled()
                print(json.dumps(dict(roomLink=host['roomLink'],httpLatencyMs=220,httpDownBytesPerSecond=32768,
                                      httpUpBytesPerSecond=8192,observedSeatAckMs=elapsed,foregroundMobileBrowsers=2,
                                      room='huazang-preview',meeting='court',partnerZones=['hall','tea'],
                                      seatStates=['ready','paused','left'],bothLeft=True)))


if __name__=='__main__':
    unittest.main()
