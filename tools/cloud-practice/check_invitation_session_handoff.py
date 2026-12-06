"""Check a fixed-room invitation across independent browser processes and an account change."""
import argparse
import json
import os
import shutil
import subprocess
from contextlib import ExitStack
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]

def run(ws,out,prior=None):
    with ExitStack() as stack:
        service=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-'],cwd=prior or ROOT,
            env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'},stdout=subprocess.PIPE,text=True)
        stack.callback(service.stdout.close);stack.callback(service.wait);stack.callback(service.terminate)
        origin=json.loads(service.stdout.readline())['origin']
        pw=stack.enter_context(sync_playwright())
        # Each process starts with an independent, empty browser profile.
        browsers=[pw.chromium.launch(executable_path=shutil.which('chromium')) for _ in range(3)]
        for browser in browsers:stack.callback(browser.close)
        host,first,second=[browser.new_context().new_page() for browser in browsers]
        def login(page,account):
            page.goto(origin+'/en/login')
            page.get_by_role('button',name='Sign in as '+account,exact=True).click()
            expect(page.locator('body')).to_contain_text('Signed in.')
        def join(page,name):
            page.locator('#room-name').fill(name)
            page.locator('#room-join').click()
            expect(page.locator('#room-status')).to_contain_text('presence is confirmed',timeout=15000)
        def pair(host,other,name,repeat=False):
            host.bring_to_front()
            panel=host.locator('[data-walk-pair]')
            panel.get_by_role('combobox').select_option(label=name)
            panel.get_by_role('button',name='Invite again' if repeat else 'Invite to pair').click()
            other.bring_to_front()
            other.locator('[data-walk-pair]').get_by_role('button',name='Accept invitation').click()
            expect(panel).to_contain_text('pairing accepted')
        roster=host.locator('#room-peers li')
        login(host,'local test applicant')
        host.goto(origin+'/?lang=en')
        for sel in ['[data-world-entry]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]','[data-room-entry]']:
            host.locator(sel).click()
        join(host,'Lotus')
        invite=host.locator('[data-room-invite]').get_attribute('href')
        result={'engine':'Chromium '+browsers[0].version,'independentBrowserProcesses':3,'noScript':[]}
        def save():out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        for lang in ['en','zh']:
            nojs=browsers[2].new_context(java_script_enabled=False)
            p=nojs.new_page()
            sockets=[]
            p.on('websocket',lambda ws:sockets.append(ws))
            p.goto(invite.replace('lang=en','lang='+lang))
            notice=p.locator('[data-room-noscript]')
            if not prior:expect(notice).to_be_visible()
            notice_present=notice.count()==1
            p.locator('noscript [data-room-guide]').click()
            assert parse_qs(urlsplit(p.url).query)['lang']==[lang]
            expect(p.locator('#guide-sources')).to_be_visible()
            p.locator('[data-room-entry]').click()
            p.locator('noscript [data-world-return]').click()
            expect(p.locator('[data-world-chapters]')).to_be_visible()
            expect(roster).to_have_count(1)
            assert not sockets
            result['noScript'].append(dict(lang=lang,explicitStatus=notice_present,guideReturned=True,worldReturned=True,sockets=0))
            nojs.close();save()
        for page in (first,second):
            page.goto(invite)
            expect(page.locator('#room-peers li')).to_have_count(0)
            sign=page.context.new_page();login(sign,'second applicant');sign.close()
        join(first,'First browser')
        pair(host,first,'First browser')
        second.locator('#room-name').fill('Second browser')
        second.locator('#room-join').click()
        expect(second.locator('#room-status')).to_contain_text('another tab' if prior else 'another tab or browser')
        first.locator('#room-leave').click()
        expect(roster).to_have_count(1)
        join(second,'Second browser')
        expect(second.locator('[data-walk-pair]')).to_contain_text('Currently walking alone')
        pair(host,second,'Second browser',repeat=True)
        second.locator('[data-courtyards] [data-zone=hall]').click()
        second.locator('[data-quiet-hall]').get_by_role('button',name='Private sitting').click()
        second.get_by_role('button',name='Start private practice',exact=True).click()
        second.locator('[data-quiet-seats] [data-seat=ready]').click()
        expect(second.locator('[data-quiet-seats] li')).to_have_count(1)
        result.update(duplicateJoinRefused=True,explicitLeaveReleasedSeat=True,newBrowserNeededConsent=True)
        switch=second.context.new_page();login(switch,'local reviewer');switch.close()
        expect(roster).to_have_count(1,timeout=10000)
        expect(second.locator('#room-status')).to_contain_text('Session changed')
        retained=second.locator('#room-name').input_value()
        result['oldDisplayNameRetained']=bool(retained)
        if prior:
            assert retained=='Second browser'
            save();return
        assert retained==''
        expect(second.locator('#room-peers li')).to_have_count(0)
        join(second,'New account')
        expect(second.locator('[data-walk-pair]')).to_contain_text('Currently walking alone')
        second.locator('[data-courtyards] [data-zone=hall]').click()
        expect(second.locator('[data-quiet-seats] li')).to_have_count(0)
        second.locator('#room-leave').click()
        expect(roster).to_have_count(1)
        # Reopen the departed account's session with scripting disabled.
        # Keep these synthetic fixture cookies in process memory only.
        plain=browsers[2].new_context(java_script_enabled=False,storage_state=second.context.storage_state())
        p=plain.new_page();connections=[]
        p.on('websocket',lambda ws:connections.append(ws))
        p.goto(invite);expect(p.locator('[data-room-noscript]')).to_be_visible()
        p.locator('noscript [data-room-guide]').click();p.locator('[data-room-entry]').click()
        expect(p.locator('[data-room-noscript]')).to_be_visible()
        assert not connections
        expect(roster).to_have_count(1)
        plain.close()
        result['signedInScriptFreeReturnAfterLeaving']={'membersLeft':1,'sockets':0}
        host.locator('#room-leave').click()
        expect(roster).to_have_count(0)
        result.update(newAccountJoinedManually=True,acceptedPairInherited=False,readySeatInherited=False,finalMembers=0)
        save()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ws',required=True);parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--prior',type=Path)
    run(**vars(parser.parse_args()))
