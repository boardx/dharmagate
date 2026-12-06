"""Open malformed and closed invitations from a fresh browser profile on the local event host."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
HOST='tools/cloud-practice/baselines/development-r78/WORLD-2201/browser-host.mjs'


def exercise(root,ws):
    proc=subprocess.Popen(['node',HOST,ws],cwd=root,stdout=subprocess.PIPE,text=True)
    try:
        config=json.loads(proc.stdout.readline());origin=config['origin']
        with sync_playwright() as d:
            browser=d.chromium.launch(executable_path=shutil.which('chromium'))
            host=browser.new_page();host.context.add_cookies([{'url':origin,'name':'event-session','value':config['tokens']['host']}])
            host.goto(origin+'/admin/events?lang=zh')
            host.locator('[name=zh]').fill('到期恢复开发场次');host.locator('[name=en]').fill('Ended invitation check')
            host.locator('[name=start]').fill(datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:00'))
            host.get_by_role('button',name='创建带场活动').click()
            admin=host.url;host.get_by_role('button',name='开始活动').click()
            host.get_by_role('link',name='打开访客页').click()
            invite=host.get_by_role('link',name='进入同游房间').get_attribute('href').replace('lang=zh','lang=en')
            detail=urlsplit(host.url).path
            host.goto(admin);host.get_by_role('button',name='结束活动').click()
            guest=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            requests=[]
            guest.on('websocket',lambda ws:requests.append(urlsplit(ws.url).path))
            guest.goto(origin+invite)
            guest.locator('#room-join').click()
            link=guest.locator('[data-invite-event-return]')
            expect(link).to_have_attribute('href',detail+'?lang=en')
            link.click()
            expect(guest).to_have_url(origin+detail+'?lang=en')
            expect(guest.get_by_role('link',name='Enter the shared room')).to_have_count(0)
            expect(guest.get_by_role('link',name='Open the event collection')).to_be_visible()
            assert requests==[detail.replace('/events/','/event-rooms/')]
            base=invite.split('&event=')[0]
            for malformed in ['event=','event=invalid','event=event-1000000000&event=event-1000000001']:
                guest.goto(origin+base+'&lang=en&'+malformed)
                guest.locator('#room-join').click()
                expect(guest.locator('#room-status')).to_have_text('Invalid event link.')
                expect(link).to_have_attribute('href','/world/events?lang=en')
                assert len(requests)==1
            print(json.dumps({'closedRoomSocketPaths':requests,'closedEventReturn':detail,'closedEventHadRoomLink':False,
                              'malformedLinks':3,'malformedSocketAttempts':0,'browser':browser.version}))
    finally:proc.terminate();proc.wait();proc.stdout.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('ws',type=Path)
    args=parser.parse_args()
    exercise(ROOT,str(args.ws.resolve()))
