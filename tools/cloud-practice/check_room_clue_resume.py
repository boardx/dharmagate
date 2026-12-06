"""Exchange the original M9 clues from live room memberships and reopen their durable board."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
CLUES='/monastery/earth/sites/DG-28/campus/clues'
BOARD=CLUES+'/room-board?lang=en'

class RoomBoard(unittest.TestCase):
    def test_live_members(self):
        with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
            def host(data):
                print('Starting fixed room',flush=True)
                proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],
                 cwd=ROOT,stdout=subprocess.PIPE,text=True,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site','DG_FIXED_ROOM_PRIVATE_DIR':data})
                self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
                return proc,json.loads(proc.stdout.readline())['origin']
            proc,origin=host(directory)
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            counts=[]
            def visitor(name,second=False,join=True):
                print('Opening room and board for',name,flush=True)
                ctx=browser.new_context(viewport={'width':390 if second else 900,'height':800},has_touch=second)
                p=ctx.new_page()
                frames=[]
                counts.append(frames)
                p.on('websocket',lambda s:s.on('framereceived',lambda body:frames.append(json.loads(body)['type'])))
                p.goto(origin+'/development/quiet-hall/rehearsal?lang=en')
                p.locator('#rehearsal-entry').click();p.locator('#sample-enter').click()
                p.locator('#room-name').fill(name);p.locator('#room-join').click()
                with ctx.expect_page() as tab:p.locator('[data-room-recovery] a').click()
                tab.value.get_by_role('button',name='Sign in as second applicant' if second else 'Sign in as local test applicant',exact=True).click()
                tab.value.close()
                if join:
                    p.locator('#room-join').click()
                    expect(p.locator('#room-peers li').first).to_be_visible()
                with ctx.expect_page() as tab:p.locator('[data-room-board]').click()
                print('Opened board for',name,flush=True)
                return p,tab.value
            def share(page,index):
                page.locator('select').select_option(index=index)
                page.get_by_role('button',name='Share with the room').click()
                expect(page.locator('[data-board]')).to_be_visible()
            def renew(p):
                p.locator('#room-join').click();expect(p.locator('#room-status')).to_contain_text('presence is confirmed')
            def read_sources(page):
                page.goto(origin+CLUES+'?lang=en')
                for article in page.locator('article').all():
                    with page.context.expect_page() as reader:article.get_by_text('Open this version and segment').click()
                    note=reader.value;expect(note.locator('blockquote')).to_be_visible()
                    note.get_by_text('Read the stop notes and their references').click()
                    self.assertTrue(note.locator('a[href^="https://"]').count()>0)
                    note.close()
            solo=browser.new_page()
            self.assertEqual(solo.goto(origin+BOARD).status,403)
            read_sources(solo);solo.close()
            print('Solo sources passed',flush=True)
            a,ab=visitor('A');b,bb=visitor('B',True)
            expect(ab.locator('select option')).to_have_count(2)
            share(ab,0);bb.bring_to_front()
            expect(bb.locator('[data-board] li')).to_contain_text('Room member',timeout=18000)
            share(bb,1);ab.bring_to_front()
            expect(ab.locator('[data-board] li')).to_have_count(2,timeout=18000)
            fields=ab.locator('form').evaluate('(form)=>Object.fromEntries(new FormData(form))')
            def submit(page,data):
                return page.request.post(origin+BOARD,form=data,headers={'Origin':origin,'Sec-Fetch-Site':'same-origin'},max_redirects=0).status
            self.assertEqual(submit(ab,fields),303)
            self.assertEqual(submit(bb,fields),409)
            self.assertEqual(a.request.post(origin+'/development/disconnect',headers={'origin':origin}).status,204)
            expect(a.locator('#room-join')).to_have_text('Retry joining')
            self.assertEqual(submit(ab,fields),403)
            ab.reload();expect(ab.get_by_text('Join a room first.')).to_be_visible()
            renew(a);ab.get_by_text('Reload the board').click()
            expect(ab.locator('[data-board] li')).to_have_count(2)
            self.assertEqual(submit(ab,fields),409)
            share(ab,0);expect(ab.locator('[data-board] li')).to_have_count(2)
            # A second login for the same applicant is not the active room connection.
            duplicate,blocked=visitor('A2',join=False)
            expect(blocked.get_by_text('Join a room first.')).to_be_visible()
            b.locator('#room-leave').click();self.assertEqual(bb.reload().status,403)
            for room_page in (a,b,duplicate):room_page.context.close()
            proc.terminate();proc.wait()
            proc,origin=host(directory)
            a2,restored=visitor('A')
            expect(restored.locator('[data-board] li')).to_have_count(2)
            expect(restored.locator('[data-board] li').filter(has_text='You')).to_have_count(1)
            expect(restored.locator('[data-board] li').filter(has_text='Room member')).to_have_count(1)
            data={'receivedWebSocketFrames':[len(stream) for stream in counts],'originalClues':2,'reciprocalExchange':True,
                  'soloSourcesRead':2,'duplicateShareCount':2,'sameSubjectOtherSessionDenied':True,'memberDropRevoked':True,
                  'otherMemberFormStatus':409,'oldMembershipFormStatus':409,'sameAccountRejoined':True,'restoredAfterHostRestart':2}
            print('Checked membership and restart',flush=True)
            if output:=os.environ.get('DG_BOARD_OUT'):
                out=Path(output);out.mkdir(parents=True,exist_ok=True)
                (out/'result.json').write_text(json.dumps(data,indent=2))
                restored.screenshot(path=out/'restored-board.png')
            browser.close()

if __name__=='__main__':unittest.main()
