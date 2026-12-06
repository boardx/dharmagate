"""Loopback dry run with the owned map, real sockets and optional timestamped browser recording."""
import base64
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from urllib.parse import parse_qs,urlsplit
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class HallRehearsal(unittest.TestCase):
    def test_rehearsal(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        video=os.environ.get('DG_REHEARSAL_VIDEO')
        with tempfile.TemporaryDirectory() as folder:
            work=Path(folder);shell=work/'map.html'
            shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            host=json.loads(proc.stdout.readline());origin=host['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                a=browser.new_page(viewport={'width':680,'height':740});b=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
                cast=[]
                if video:
                    session=a.context.new_cdp_session(a)
                    def frame(event):
                        session.send('Page.screencastFrameAck',{'sessionId':event['sessionId']})
                        file=work/('frame-%05d.jpg'%len(cast));file.write_bytes(base64.b64decode(event['data']));cast.append((file,event['metadata']['timestamp']))
                    session.on('Page.screencastFrame',frame);session.send('Page.startScreencast',{'format':'jpeg','quality':82,'maxWidth':680,'maxHeight':740})
                for page in (a,b):
                    page.goto(host['rehearsal'])
                    expect(page.locator('main ol li')).to_have_count(5)
                    entry=page.locator('#rehearsal-entry').get_attribute('href')
                    self.assertEqual(set(parse_qs(urlsplit(entry).query)),{'lang','point','room','scene','site','stop'})
                    page.get_by_role('link',name='查阅主持稿与出处').click();expect(page.get_by_role('heading',name='出处卡')).to_be_visible();page.go_back()
                    page.locator('#rehearsal-entry').click()
                    gate=page.locator('[data-particle-gate]');gate.scroll_into_view_if_needed()
                    expect(gate).to_have_attribute('data-motion','gentle');gate.get_by_role('button',name='靠近看看').click();expect(gate).to_have_attribute('data-stage','near')
                    page.locator('#sample-enter').click()
                grant=a.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+host['hostTicket']});self.assertEqual(grant.status,204)
                for i,page in enumerate((a,b)):
                    page.locator('#room-name').fill(['彩排主持','彩排访客'][i]);page.locator('#room-join').click()
                    page.locator('[data-courtyards] [data-zone=hall]').click()
                    expect(page.locator('[data-quiet-hall]')).to_be_visible()
                a.locator('#room-host').click()
                pane=lambda page:page.get_by_role('heading',name='同房共修计时').locator('..')
                expect(pane(b).get_by_role('button',name='共同开始')).to_be_disabled()
                a.locator('[data-quiet-hall]').get_by_role('button',name='合掌',exact=True).click()
                expect(b.locator('[data-hall-observers]')).to_contain_text('彩排主持')
                pane(a).get_by_role('button',name='共同开始').click();expect(pane(b)).to_contain_text('共修中')
                pane(a).get_by_role('button',name='暂停共修').click();expect(pane(b)).to_contain_text('已暂停')
                b.locator('#room-leave').click();b.locator('#room-join').click();expect(pane(b)).to_contain_text('已暂停')
                pane(a).get_by_role('button',name='继续共修').click();expect(pane(b)).to_contain_text('共修中')
                pane(a).get_by_role('button',name='结束共修').click();expect(pane(b)).to_contain_text('尚未开始')
                for page in (b,a):
                    page.locator('[data-quiet-hall]').get_by_role('button',name='退出静殿到前庭').click()
                    page.locator('#room-leave').click();page.locator('#sample-exit').click();page.locator('#sample-return').click()
                    expect(page.locator('#social')).to_be_hidden();expect(page.locator('#sample')).to_be_hidden()
                if video:
                    session.send('Page.stopScreencast');self.assertGreater(len(cast),10)
                    timeline=work/'timeline.txt'
                    timeline.write_text(''.join("file '%s'\nduration %.6f\n"%(f.name,max(.01,new-old)) for (f,old),(_,new) in zip(cast,cast[1:]))+"file '%s'\n"%cast[-1][0].name)
                    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-safe','0','-i',str(timeline),'-vf','scale=680:740:force_original_aspect_ratio=decrease,pad=680:740:(ow-iw)/2:(oh-ih)/2','-pix_fmt','yuv420p',video],check=True)
                print(json.dumps(dict(chromium=browser.version,fullDevelopmentRehearsals=1,syntheticParticipants=2,realOrganizerContacts=0,publicDemonstrationsScheduled=0,activityPath=entry,hostHandbook=urlsplit(host['rehearsal']).path,actualBrowserFrames=len(cast),observed=['approach and cross gate','opt in to room','host claims seat','optional palms visible','shared start and pause','guest rejoins paused','resume and finish','return through gate to map'])))
                browser.close()
if __name__=='__main__':unittest.main()
