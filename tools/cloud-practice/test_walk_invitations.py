"""Opt-in walking invitations on three real WebSockets; synthetic people and local rooms."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class WalkInvitations(unittest.TestCase):
    def test_requests(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html';shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'));pages=[];panels=[]
                for i,name in enumerate(('Visitor A','Visitor B','Visitor C')):
                    p=browser.new_page(viewport={'width':390 if i else 1024,'height':844},has_touch=i==1);pages.append(p)
                    p.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    p.locator('#room-name').fill(name);p.locator('#room-join').click();panel=p.locator('[data-walk-pair]');panels.append(panel);expect(panel).to_be_visible()
                a,b,c=panels;a.get_by_role('combobox').select_option(label='Visitor B');a.get_by_role('button',name='Invite to pair').click()
                expect(b.get_by_role('status')).to_contain_text('Visitor A');expect(c.get_by_role('status')).to_have_text('Currently walking alone.')
                pages[1].locator('[data-courtyards] [data-zone=tea]').click();expect(pages[1].locator('[data-courtyards]')).to_have_attribute('data-zone','tea')
                b.get_by_role('button',name='Decline invitation').click();expect(a.get_by_role('status')).to_contain_text('declined')
                a.get_by_role('button',name='Invite again').click();b.get_by_role('button',name='Accept invitation').click()
                for panel in (a,b):expect(panel.get_by_role('status')).to_contain_text('accepted')
                a.get_by_role('button',name='End pairing').click();expect(b.get_by_role('status')).to_contain_text('ended')
                a.get_by_role('button',name='Invite to pair').click();a.get_by_role('button',name='Cancel invitation').click()
                expect(b.get_by_role('status')).to_contain_text('cancelled')
                b.get_by_role('combobox').select_option(label='Visitor A');b.get_by_role('button',name='Invite to pair').click()
                # Let the authoritative room actually expire the 60-second invitation.
                for panel in (a,b):expect(panel.get_by_role('status')).to_contain_text('expired',timeout=70000)
                expect(c.get_by_role('status')).to_have_text('Currently walking alone.')
                b.get_by_role('button',name='Invite to pair').click();a.get_by_role('button',name='Accept invitation').click()
                pages[1].locator('#room-leave').click();expect(a.get_by_role('status')).to_contain_text('left the room')
                pages[1].locator('#room-join').click();expect(b.get_by_role('status')).to_have_text('Currently walking alone.')
                print(json.dumps(dict(chromium=browser.version,realLoopbackConnections=3,recipientWalkedBeforeConsent=True,reinvitedAfterDecline=True,soleDisclosures='sender and recipient',serverExpirySeconds=60,observed=['pending','declined','accepted','ended','cancelled','expired','departed','reconnected solo'])))
                browser.close()
if __name__=='__main__':unittest.main()
