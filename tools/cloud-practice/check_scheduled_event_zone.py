"""Verify original time zone and UTC through the host form and participant permalink."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
HOST = ROOT / 'tools/cloud-practice/baselines/development-r78/WORLD-2201/browser-host.mjs'

def check(ws):
    with subprocess.Popen(['node', HOST, ws], cwd=ROOT, stdout=subprocess.PIPE, text=True) as server:
        try:
            config=json.loads(server.stdout.readline())
            origin=config['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                try:
                    context=browser.new_context()
                    context.add_cookies([{'url':origin,'name':'event-session','value':config['tokens']['host']}])
                    host=context.new_page()
                    host.goto(origin+'/admin/events?lang=en')
                    utc=(datetime.now(timezone.utc)+timedelta(days=1)).replace(minute=0,second=0,microsecond=0)
                    host.locator('[name=zh]').fill('时区开发自检')
                    host.locator('[name=en]').fill('Event time zone check')
                    host.locator('[name=start]').fill((utc+timedelta(hours=8)).strftime('%Y-%m-%dT%H:%M'))
                    host.locator('[name=timeZone]').select_option('Asia/Shanghai')
                    host.get_by_role('button',name='Schedule event').click()
                    public=host.locator('[data-event-permalink]').get_attribute('href')
                    guest=browser.new_page(timezone_id='America/Los_Angeles')
                    guest.goto(origin+public)
                    expected=utc.isoformat(timespec='milliseconds').replace('+00:00','Z')
                    expect(guest.locator('main')).to_contain_text('Asia/Shanghai')
                    expect(guest.locator('main')).to_contain_text(expected)
                    assert 'event-'+str(int(utc.timestamp())) in guest.url
                    return {'originalZone':'Asia/Shanghai','viewerZone':'America/Los_Angeles','utc':expected,
                            'permalinkMatchesInstant':True,'environment':'isolated host session, anonymous participant preview'}
                finally:
                    browser.close()
        finally:
            server.terminate()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ws')
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    args.output.write_text(json.dumps(check(args.ws),indent=2)+'\n')
