"""Record the ordinary scheduled-event path with separate development host and guest sessions."""
import argparse
import base64
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
HOST = ROOT / 'tools/cloud-practice/baselines/development-r78/WORLD-2201/browser-host.mjs'


def rehearse(ws, output):
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        server = subprocess.Popen(['node', HOST, ws], cwd=ROOT, stdout=subprocess.PIPE, text=True)
        try:
            config = json.loads(server.stdout.readline())
            origin = config['origin']
            with sync_playwright() as driver:
                browser = driver.chromium.launch(executable_path=shutil.which('chromium'))
                host = browser.new_context(viewport={'width': 800, 'height': 720})
                guest = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
                for context, role in [(host, 'host'), (guest, 'guest')]:
                    context.add_cookies([{'url': origin, 'name': 'event-session', 'value': config['tokens'][role]}])
                a, b = host.new_page(), guest.new_page()
                frames = []
                cdp = host.new_cdp_session(a)
                def frame(event):
                    cdp.send('Page.screencastFrameAck', {'sessionId': event['sessionId']})
                    path = tmp / ('frame-%06d.jpg' % len(frames))
                    path.write_bytes(base64.b64decode(event['data']))
                    frames.append((path.name, event['metadata']['timestamp']))
                cdp.on('Page.screencastFrame', frame)
                cdp.send('Page.startScreencast', {'format':'jpeg','quality':75})
                a.goto(origin+'/admin/events?lang=zh')
                a.locator('[name=zh]').fill('金顶共修彩排')
                a.locator('[name=en]').fill('Golden Summit rehearsal')
                a.locator('[name=start]').fill(datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:00'))
                a.get_by_role('button',name='创建带场活动').click()
                admin = a.url
                a.locator('[data-event-handbook] summary').click()
                expect(a.locator('[data-event-handbook] li')).to_have_count(5)
                expect(a.locator('[data-event-handbook] li').last).to_contain_text('返回本场主持页')
                detail = a.locator('[data-event-permalink]').get_attribute('href')
                english = detail.replace('lang=zh','lang=en')
                anonymous = browser.new_page()
                anonymous.goto(origin+english)
                expect(anonymous.get_by_role('link',name='Sign in to reserve')).to_have_attribute('href','/en/login')
                anonymous.close()
                b.goto(origin+english)
                b.get_by_role('button',name='Reserve a seat').click()
                a.get_by_role('button',name='开始活动').click()
                a.get_by_role('link',name='打开访客页').click()
                b.reload()
                for page, link, nickname in [(a,'进入同游房间','彩排主持'),(b,'Enter the shared room','Rehearsal guest')]:
                    page.get_by_role('link',name=link).click()
                    page.locator('#room-name').fill(nickname)
                    page.locator('#room-join').click()
                expect(a.locator('#room-peers li')).to_have_count(2)
                a.locator('#room-peers').scroll_into_view_if_needed()
                b.locator('#avatar-wave').click()
                expect(a.locator('#room-peers')).to_contain_text('挥手')
                a.locator('#room-host').click()
                a.get_by_role('button',name='共同开始').click()
                expect(b.get_by_text('Participant · In session')).to_be_visible()
                a.get_by_role('button',name='暂停共修').click()
                expect(b.get_by_text('Participant · Paused')).to_be_visible()
                with guest.expect_page() as target:
                    b.locator('[data-event-details]').click()
                details = target.value
                expect(details).to_have_url(origin+english)
                expect(a.locator('#room-peers li')).to_have_count(2)
                b.locator('#room-leave').click()
                b.close()
                details.get_by_role('link',name='Enter the shared room').click()
                details.locator('#room-name').fill('Rehearsal guest')
                details.locator('#room-join').click()
                expect(details.get_by_text('Participant · Paused')).to_be_visible()
                a.get_by_role('button',name='继续共修').click()
                expect(details.get_by_text('Participant · In session')).to_be_visible()
                a.get_by_role('button',name='结束共修').click()
                expect(details.get_by_text('Participant · Not started')).to_be_visible()
                # Return by the same event's visible controls; do not reconstruct its admin URL.
                expect(details.locator('[data-event-host-return]')).to_have_count(0)
                a.locator('#room-leave').click()
                a.go_back()
                expect(a).to_have_url(origin+detail)
                host_return = a.locator('[data-event-host-return]')
                assert host_return.count() == 1, 'Host cannot return from this event to its controls'
                host_return.click()
                expect(a).to_have_url(admin)
                a.get_by_role('button',name='结束活动').click()
                a.get_by_role('link',name='打开访客页').click()
                a.get_by_role('link',name='打开会后合集').click()
                expect(a.get_by_role('heading',name='金顶共修彩排 · 会后合集')).to_be_visible()
                cdp.send('Page.stopScreencast')
                assert len(frames)>10
                timeline=tmp/'timeline.txt'
                timeline.write_text(''.join("file '%s'\nduration %.6f\n"%(name,max(.01,nxt-t))
                    for (name,t),(_,nxt) in zip(frames,frames[1:]))+"file '%s'\n"%frames[-1][0])
                subprocess.run(['ffmpeg','-loglevel','error','-n','-f','concat','-safe','0','-i',timeline,
                    '-vf','scale=800:720:force_original_aspect_ratio=decrease,pad=800:720:(ow-iw)/2:(oh-ih)/2',
                    '-pix_fmt','yuv420p',output],check=True)
                print(json.dumps({'browser':browser.version,'eventPath':urlsplit(detail).path,
                      'actualBrowserFrames':len(frames),'syntheticSessions':2,'waveObserved':True,'rejoinedPaused':True,
                      'archiveReached':True,'hostReturnedThroughParticipantPage':True,'guestHostLink':False,'organizersContacted':0,'publicDemos':0}))
        finally:
            server.terminate();server.wait();server.stdout.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('ws',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    rehearse(args.ws.resolve(),args.output.resolve())
