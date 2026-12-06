"""Repeat an authorised local recording with and without a current grant."""
import json
import shutil
import sys
import time
from playwright.sync_api import sync_playwright

origin, mode = sys.argv[1:]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    ctx=browser.new_context(**pw.devices['Pixel 7'])
    ctx.add_cookies([dict(name='fixture',value='owner',url=origin,httpOnly=True,sameSite='Strict')])
    page=ctx.new_page()
    def wait(condition):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if page.evaluate(condition):return
            page.wait_for_timeout(50)
        raise AssertionError(condition)
    page.goto(origin+'/practice/media')
    page.locator('a[href="/practice/media/development-audio"]').tap()
    page.wait_for_url('**/development-audio')
    audio=page.locator('#player')
    wait('player.readyState>=2')
    page.locator('#remember').check()
    audio.tap(position={'x':20,'y':25})
    wait('player.currentTime>.25')
    key=audio.evaluate("p=>'dharmagate.media.position.'+p.dataset.media+'.'+p.dataset.digest")
    buffered=audio.evaluate('p=>p.buffered.end(0)')
    # Seek close to the end, then let the native player finish.
    audio.evaluate('p=>p.currentTime=p.duration-.35')
    wait("player.ended||!player.hasAttribute('src')")
    if mode=='repeat-before':
        print('withdraw',flush=True)
        assert sys.stdin.readline().strip()=='withdrawn'
        audio.tap(position={'x':20,'y':25})
        wait('!player.ended&&!player.paused&&player.currentTime>.25')
        result={'buffered':buffered,'replayedAfterWithdrawal':audio.evaluate('p=>p.currentTime')}
    else:
        retry=page.locator('#retry-media')
        def check_retry(expected):
            wait("player.paused&&!player.hasAttribute('src')&&player.readyState===0")
            with page.expect_response(lambda r:r.request.method=='HEAD' and r.url.endswith('/stream')) as response:
                retry.tap()
            assert response.value.status==expected
        check_retry(200)
        wait('!player.paused&&player.currentTime>.25')
        restarted=audio.evaluate('p=>p.currentTime')
        assert restarted<2
        audio.evaluate('p=>p.currentTime=p.duration-.35')
        wait("!player.hasAttribute('src')")
        assert page.evaluate('key=>localStorage.getItem(key)',key)=='0'
        print('withdraw',flush=True)
        assert sys.stdin.readline().strip()=='withdrawn'
        check_retry(404)
        wait("player.paused&&!player.hasAttribute('src')&&player.readyState===0")
        result={'buffered':buffered,'renewed':200,'newPlaybackTime':restarted,'revoked':404,'endedBookmark':0}
    print(json.dumps(result),flush=True)
    browser.close()
