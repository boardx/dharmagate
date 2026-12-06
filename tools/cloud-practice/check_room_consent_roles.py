"""Two authenticated development visitors. A reserved seat and a nickname grant different powers."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from playwright.sync_api import expect,sync_playwright


class RoomConsentRoles(unittest.TestCase):
    def test_current_host_private_note_and_exit(self):
        root=Path(__file__).resolve().parents[2]
        process=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],
            cwd=root,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(process.stdout.close);self.addCleanup(process.wait);self.addCleanup(process.terminate)
        config=json.loads(process.stdout.readline());origin=config['origin']
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            host=browser.new_context().new_page()
            guest=browser.new_context(has_touch=True,is_mobile=True,viewport={'width':390,'height':844}).new_page()
            visits=[(host,'local test applicant','Organizer'),(guest,'second applicant','room host')]
            frames=[];sockets=[]
            for page,account,nickname in visits:
                page.goto(origin+'/en/login')
                page.get_by_role('button',name='Sign in as '+account,exact=True).click()
                expect(page.locator('body')).to_contain_text('Signed in.')
                if page==host:
                    reply=page.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+config['hostTicket']})
                    self.assertEqual(reply.status,204)
                page.goto(origin+'/?lang=en')
                for target in ['[data-world-entry]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]']:
                    page.locator(target).click()
                def socket(ws):
                    sockets.append(ws)
                    ws.on('framesent',lambda message:frames.append(message))
                    ws.on('framereceived',lambda message:frames.append(message))
                page.on('websocket',socket)
                previous=len(sockets)
                page.locator('[data-room-entry]').click()
                expect(page.locator('#room-join')).to_have_accessible_description('When you choose to join, room members can see your display name, position and gestures. Your private note stays in this tab. You can leave at any time.')
                expect(page.locator('#room-host')).to_be_hidden()
                self.assertEqual(len(sockets),previous)
                page.locator('#room-name').fill(nickname)
                page.locator('#room-join').click()
                expect(page.locator('#room-status')).to_contain_text('presence is confirmed')
            guest.bring_to_front();expect(guest.locator('#room-peers li')).to_have_count(2)
            expect(guest.locator('#room-host')).to_be_hidden()
            expect(guest.locator('[data-room-host]')).to_have_count(0)
            host.bring_to_front();host.locator('#room-host').press('Enter')
            guest.bring_to_front()
            expect(guest.locator('#room-peers li').filter(has_text='Organizer').locator('[data-room-host]')).to_be_visible()
            expect(guest.locator('#room-peers li').filter(has_text='(you)').locator('[data-room-host]')).to_have_count(0)
            expect(guest.locator('#room-host-mute')).to_be_hidden()
            private='local-diary-sample-7c541'
            note=guest.locator('#shared-practice textarea')
            expect(note).to_be_visible();note.fill(private)
            host.bring_to_front();expect(host.locator('body')).not_to_contain_text(private)
            expect(host.locator('#shared-practice textarea')).to_have_value('')
            host.locator('#room-leave').click()
            guest.bring_to_front();expect(guest.locator('#room-peers li')).to_have_count(1)
            expect(guest.locator('[data-room-host]')).to_have_count(0);expect(guest.locator('#room-host')).to_be_hidden()
            other=guest.context.new_page();other.goto(origin+'/?lang=en')
            other.locator('#development-sign-out').click()
            guest.bring_to_front();expect(note).to_have_value('');expect(guest.locator('#room-peers li')).to_have_count(0)
            self.assertTrue(frames);self.assertFalse(any(private in m for m in frames))
            print(json.dumps(dict(chromium=browser.version,preJoinSockets=0,visitors=2,serviceGrantRequired=True,
                selfNamedHostGranted=False,hostLeftWithoutTransfer=True,privateNoteObservedInRoomFrames=False,
                privateNoteClearedOnSiblingSignout=True,framesChecked=len(frames))))
            browser.close()
