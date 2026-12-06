"""Exercise actual fixed-room admission, occupancy, interrupted sockets and fresh local identity."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory


class FixedRoomRecovery(unittest.TestCase):
    def test_rejoin(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:
            self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            html=Path(folder)/'map.html'
            html.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(html)],
                                  cwd=directory.ROOT,stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close)
            self.addCleanup(proc.wait)
            self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                pages=[]
                for name in ['Lotus','Cedar','Elm','Pine','Lily']:
                    page=browser.new_page(viewport={'width':390,'height':800},reduced_motion='reduce')
                    page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    page.locator('#room-name').fill(name)
                    pages.append(page)
                a,b,c,d,e=pages
                def click(button):
                    button.page.bring_to_front()
                    expect(button).to_be_visible(timeout=18000)
                    expect(button).to_be_enabled()
                    button.press('Enter')
                def join(page):
                    click(page.locator('#room-join'))
                roster=lambda page:page.locator('#room-peers li')
                pair=lambda page:page.locator('[data-walk-pair]')
                note=lambda page:page.get_by_role('textbox',name='Private note for this tab')
                def invite(label):
                    pair(a).get_by_role('combobox').select_option(label='Cedar')
                    click(pair(a).get_by_role('button',name=label,exact=True))

                for page in (a,b,c,d):
                    join(page)
                    expect(page.locator('#room-status')).to_contain_text('presence is confirmed',timeout=12000)
                join(e)
                expect(e.locator('#room-status')).to_contain_text('room is full')
                click(e.get_by_role('button',name='Continue walking alone'))
                expect(e.get_by_role('button',name='Leave quietly and return')).to_be_visible()
                click(e.get_by_role('button',name='Leave quietly and return'))
                click(d.locator('#room-leave'))
                join(e)
                expect(roster(e)).to_have_count(4)

                click(a.locator('[data-courtyards] button[data-zone=tea]'))
                note(a).fill('Private to this tab')
                invite('Invite to pair')
                expect(pair(a)).to_contain_text('invitation expired',timeout=75000)
                invite('Invite again')
                click(pair(b).get_by_role('button',name='Accept invitation'))
                expect(pair(a)).to_contain_text('pairing accepted')
                self.assertEqual(a.request.post(origin+'/development/disconnect',headers={'origin':origin}).status,204)
                expect(a.locator('#room-join')).to_have_text('Retry joining')
                expect(pair(b)).to_contain_text('member left the room')
                expect(roster(b)).to_have_count(3)
                expect(note(a)).to_have_value('Private to this tab')
                join(a)
                expect(roster(a)).to_have_count(4)
                expect(roster(b)).to_have_count(4)
                expect(pair(a)).to_contain_text('Currently walking alone')
                expect(a.locator('[data-courtyards]')).to_have_attribute('data-zone','tea')
                expect(note(a)).to_have_value('Private to this tab')
                invite('Invite to pair')
                click(pair(b).get_by_role('button',name='Accept invitation'))
                expect(pair(a)).to_contain_text('pairing accepted')
                click(a.locator('#development-sign-out'))
                expect(pair(b)).to_contain_text('member left the room')
                expect(note(a)).to_have_value('')
                with a.context.expect_page() as new_page:
                    click(a.locator('[data-room-recovery] a'))
                signin=new_page.value
                click(signin.get_by_role('button',name='Start a new local development session'))
                expect(signin.locator('body')).to_contain_text('Local session ready')
                expect(roster(b)).to_have_count(3)
                join(a)
                expect(roster(a)).to_have_count(4)
                expect(pair(a)).to_contain_text('Currently walking alone')
                expect(roster(b)).to_have_count(4)
                print(json.dumps(dict(chromium=browser.version,roomCapacity=4,isolatedBrowserContexts=5,
                      fullRoomSoloAndExplicitRetry=True,expiredAfterSeconds=60,freshInvitationAccepted=True,
                      socketTerminatedByHost=True,afterRejoinZone='tea',tabPrivateNoteSurvivedDisconnect=True,
                      partnerNotRestoredWithoutConsent=True,logoutClearedNote=True,
                      newLocalSessionExplicitlyAdmitted=True)))
                browser.close()


if __name__=='__main__':
    unittest.main()
