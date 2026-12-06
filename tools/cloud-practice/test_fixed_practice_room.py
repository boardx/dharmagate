"""Replay the actual globe client against an isolated four-person Golden Summit host."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory


class FixedRoomTest(unittest.TestCase):
    def test_host_controls_rejoin_and_capacity(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('supply a local ws/wrapper.mjs in DG_FIXED_ROOM_WS')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'globe.html'
            shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            host=json.loads(proc.stdout.readline());origin=host['origin']
            url=origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=huazang-preview&lang=zh'
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-fake-device-for-media-stream'])
                guests=[]
                for i in range(5):
                    page=browser.new_page(locale='zh-CN',is_mobile=i==1,has_touch=i==1,viewport={'width':520,'height':840})
                    guests.append(page);page.goto(url)
                    if i==0:
                        res=page.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+host['hostTicket']})
                        self.assertEqual(res.status,204)
                    page.locator('#room-name').fill('访客'+str(i))
                    page.locator('#room-join').click()
                    if i<4:expect(page.locator('#room-peers li')).to_have_count(i+1)
                a,b,c,d,extra=guests
                expect(extra.locator('#room-join')).to_be_enabled()
                for p in guests[:4]:
                    expect(p.locator('#room-peers li')).to_have_count(4)
                    self.assertEqual(sum('静音' in label for label in p.locator('#room-peers li').all_text_contents()),4)
                panel=lambda p:p.get_by_role('heading',name='同房共修计时').locator('..')
                expect(a.locator('#room-host')).to_be_enabled()
                expect(b.locator('#room-host')).to_be_hidden()
                expect(b.locator('#room-host-mute')).to_be_hidden()
                expect(b.locator('#room-join-visibility')).to_contain_text('私人笔记')
                b.context.grant_permissions(['microphone'],origin=origin)
                b.evaluate("""()=>{const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
                  navigator.mediaDevices.getUserMedia=async opts=>{
                    const stream=await get(opts);window.practiceTrack=stream.getAudioTracks()[0];return stream;
                  }}""")
                voice=b.locator('#room-voice')
                voice.get_by_role('button',name='启用麦克风').tap()
                expect(voice).to_contain_text('麦克风已启用')
                voice.get_by_role('button',name='解除静音').tap()
                b.wait_for_function("()=>practiceTrack.enabled")
                expect(a.locator('#room-peers li').filter(has_text='访客1')).not_to_contain_text('静音')
                wrong=extra.evaluate("""async()=>{const ws=new WebSocket(location.origin.replace('http','ws')+'/preview/globe/room');
                  return new Promise((ok,fail)=>{ws.onerror=fail;ws.onopen=()=>ws.send(JSON.stringify({type:'join',room:'different',name:'邻房'}));
                    ws.onmessage=e=>{const msg=JSON.parse(e.data);ws.close();ok(msg)}})}""")
                self.assertEqual(wrong.get('code'),'wrong_room')
                a.locator('#room-host').click()
                expect(b.locator('#room-peers [data-room-host]')).to_have_count(1)
                expect(a.locator('#room-host-mute')).to_be_enabled()
                start=panel(a).get_by_role('button',name='共同开始')
                expect(start).to_be_enabled()
                expect(panel(b).get_by_role('button',name='共同开始')).to_be_disabled()
                start.click()
                for p in guests[:4]:expect(panel(p)).to_contain_text('共修中')
                b.wait_for_function("()=>practiceTrack.readyState==='live'&&!practiceTrack.enabled")
                for p in guests[:4]:
                    self.assertEqual(sum('静音' in label for label in p.locator('#room-peers li').all_text_contents()),4)
                # Compare while time stands still so browser scheduling cannot bias the clocks.
                panel(a).get_by_role('button',name='暂停共修').click()
                for p in guests[:4]:expect(panel(p)).to_contain_text('已暂停')
                self.assertEqual(len({panel(p).locator('output').inner_text() for p in guests[:4]}),1)
                c.locator('#room-leave').click();expect(a.locator('#room-peers li')).to_have_count(3)
                c.locator('#room-join').click();expect(panel(c)).to_contain_text('已暂停')
                self.assertEqual(panel(c).locator('output').inner_text(),panel(a).locator('output').inner_text())
                panel(a).get_by_role('button',name='继续共修').click();expect(panel(b)).to_contain_text('共修中')
                a.locator('#room-leave').click();expect(panel(b)).to_contain_text('已暂停')
                a.locator('#room-join').click();a.locator('#room-host').click()
                panel(a).get_by_role('button',name='继续共修').click();expect(panel(c)).to_contain_text('共修中')
                dest=os.environ.get('DG_SOCIAL03_EVIDENCE')
                if dest:
                    Path(dest).mkdir(parents=True,exist_ok=True);panel(b).screenshot(path=str(Path(dest)/'participant.png'))
                panel(a).get_by_role('button',name='结束共修').click()
                for p in guests[:4]:expect(panel(p)).to_contain_text('尚未开始')
                self.assertFalse(b.evaluate('practiceTrack.enabled'))
                for p in guests[:4]:p.locator('#room-leave').click()
                b.wait_for_function("()=>practiceTrack.readyState==='ended'")
                extra.locator('#room-join').click();expect(extra.locator('#room-peers li')).to_have_count(1)
                expect(panel(extra)).to_contain_text('等候主持')
                result={'isolatedChromiumVisitors':5,'roomCapacity':4,'fifthRejectedThenJoined':True,'defaultMuted':4,'guestHostClaimHidden':True,
                        'wrongRoomResponse':wrong,'microphoneBeforeStart':True,'practiceDisabledTrack':True,'afterFinishMuted':True,'exitStoppedTrack':True,
                        'hostControls':['start','pause','resume','finish'],'guestRejoinedPausedState':True,'hostExitPaused':True,
                        'entry':'existing 2D globe client, local HTML fixture and real WebSockets'}
                if dest:(Path(dest)/'result.json').write_text(json.dumps(result,indent=2)+'\n')
                print(json.dumps(result),flush=True);browser.close()


if __name__=='__main__':unittest.main()
