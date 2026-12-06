"""Replay a licensed public MP3 from the sound hub with a transient same-origin storage failure."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
from urllib.parse import urlsplit

from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]

def replay(root,legacy=False):
    licence=json.loads((root/'apps/web/public/practice-audio/licenses.json').read_text())['recordings'][0]
    assert licence['licenseVerified']
    content=(root/'apps/web/public/practice-audio'/licence['file']).read_bytes()
    assert hashlib.sha256(content).hexdigest()==licence['sha256']
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'},stdout=subprocess.PIPE,text=True)
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
            context=browser.new_context(**driver.devices['Pixel 7'])
            page=context.new_page()
            failed=True
            transfers=[]
            def intercept(route):
                request=route.request
                if not request.url.startswith(origin+'/'):
                    route.abort()
                elif urlsplit(request.url).path==licence['mediaUrl'] and failed:
                    route.fulfill(status=503,headers={'cache-control':'no-store'},body='Unavailable')
                else:route.continue_()
            page.route('**/*',intercept)
            page.on('response',lambda r:transfers.append([r.request.headers.get('range'),r.status])
                    if urlsplit(r.url).path==licence['mediaUrl'] else None)
            page.goto(origin+'/practice/sounds')
            page.locator('a[href="/practice/media"]').first.click()
            page.locator('a[href="/practice/media/'+licence['id']+'"]').click()
            player=page.locator('#player')
            def wait_player(condition):
                deadline=time.monotonic()+15
                while not player.evaluate(condition):
                    if time.monotonic()>=deadline:raise AssertionError((condition,transfers))
                    page.wait_for_timeout(75)
            wait_player('p=>Boolean(p.error)')
            assert page.locator('#provenance a').last.get_attribute('href')==licence['source']
            expect(page.get_by_text('暂无可用字幕',exact=False)).to_be_visible()
            retry=page.locator('#retry-media')
            if legacy:
                assert retry.count()==0
                return {'media':licence['id'],'status':transfers,'retryControls':0}
            expect(retry).to_be_visible()
            failed=False
            retry.tap()
            wait_player('p=>p.currentTime>.4')
            expect(retry).to_be_hidden()
            page.locator('#remember').check()
            player.evaluate('p=>p.pause()')
            key='dharmagate.media.position.'+licence['id']+'.'+licence['sha256']
            saved=page.evaluate('k=>localStorage.getItem(k)',key)
            assert float(saved)>0
            detail=page.url
            failed=True
            page.goto(detail+'?t=1500')
            expect(retry).to_be_visible()
            page.get_by_role('link',name='全部影音').click()
            assert page.evaluate('k=>localStorage.getItem(k)',key)==saved
            page.goto(detail+'?t=1500')
            expect(retry).to_be_visible()
            failed=False
            retry.tap()
            wait_player('p=>p.currentTime>1.55')
            decoded=player.evaluate('p=>p.webkitAudioDecodedByteCount')
            assert decoded>0
            assert any(r and s==206 for r,s in transfers)
            received=[]
            for value,start,end in [('0-1',0,1),('-16',len(content)-16,len(content)-1),('100-',100,len(content)-1)]:
                response=context.request.get(origin+licence['mediaUrl'],headers={'range':'bytes='+value})
                assert response.status==206 and response.body()==content[start:end+1]
                received.append(response.headers['content-range'])
            invalid=context.request.get(origin+licence['mediaUrl'],headers={'range':'bytes='+str(len(content))+'-'})
            assert invalid.status==416
            page.goto(origin+'/practice/media/recorded-temple-bell')
            wait_player('p=>Boolean(p.error)')
            expect(retry).to_be_visible()
            unavailable=context.request.get(origin+player.get_attribute('src'))
            assert unavailable.status==503
            assert unavailable.json()['error']=='AUDIO_STORAGE_UNAVAILABLE'
            assert page.locator('#provenance a').last.get_attribute('href').startswith('https://freesound.org/')
            page.get_by_role('link',name='返回声音体验').click()
            assert urlsplit(page.url).path=='/practice/sounds'
            browser.close()
            return {'source':licence['source'],'assetSha256':licence['sha256'],'license':licence['license'],
                'client':'local Chromium Pixel 7 touch emulation','requests':transfers,'checkedRanges':received,
                'unsatisfiableRange':invalid.status,'audioDecodedBytes':decoded,'savedProgressSurvivedFailure':True,
                'recoveredAtRequestedTimestamp':True,'missingR2BindingFallbackStatus':unavailable.status}
    finally:
        server.terminate();server.wait();server.stdout.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,default=ROOT)
    parser.add_argument('--legacy',action='store_true')
    args=parser.parse_args()
    print(json.dumps(replay(args.root,args.legacy),ensure_ascii=False,indent=2))
