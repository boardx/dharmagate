"""Exercise identity-bound quiet mode, audio capture, voluntary pairing, and room reports."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright


class QuietMode(unittest.TestCase):
    def test_quiet_mode(self):
        with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
            def start():
                proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],
                    env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site','DG_FIXED_ROOM_PRIVATE_DIR':tmp},stdout=subprocess.PIPE,text=True)
                self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
                return proc,json.loads(proc.stdout.readline())
            proc,config=start();origin=config['origin']
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-fake-device-for-media-stream'])
            received=[]
            def visitor(name,touch=False):
                context=browser.new_context(viewport={'width':390 if touch else 840,'height':780},has_touch=touch,is_mobile=touch)
                p=context.new_page()
                counts={'name':name,'frames':0,'privateReportReceipts':0}
                received.append(counts)
                def opened_socket(socket):
                    def observe(raw):
                        counts['frames']+=1
                        if json.loads(raw).get('type')=='zone_reported':counts['privateReportReceipts']+=1
                    socket.on('framereceived',observe)
                p.on('websocket',opened_socket)
                self.assertEqual(p.request.get(origin+'/development/room-session').status,401)
                p.goto(origin+'/development/quiet-hall/rehearsal?lang=en')
                p.locator('#rehearsal-entry').click();p.locator('#sample-enter').click()
                p.locator('#room-name').fill(name);p.locator('#room-join').click()
                with context.expect_page() as opened:p.locator('[data-room-recovery] a').click()
                login=opened.value
                button={'A':'Sign in as local test applicant','B':'Sign in as second applicant','Host':'Sign in as local reviewer'}[name]
                login.get_by_role('button',name=button,exact=True).click()
                self.assertNotEqual(login.url.split('/en/login')[0],origin)
                self.assertEqual(p.request.get(origin+'/development/room-session').status,204)
                login.close();p.locator('#room-join').click()
                return p
            a,b,h=visitor('A'),visitor('B',True),visitor('Host')
            grant=h.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+config['hostTicket']})
            self.assertEqual(grant.status,204)
            h.locator('#room-leave').click();h.locator('#room-join').click();h.locator('#room-host').click()
            for p in [a,b,h]:
                p.locator('[data-courtyards] [data-zone=court]').click()
                p.locator('[data-courtyard-chat]').get_by_role('button',name='Join zone chat').click()
            ap,bp=a.locator('[data-walk-pair]'),b.locator('[data-walk-pair]')
            bp.locator('summary').tap();expect(bp.locator('details')).to_contain_text('report a message')
            ap.get_by_role('combobox').select_option(label='B');ap.get_by_role('button',name='Invite to pair').click()
            bp.get_by_role('button',name='Decline invitation').tap();expect(ap.get_by_role('status')).to_contain_text('declined')
            expect(bp.get_by_role('button',name='Accept invitation')).to_be_hidden()
            ap.get_by_role('button',name='Invite again').click();bp.get_by_role('button',name='Accept invitation').tap()
            b.context.grant_permissions(['microphone'],origin=origin)
            b.evaluate("""()=>{const native=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async opts=>{
             const stream=await native(opts);window.quietTracks=(window.quietTracks??[]).concat(stream.getAudioTracks());return stream;}}""")
            mic=b.locator('#room-voice');mic.get_by_role('button',name='启用麦克风').tap()
            mic.get_by_role('button',name='解除静音').tap();b.wait_for_function('()=>quietTracks[0].enabled')
            toggle=bp.get_by_role('button',name='Quiet mode',exact=True)
            toggle.tap();expect(toggle).to_have_attribute('aria-pressed','true')
            b.wait_for_function('()=>quietTracks.length===1&&quietTracks[0].readyState==="ended"')
            expect(ap.get_by_role('status')).to_contain_text('ended')
            expect(mic.get_by_role('button',name='启用麦克风')).to_be_disabled()
            ac,bc,hc=[p.locator('[data-courtyard-chat]') for p in (a,b,h)]
            expect(bc.get_by_role('textbox')).to_be_disabled()
            ac.get_by_role('textbox').fill('development report excerpt')
            ac.get_by_role('button',name='Send',exact=True).click()
            bc.get_by_role('button',name='Report message').tap()
            expect(hc).to_contain_text('Report: A')
            expect(ac).not_to_contain_text('Report: A')
            bc.get_by_role('button',name='Block for 10 minutes').tap()
            b.locator('#room-leave').tap();b.locator('#room-join').tap()
            expect(toggle).to_have_attribute('aria-pressed','true')
            toggle.tap();expect(toggle).to_have_attribute('aria-pressed','false')
            expect(mic.get_by_role('button',name='启用麦克风')).to_be_enabled()
            self.assertTrue(b.evaluate('quietTracks.length===1&&quietTracks[0].readyState==="ended"'))
            self.assertNotIn('A',bp.get_by_role('combobox').locator('option').all_text_contents())
            self.assertIn('Host',bp.get_by_role('combobox').locator('option').all_text_contents())
            # A fresh room process must recover only the private, unexpired report.
            proc.terminate();proc.wait()
            proc,config=start();origin=config['origin']
            a2,h2=visitor('A'),visitor('Host')
            self.assertEqual(h2.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+config['hostTicket']}).status,204)
            h2.locator('#room-leave').click();h2.locator('#room-join').click();h2.locator('#room-host').click()
            for p in (a2,h2):
                p.locator('[data-courtyards] [data-zone=court]').click()
                p.locator('[data-courtyard-chat]').get_by_role('button',name='Join zone chat').click()
            queue=h2.locator('[data-courtyard-chat]')
            expect(queue).to_contain_text('Report: A · development report excerpt')
            expect(a2.locator('[data-courtyard-chat]')).not_to_contain_text('development report excerpt')
            queue.get_by_role('button',name='Dismiss report').click()
            expect(queue).not_to_contain_text('development report excerpt')
            # Switching the account in a separate tab invalidates the live room connection.
            switch=a2.context.new_page();switch.goto(origin+'/en/login');switch.get_by_role('button',name='Sign in as second applicant').click()
            expect(h2.locator('#room-peers li')).to_have_count(1,timeout=10000)
            import sqlite3
            with sqlite3.connect(Path(tmp)/'fixed-room.sqlite3') as db:
                self.assertEqual(db.execute('SELECT count(*) FROM room_report').fetchone()[0],0)
            if out:=os.environ.get('DG_WORLD_QUIET_OUT'):
                folder=Path(out);folder.mkdir(parents=True,exist_ok=True)
                self.assertEqual(sum(row['privateReportReceipts'] for row in received),1)
                (folder/'result.json').write_text(json.dumps({'browserWebSockets':received,'chromium':browser.version,'localSignedInSessions':3,'anonymousSessionStatus':401,
                 'declineNeedsAnotherInvitation':True,'quietEndsPairAndAudioTrack':True,'quietAllowsReadingAndReporting':True,
                 'mainSiteDevelopmentLogin':True,'restartRestoredHostReportOnly':True,'dismissalCommitted':True,'replacedMainSessionRemovedFromRoster':True,'reportVisibleToHost':True,'quietSurvivesReconnect':True,'exitQuietDoesNotCapture':True,'separateBlockSurvives':True},indent=2))
                queue.screenshot(path=folder/'host-after-resolution.png')
            browser.close()

if __name__=='__main__':unittest.main()
