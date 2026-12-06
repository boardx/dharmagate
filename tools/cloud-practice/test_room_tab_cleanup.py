"""Shared browser session, two tabs and a separate witness on the real loopback room."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory


class RoomTabCleanup(unittest.TestCase):
    def test_tab_handoff_and_session_end(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:
            self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html'
            shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],
                                  cwd=directory.ROOT,stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close)
            self.addCleanup(proc.wait)
            self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                shared=browser.new_context(reduced_motion='reduce')
                witness=browser.new_context(reduced_motion='reduce')
                a,b,c=shared.new_page(),shared.new_page(),witness.new_page()
                first_socket={'closed':False,'received':[],'sent':[]}
                def observe_first(socket):
                    socket.on('close',lambda _:first_socket.update(closed=True))
                    socket.on('framereceived',lambda message:first_socket['received'].append(message))
                    socket.on('framesent',lambda message:first_socket['sent'].append(message))
                a.on('websocket',observe_first)
                rooms=[a,b,c]
                for page,name in zip(rooms,('Lotus','Lotus','Cedar')):
                    page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    page.locator('#room-name').fill(name)
                roster=lambda p:p.locator('#room-peers li')
                chat=lambda p:p.locator('[data-courtyard-chat]')
                note=lambda p:p.get_by_role('textbox',name='Private note for this tab')
                def button(control):
                    control.page.bring_to_front()
                    expect(control).to_be_visible(timeout=15000)
                    expect(control).to_be_enabled()
                    control.press('Enter')
                def enter_text(page):
                    button(chat(page).get_by_role('button',name='Join zone chat'))
                    expect(chat(page).get_by_role('textbox')).to_be_visible(timeout=12000)

                button(a.locator('#room-join'))
                button(c.locator('#room-join'))
                expect(roster(c)).to_have_count(2)
                button(b.locator('#room-join'))
                expect(b.locator('#room-status')).to_contain_text('another tab')
                expect(roster(c)).to_have_count(2)
                enter_text(a);enter_text(c)
                note(a).fill('Private A')
                chat(a).get_by_role('textbox').fill('unsent forecourt')
                button(a.locator('[data-courtyards] [data-zone=tea]'))
                enter_text(a)
                expect(chat(a).get_by_role('textbox')).to_have_value('')
                sent='only the forecourt'
                chat(c).get_by_role('textbox').fill(sent)
                button(chat(c).get_by_role('button',name='Send',exact=True))
                expect(chat(c)).to_contain_text(sent)
                expect(chat(a)).not_to_contain_text(sent)
                chat(a).get_by_role('textbox').fill('unsent tea')
                button(a.locator('#room-leave'))
                expect(roster(c)).to_have_count(1)
                for _ in range(100):
                    if first_socket['closed']:break
                    a.wait_for_timeout(30)
                self.assertTrue(first_socket['closed'])
                after_leave=len(first_socket['received'])
                expect(note(a)).to_have_value('Private A')
                expect(chat(a).locator('input')).to_have_value('')
                button(b.locator('#room-join'))
                expect(roster(c)).to_have_count(2)
                expect(roster(a)).to_have_count(0)
                enter_text(b)
                expect(chat(b).locator('input')).to_have_value('')
                expect(chat(b)).not_to_contain_text(sent)
                note(b).fill('Private B')
                note(c).fill('Private C')
                button(a.locator('#development-sign-out'))
                expect(roster(c)).to_have_count(1)
                expect(b.locator('#room-status')).to_contain_text('Session changed')
                for page in (a,b):
                    expect(note(page)).to_have_value('')
                    expect(roster(page)).to_have_count(0)
                expect(note(c)).to_have_value('Private C')
                self.assertEqual(after_leave,len(first_socket['received']))
                self.assertFalse(any('Private A' in msg or 'unsent' in msg for msg in first_socket['sent']))
                self.assertFalse(any(sent in msg for msg in first_socket['received']))
                self.assertFalse(any(cookie['name']=='dg_fixed' for cookie in shared.cookies()))
                button(b.locator('#room-join'))
                expect(b.locator('#room-join')).to_have_text('Retry joining')
                expect(roster(c)).to_have_count(1)
                print(json.dumps(dict(chromium=browser.version,sameIdentityTabs=2,independentWitness=1,
                    duplicateJoinRejected=True,handoffAfterLeave=True,zoneDraftCleared=True,
                    oldSubscriptionStopped=True,privateNotesSurvivedRoomLeave=True,
                    logoutClearedBothPrivateNotes=True,unrelatedSessionPreserved=True,
                    expiredCookieDeniedRejoin=True)))
                browser.close()


if __name__=='__main__':
    unittest.main()
