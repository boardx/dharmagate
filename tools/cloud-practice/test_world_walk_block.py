"""Exercise opt-in pairing and a bilateral block on the fixed room's real browser entry."""
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import unittest

from playwright.sync_api import expect,sync_playwright


class WalkBlock(unittest.TestCase):
    def test_desktop_touch_and_rejoin(self):
        ws=os.environ['DG_FIXED_ROOM_WS']
        with sync_playwright() as pw:
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-'],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin'];browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            frames={}
            def visit(name,touch):
                page=browser.new_page(has_touch=touch,is_mobile=touch,viewport={'width':390 if touch else 850,'height':760})
                page.add_init_script("""const Peer=RTCPeerConnection;window.peerLinks=[];
                   window.RTCPeerConnection=class extends Peer{constructor(...args){super(...args);peerLinks.push(this)}};""")
                frames[name]=[]
                def opened(socket):
                    socket.on('framereceived',lambda raw:frames[name].append(json.loads(raw)))
                page.on('websocket',opened)
                page.goto(origin+'/development/quiet-hall/rehearsal?lang=en')
                page.locator('#rehearsal-entry').click()
                page.locator('#sample-enter').click()
                page.locator('#room-name').fill(name);page.locator('#room-join').click()
                return page
            a=visit('A',False);b=visit('B',True);c=visit('C',False)
            ap=a.locator('[data-walk-pair]');bp=b.locator('[data-walk-pair]')
            ap.get_by_role('combobox').select_option(label='B')
            ap.get_by_role('button',name='Invite to pair').click()
            bp.get_by_role('button',name='Decline invitation').tap()
            expect(ap.get_by_role('status')).to_contain_text('declined')
            b.locator('[data-courtyards] [data-zone=tea]').tap()
            expect(bp.get_by_role('button',name='Accept invitation')).to_be_hidden()
            # Roster updates after a decline must not open another prompt.
            b.locator('[data-move=east]').tap()
            expect(bp.get_by_role('status')).to_contain_text('declined')
            expect(bp.get_by_role('button',name='Accept invitation')).to_be_hidden()
            self.assertTrue(all(not m.get('walkPair') for m in frames['C']))
            ap.get_by_role('combobox').select_option(label='C')
            expect(ap.get_by_role('button',name='Invite to pair',exact=True)).to_be_visible()
            ap.get_by_role('combobox').select_option(label='B')
            ap.get_by_role('button',name='Invite again').click()
            bp.get_by_role('button',name='Accept invitation').tap()
            expect(ap.get_by_role('status')).to_contain_text('accepted')
            bp.get_by_role('button',name='End pairing').tap()
            expect(ap.get_by_role('status')).to_contain_text('ended')
            ap.get_by_role('button',name='Invite to pair').click()
            bp.get_by_role('button',name='Accept invitation').tap()
            # Isolate the pair's voice links from the unaffected observer's own peers.
            c.locator('#room-leave').click()
            for p in [a,b]:
                p.locator('#room-voice').get_by_role('button',name='开始收听（不开麦）').click()
                p.wait_for_function("()=>peerLinks.length && peerLinks.some(pc=>pc.connectionState!=='closed')")
            bp.get_by_role('button',name='Block pairing, chat and voice',exact=False).tap()
            for p,panel,other in [(a,ap,'B'),(b,bp,'A')]:
                expect(panel.get_by_role('status')).to_contain_text('ended')
                expect(panel.locator('option').filter(has_text=re.compile('^'+other+'$'))).to_have_count(0)
                p.wait_for_function("()=>peerLinks.every(pc=>pc.connectionState==='closed')")
            c.locator('#room-join').click()
            # Both clients share a zone and send; only the sender and unaffected peer see each post.
            for p in (a,b,c):
                p.locator('[data-courtyards] [data-zone=tea]').click()
                chat=p.locator('[data-courtyard-chat]')
                chat.get_by_role('button',name='Join zone chat').click()
                expect(chat.get_by_role('textbox',name='Zone message')).to_be_enabled()
            for sender,author,other in [(a,'A',b),(b,'B',a)]:
                message='Room test '+author
                chat=sender.locator('[data-courtyard-chat]')
                chat.get_by_role('textbox').fill(message);chat.get_by_role('button',name='Send',exact=True).click()
                expect(chat.locator('li').filter(has_text=message)).to_have_count(1)
                expect(c.locator('[data-courtyard-chat] li').filter(has_text=message)).to_have_count(1)
                expect(other.locator('[data-courtyard-chat] li').filter(has_text=message)).to_have_count(0)
            b.locator('#room-leave').tap();b.locator('#room-join').tap()
            expect(bp.get_by_role('status')).to_contain_text('alone')
            expect(bp.locator('option').filter(has_text=re.compile('^A$'))).to_have_count(0)
            cp=c.locator('[data-walk-pair]')
            for who in ['A','B']:expect(cp.locator('option').filter(has_text=re.compile('^'+who+'$'))).to_have_count(1)
            transitions={}
            for name,stream in frames.items():
                states=[]
                for m in stream:
                    if m['type']=='state':
                        state=(m.get('walkPair') or {}).get('state','alone')
                        if not states or states[-1]!=state:states.append(state)
                transitions[name]=states
            self.assertEqual(transitions['C'],['alone'])
            self.assertEqual(transitions['A'],['alone','pending','declined','pending','accepted','ended','pending','accepted','ended'])
            evidence={'entry':'built-in map from rehearsal handbook','receivedWebSocketFrames':{n:len(s) for n,s in frames.items()},
              'pairTransitions':transitions,'bilateralChatIsolationWithWitness':True,'differentTargetShowsFirstInvitation':True,'browser':browser.version,'independentContexts':3,'touchEmulation':True,'realWebSockets':True,
              'declinedBeforeExplicitReinvite':True,'endedThenPairedAgain':True,'blockClosedActivePair':True,
              'peerConnectionsClosedOnBothEnds':True,'rejoinPreservesBlock':True,'thirdParticipantSeesBoth':True}
            if out:=os.environ.get('DG_WALK_BLOCK_EVIDENCE'):
                folder=Path(out);folder.mkdir(parents=True,exist_ok=True)
                bp.screenshot(path=str(folder/'touch-after-return.png'))
                (folder/'result.json').write_text(json.dumps(evidence,indent=2))
            for page in (a,b,c):page.locator('#room-leave').click()
            browser.close()

if __name__=='__main__':unittest.main()
