"""Follow a real room departure through the map, model, text and translated return."""
import argparse
import json
import os
import shutil
import subprocess
from contextlib import ExitStack
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]

def check(ws, out, prior=None):
    with ExitStack() as stack:
        server = subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-'],cwd=prior or ROOT,
            env={**os.environ,'DG_HOME_BRAND_ENTRY':'1','DG_FIXED_ROOM_ADMISSION':'main-site'},
            stdout=subprocess.PIPE,text=True)
        stack.callback(server.stdout.close); stack.callback(server.wait); stack.callback(server.terminate)
        origin=json.loads(server.stdout.readline())['origin']
        pw=stack.enter_context(sync_playwright())
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        stack.callback(browser.close)
        results=[]
        for lang,touch in [('zh',True),('en',False)]:
            peer=browser.new_page()
            visitor=browser.new_page(viewport={'width':390 if touch else 1000,'height':820},is_mobile=touch,has_touch=touch)
            for page,name in [(peer,'local test applicant'),(visitor,'second applicant')]:
                page.goto(origin+'/en/login')
                page.get_by_role('button',name='Sign in as '+name,exact=True).click()
                expect(page.locator('body')).to_contain_text('Signed in.')
            peer.goto(origin+'/?lang='+lang)
            for selector in ['.dg-brand-card[href^="/world"]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]','[data-room-entry]']:
                peer.locator(selector).first.click()
            invitation=peer.locator('[data-room-invite]').get_attribute('href')
            peer.locator('#room-name').fill('Lotus')
            peer.locator('#room-join').click()
            expect(peer.locator('#room-peers li')).to_have_count(1)
            sockets=[]
            visitor.on('websocket',lambda ws:sockets.append(urlsplit(ws.url).path))
            def go(selector):
                loc=visitor.locator(selector).first
                loc.tap() if touch else loc.press('Enter')
            for stop in ['caotang','jingye','baithka','caves']:
                visitor.goto(invitation)
                visitor.locator('#room-name').fill('Cedar')
                go('#room-join')
                expect(peer.locator('#room-peers li')).to_have_count(2)
                socket_count=len(sockets)
                site='DG-03' if stop in ('caotang','jingye') else 'DG-28'
                if site=='DG-03':
                    go('#map-unlocated-entry')
                    visitor.locator('#unlocated-site-choice').select_option(site)
                    go('#unlocated-sites button')
                    focus='unlocated'
                else:
                    go('#sites button[data-site=DG-28]')
                    focus='list'
                expect(peer.locator('#room-peers li')).to_have_count(1)
                visitor.wait_for_url('**/preview/globe?**')
                visitor.locator('#search').fill(site)
                visitor.wait_for_url(lambda u:parse_qs(urlsplit(u).query).get('q')==[site])
                go('[data-site-archive="'+site+'"]')
                if site=='DG-03':
                    go('[data-tower-quick="'+stop+'"]')
                    go('[data-tower-right]')
                    pose='1w'
                    go('[data-zhongnan-read="'+stop+'"]')
                    reading='[data-zhongnan-return]'
                else:
                    go('[data-trail-entry=baithka]')
                    if stop=='caves':go('[data-trail-next]')
                    go('[data-trail-view]')
                    pose=stop+'-plan'
                    go('[data-trail-reading]')
                    reading='[data-bihar-return]'
                expect(visitor.locator('blockquote')).to_be_visible()
                go('[data-directory-language]')
                go(reading)
                state=parse_qs(urlsplit(visitor.url).query)
                assert state.get('tower' if site=='DG-03' else 'trail')==[pose],(stop,state)
                go('[data-map-return]')
                visitor.wait_for_url('**/preview/globe?**')
                params=lambda:parse_qs(urlsplit(visitor.url).query)
                assert params()['site']==[site] and params()['q']==[site],params()
                arrival_focus=params()['focus']
                if not prior:assert arrival_focus==[focus],params()
                saved=params()['mapState']
                selector='#unlocated-site-choice' if focus=='unlocated' else '#sites [data-site="'+site+'"]'
                if not prior:expect(visitor.locator(selector)).to_be_focused()
                visitor.get_by_role('link',name='English' if lang=='en' else '中文',exact=True).first.click()
                visitor.wait_for_url(lambda s:parse_qs(urlsplit(s).query).get('lang')==[lang])
                returned=params()
                if prior:
                    assert returned.get('focus')!=[focus] and returned.get('mapState')!=saved
                    out.write_text(json.dumps({'site':site,'selectedControl':focus,'focusAfterRoomDeparture':arrival_focus,'focusAfter':returned.get('focus'),
                        'hadMapState':bool(saved),'hasMapStateAfter':'mapState' in returned},indent=2))
                    return
                assert returned.get('focus')==[focus] and returned.get('mapState')==saved,returned
                expect(visitor.locator(selector)).to_be_focused()
                assert returned.get('q')==[site] and returned.get('site')==[site]
                assert 'room' not in returned and 'event' not in returned
                expect(visitor.locator('#social')).to_be_hidden()
                assert len(sockets)==socket_count
                results.append(dict(lang=lang,touch=touch,site=site,stop=stop,pose=pose,focus=focus,
                    remainingPeers=1,mapStatePreserved=True,explicitRejoinRequired=True))
                out.write_text(json.dumps({'chromium':browser.version,'cases':results},indent=2)+'\n')
            peer.locator('#room-leave').click()
            expect(peer.locator('#room-peers li')).to_have_count(0)
            peer.close();visitor.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ws',required=True)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--prior',type=Path)
    check(**vars(parser.parse_args()))
