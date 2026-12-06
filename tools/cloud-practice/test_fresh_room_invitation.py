"""Public invitation to explicit login, pairing, quiet hall, recovery and departure."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory


class FreshInvitation(unittest.TestCase):
    def test_guest_journey(self):
        self.journey(main_site=False)

    def test_main_site_mobile_invitation(self):
        self.journey(main_site=True)

    def journey(self, main_site):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:
            self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html'
            shell.write_text(directory.DirectoryHistoryTest().gate_shell())
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-' if main_site else str(shell)],
                    cwd=directory.ROOT,stdout=subprocess.PIPE,text=True,
                    env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site' if main_site else 'sign-in'})
            self.addCleanup(proc.stdout.close)
            self.addCleanup(proc.wait)
            self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                sender=browser.new_context(reduced_motion='reduce')
                stranger=browser.new_context(has_touch=True,is_mobile=True,locale='zh-CN',viewport={'width':390,'height':844},
                                             reduced_motion='reduce')
                stranger.grant_permissions([],origin=origin)
                a,b=sender.new_page(),stranger.new_page()
                def act(control):
                    control.page.bring_to_front()
                    expect(control).to_be_visible(timeout=16000)
                    expect(control).to_be_enabled()
                    if main_site and control.page.context==stranger:
                        control.tap()
                    else:
                        control.press('Enter')
                def login(page,second=False):
                    if main_site:
                        name='Sign in as second applicant' if second else 'Sign in as local test applicant'
                        act(page.get_by_role('button',name=name,exact=True))
                        expect(page.locator('body')).to_contain_text('Signed in.')
                        return
                    act(page.get_by_role('button',name='Start a new local development session'))
                    expect(page.locator('body')).to_contain_text('Local session ready')
                def join(page,name):
                    page.locator('#room-name').fill(name)
                    act(page.locator('#room-join'))
                    expect(page.locator('#room-status')).to_contain_text('presence is confirmed',timeout=15000)
                pair=lambda p:p.locator('[data-walk-pair]')
                roster=lambda p:p.locator('#room-peers li')
                if main_site:
                    a.goto(origin+'/?lang=en')
                    with sender.expect_page() as popup:
                        act(a.locator('[data-main-login]'))
                    login(popup.value)
                    popup.value.close()
                    for selector in ['[data-world-entry]','[data-world-chapters]','#emei [data-gate]',
                                     '[data-chapter-guide]','[data-room-entry]']:
                        act(a.locator(selector))
                else:
                    a.goto(origin+'/en/login');login(a)
                    a.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                join(a,'Lotus')
                invitation=a.locator('[data-room-invite]').get_attribute('href')
                self.assertEqual(set(parse_qs(urlsplit(invitation).query)),{'site','point','lang','view','scene','stop','room'})
                self.assertEqual(stranger.cookies(),[])
                opened=[]
                b.on('websocket',lambda socket:opened.append(socket))
                checks=[]
                b.on('response',lambda response:checks.append(response.status) if
                     response.url==origin+'/development/room-session' else None)
                b.goto(invitation)
                expected={'site':['DG-01'],'point':['huazang'],'lang':['en'],'view':['text'],
                          'scene':['gate'],'stop':['inside'],'room':['huazang-preview']}
                if main_site:
                    self.assertEqual(urlsplit(invitation).path,'/monastery/earth/sites/DG-01/room/huazang')
                self.assertEqual(parse_qs(urlsplit(invitation).query),expected)
                permissions=b.evaluate("Promise.all(['geolocation','camera','microphone'].map(async name=>(await navigator.permissions.query({name})).state))")
                self.assertEqual(permissions,['denied']*3)
                for lang in ['zh','en']:
                    act(b.locator('#gate-observation-share a[lang='+lang+']'))
                    expected['lang']=[lang]
                    expect(b.locator('#gate-invite-arrival')).to_be_visible()
                    self.assertEqual(parse_qs(urlsplit(b.url).query),expected)
                    self.assertEqual(urlsplit(b.url).path,urlsplit(invitation).path)
                    self.assertEqual(len(opened),0)
                    if main_site:
                        expect(b.locator('html')).to_have_attribute('lang','zh-CN' if lang=='zh' else 'en')
                        if path:=os.environ.get('DG_FRESH_INVITE_OUT'):
                            folder=Path(path);folder.mkdir(exist_ok=True,parents=True)
                            b.screenshot(path=str(folder/(lang+'-main-site-arrival.png')))
                invitation=b.url
                expect(b.locator('#room-status')).to_contain_text('Huazang invitation')
                expect(b.locator('[data-room-recovery] a')).to_be_visible()
                self.assertEqual(stranger.cookies(),[])
                act(b.locator('#room-join'))
                expect(b.locator('#room-status')).to_contain_text('Sign in first')
                self.assertEqual(len(opened),0)
                with stranger.expect_page() as popup:
                    act(b.locator('[data-room-recovery] a'))
                login(popup.value,second=True)
                self.assertEqual(b.url,invitation)
                self.assertEqual(len(opened),0)
                expect(roster(a)).to_have_count(1)
                # A pending session check cannot admit someone who has already chosen solo.
                network=stranger.new_cdp_session(b)
                network.send('Network.enable')
                network.send('Network.emulateNetworkConditions',dict(offline=False,latency=4000,
                                                                     downloadThroughput=-1,uploadThroughput=-1))
                with b.expect_request('**/development/room-session'):
                    act(b.locator('#room-join'))
                with b.expect_event('requestfailed',predicate=lambda request:request.url.endswith('/development/room-session')):
                    act(b.locator('[data-room-recovery] button'))
                network.send('Network.emulateNetworkConditions',dict(offline=False,latency=0,
                                                                     downloadThroughput=-1,uploadThroughput=-1))
                expect(b.get_by_role('button',name='Leave quietly and return')).to_be_visible()
                expect(roster(a)).to_have_count(1)
                self.assertEqual(len(opened),0)
                act(b.get_by_role('button',name='Leave quietly and return'))
                join(b,'Cedar')
                expect(roster(a)).to_have_count(2)
                pair(a).get_by_role('combobox').select_option(label='Cedar')
                act(pair(a).get_by_role('button',name='Invite to pair'))
                expect(b.locator('[data-walk-meetup]')).to_be_hidden()
                act(pair(b).get_by_role('button',name='Accept invitation'))
                expect(pair(a)).to_contain_text('pairing accepted')
                end=pair(b).get_by_role('button',name='End pairing')
                expect(end).to_be_visible()
                if os.environ.get('DG_PAIR_FOCUS_BEFORE'):
                    self.assertEqual(b.evaluate('document.activeElement.tagName'),'BODY')
                    print(json.dumps({'afterAcceptFocus':'BODY','emulatedTouch':main_site}),flush=True)
                    browser.close()
                    return
                expect(end).to_be_focused()
                b.keyboard.press('Enter')
                expect(pair(a)).to_contain_text('pairing ended')
                expect(pair(b).get_by_role('combobox')).to_be_focused()
                pair(a).get_by_role('combobox').select_option(label='Cedar')
                act(pair(a).get_by_role('button',name='Invite to pair'))
                act(pair(b).get_by_role('button',name='Accept invitation'))
                expect(pair(a)).to_contain_text('pairing accepted')
                for page in (a,b):
                    act(page.locator('[data-courtyards] button[data-zone=hall]'))
                    act(page.locator('[data-quiet-hall]').get_by_role('button',name='Private sitting'))
                    act(page.get_by_role('button',name='Start private practice',exact=True))
                    act(page.locator('[data-quiet-seats] [data-seat=ready]'))
                expect(a.locator('[data-quiet-seats] li')).to_have_count(2)
                self.assertEqual(b.request.post(origin+'/development/disconnect',headers={'origin':origin}).status,204)
                expect(roster(a)).to_have_count(1)
                expect(b.locator('#room-join')).to_have_text('Retry joining')
                join(b,'Cedar')
                expect(b.locator('[data-courtyards]')).to_have_attribute('data-zone','hall')
                expect(pair(b)).to_contain_text('Currently walking alone')
                expect(b.locator('[data-quiet-seats] li')).to_have_count(1)
                act(b.locator('#room-leave'))
                expect(roster(a)).to_have_count(1)
                act(a.locator('#room-leave'))
                expect(roster(a)).to_have_count(0)
                self.assertIn(401,checks)
                self.assertGreaterEqual(sum(200<=code<300 for code in checks),2)
                print(json.dumps(dict(host='main-site' if main_site else 'legacy',recipientLocale='zh-CN',
                    languageRoundTrip=['en','zh','en'],permissions=permissions,location=expected,roomAdmissionResponseCodes=checks,chromium=browser.version,publicInvitationWithoutCookie=True,
                    wsBeforeManualJoin=0,detachedSignInRetainedInvitation=True,explicitPairConsent=True,focusedEndAfterAcceptance=True,keyboardWithdrawalAndFreshConsent=True,
                    bothStartedPrivateTimersAndSharedReady=True,disconnectedAndReauthenticated=True,
                    restoredPlace='hall',previousPairAndSharedSeatNotResumed=True,bothLeft=True)))
                browser.close()


if __name__=='__main__':
    unittest.main()
