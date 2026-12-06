"""Room retry and explicit map departure must restore different public contexts."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit,parse_qs

from playwright.sync_api import expect,sync_playwright


class WaypointReentry(unittest.TestCase):
    def test_room_retry_and_departure(self):
        root=Path(__file__).resolve().parents[2]
        service=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],
              cwd=root,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(service.stdout.close);self.addCleanup(service.wait);self.addCleanup(service.terminate)
        origin=json.loads(service.stdout.readline())['origin']
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            a=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
            b=browser.new_page()
            for page,name in [(a,'second applicant'),(b,'local test applicant')]:
                page.goto(origin+'/en/login');page.get_by_role('button',name='Sign in as '+name,exact=True).click()
                expect(page.locator('body')).to_contain_text('Signed in.')
            query='?site=DG-01&point=huazang&lang=en&scene=gate&stop=inside&room=huazang-preview&view=text'
            fixed='/monastery/earth/sites/DG-01/room/huazang'
            b.goto(origin+'/preview/globe'+query)
            invitation=b.locator('[data-room-invite]').get_attribute('href')
            self.assertEqual(urlsplit(invitation).path,fixed)
            opened=[]
            a.on('websocket',lambda socket:opened.append(urlsplit(socket.url).path))
            a.goto(invitation)
            def join(page,name):
                page.bring_to_front();page.locator('#room-name').fill(name)
                page.locator('#room-join').click()
                expect(page.locator('#room-status')).to_contain_text('presence is confirmed')
            def count(page,n):
                page.bring_to_front();expect(page.locator('#room-peers li')).to_have_count(n)
            join(b,'Lotus');join(a,'Cedar');count(b,2)
            # Actual retry keeps this entrance, whereas choosing a new point retires it.
            self.assertEqual(a.request.post(origin+'/development/disconnect',headers={'origin':origin}).status,204)
            a.bring_to_front();expect(a.locator('#room-join')).to_have_text('Retry joining')
            count(b,1);self.assertEqual(a.url,invitation)
            a.bring_to_front();a.locator('#room-join').tap();count(b,2)
            expect(b.locator('#room-peers li').filter(has_text='Cedar')).to_have_count(1)
            a.bring_to_front();a.locator('#sample-exit').tap();count(b,1)
            before=len(opened)
            def location(page,site,stop=None):
                page.bring_to_front()
                page.wait_for_url('**/preview/globe?**')
                params=parse_qs(urlsplit(page.url).query)
                self.assertEqual(params.get('site'),[site]);self.assertEqual(params.get('stop'),[stop] if stop else None)
                self.assertNotIn('room',params);self.assertNotIn('event',params)
                expect(page.locator('#gate-invite-arrival')).to_have_count(0)
                return params
            outside=location(a,'DG-01','outside')
            a.reload();location(a,'DG-01','outside')
            expect(a.locator('#social')).to_be_hidden()
            a.locator('#sample-enter').tap()
            expect(a.locator('#room-join')).to_be_enabled()
            self.assertEqual(len(opened),before)
            join(a,'Cedar');count(b,2)
            a.bring_to_front();a.locator('button[data-point=huazang]').tap()
            expect(a.locator('#room-status')).to_contain_text('presence is confirmed');count(b,2)
            # A fresh fixed-room visit also exits directly to another map site.
            a.goto(invitation);count(b,1);join(a,'Cedar');count(b,2)
            a.bring_to_front();a.locator('#sites button[data-site=DG-02]').tap();count(b,1)
            away=location(a,'DG-02');a.reload();location(a,'DG-02')
            expect(a.locator('#social')).to_be_hidden()
            # Leaving an event invitation for a different map point clears its destination.
            a.goto(origin+'/preview/globe'+query+'&event=event-1893456000')
            expect(a.locator('#gate-invite-arrival')).to_be_visible()
            event_opens=len(opened)
            a.locator('#sample-exit').tap();location(a,'DG-01','outside')
            self.assertEqual(len(opened),event_opens)
            a.locator('#sample-enter').tap();join(a,'Cedar');count(b,2)
            self.assertEqual(set(opened),{'/preview/globe/room'})
            a.bring_to_front();a.locator('#room-leave').tap();count(b,1)
            b.locator('#room-leave').click();count(b,0)
            print(json.dumps(dict(chromium=browser.version,original=urlsplit(invitation).path,outside=outside,
                newSite=away,originalNicknameAfterRetry='Cedar',samePointRetainedMembership=True,
                roomPaths=opened,finalObservers=0,eventEntryOpenedBeforeDeparture=False)))
            browser.close()
