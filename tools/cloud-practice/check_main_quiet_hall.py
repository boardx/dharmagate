"""Development check for the signed-in quiet hall, including its independent observer."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]

class MainHall(unittest.TestCase):
    def test_optional_actions_and_sources(self):
        server = subprocess.Popen(
            ['node', 'tools/cloud-practice/fixed-room-preview.mjs', os.environ['DG_FIXED_ROOM_WS'], '-'],
            cwd=ROOT, stdout=subprocess.PIPE, text=True, env={**os.environ, 'DG_FIXED_ROOM_ADMISSION': 'main-site'})
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        origin = json.loads(server.stdout.readline())['origin']
        pw = self.enterContext(sync_playwright())
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
        self.addCleanup(browser.close)
        pages = []
        for idx, (lang, role) in enumerate([('en','Participant'), ('zh','Observer')]):
            page = browser.new_page(has_touch=bool(idx), viewport={'width': 390 if idx else 990, 'height': 840})
            pages.append(page)
            page.goto(origin+'/en/login')
            account = 'Sign in as second applicant' if idx else 'Sign in as local test applicant'
            page.get_by_role('button', name=account, exact=True).click()
            page.goto(origin+'/monastery/earth/sites/DG-01/guide/huazang?lang='+lang)
            page.locator('[data-room-entry]').click()
            self.assertIn('/monastery/earth/sites/DG-01/room/huazang?',page.url)
            page.locator('[data-courtyards] [data-zone=hall]').click()
            hall = page.locator('[data-quiet-hall]')
            expect(hall.get_by_role('button',name='安静观礼' if idx else 'Observe quietly')).to_have_attribute('aria-pressed','true')
            page.locator('#room-name').fill(role)
            pending = []
            page.route('**/preview/globe/globe-practice-client.js', lambda route: pending.append(route))
            page.locator('#room-join').click()
            expect(page.locator('#room-peers li')).to_have_count(idx+1)
            # The room is already loading the timer. Make a hall choice before the module arrives.
            sit = hall.get_by_role('button',name='个人静坐' if idx else 'Private sitting',exact=True)
            sit.press('Enter')
            if idx:
                hall.get_by_role('button',name='退出静殿到前庭').press('Enter')
            for _ in range(100):
                if pending:break
                page.wait_for_timeout(30)
            self.assertEqual(len(pending),1)
            pending[0].continue_()
            timer_heading = page.locator('#shared-practice h3').first
            expect(timer_heading).to_be_attached()
            if idx:
                expect(page.locator('[data-courtyards] button[data-zone=court]')).to_be_focused()
                page.locator('[data-courtyards] [data-zone=hall]').click()
            else:
                expect(timer_heading).to_be_focused()
                hall.get_by_role('button',name='Observe quietly').click()
        a,b = pages
        hall=a.locator('[data-quiet-hall]')
        def action(name):hall.get_by_role('button',name=name,exact=True).click()
        watcher=b.locator('[data-hall-observers]')
        expect(watcher).to_be_hidden()
        action('Join palms')
        expect(hall.get_by_role('status')).to_contain_text('room confirmed')
        expect(watcher).to_contain_text('Participant')
        hall.locator('summary').click()
        with a.expect_popup() as opened:
            hall.locator('details a').click()
        source=opened.value
        expect(source.locator('#guide-sources')).to_be_in_viewport()
        self.assertTrue(source.url.endswith('#guide-sources'))
        expect(source.locator('#guide-sources')).to_contain_text('Emeishan municipal government')
        source.close()
        expect(watcher).to_contain_text('Participant')
        with a.expect_popup() as opened:
            hall.locator('a[href*="/quiet-hall/program"]').click()
        card=opened.value
        card.get_by_role('link',name='Greeting',exact=True).click()
        expect(card.get_by_role('heading',name='Source card')).to_be_visible()
        expect(card.locator('main')).to_contain_text('Material ID greeting')
        card.close()
        q=b.get_by_role('button',name='静默模式',exact=True)
        q.tap();expect(watcher).to_be_hidden()
        q.tap();expect(watcher).to_contain_text('Participant')
        action('Private sitting')
        expect(watcher).to_be_hidden()
        timer=a.locator('#shared-practice')
        timer.get_by_role('button',name='Start private practice',exact=True).click()
        expect(timer.get_by_role('button',name='Pause private practice',exact=True)).to_be_enabled()
        action('Leave for the forecourt')
        expect(a.locator('[data-courtyards] [data-zone=court]')).to_be_focused()
        a.locator('[data-courtyards] [data-zone=hall]').click()
        expect(hall.get_by_role('button',name='Observe quietly')).to_have_attribute('aria-pressed','true')
        action('Join palms');expect(watcher).to_contain_text('Participant')
        a.locator('#room-leave').click();expect(watcher).to_be_hidden()
        expect(b.locator('#room-peers li')).to_have_count(1)
        result={'browser':browser.version,'canonicalRoom':True,'authenticatedParticipants':2,'languages':['en','zh'],
                'realNewVisitorInterviews':0,'senderAcknowledged':True,'independentObserver':True,'quietObserverHidden':True,
                'pendingTimerFocus':True,'lateTimerAfterExitKeptFocus':True,'privateSitting':True,'exitFocus':'court','sourcesKeptMembership':True,'sourceCard':'greeting'}
        print(json.dumps(result),flush=True)

if __name__=='__main__':unittest.main()
