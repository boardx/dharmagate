"""Exercise cached private audio before and after connectivity and grant changes."""
import json
import shutil
import sys
import time
from playwright.sync_api import expect, sync_playwright

origin, mode = sys.argv[1:]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    ctx = browser.new_context(**pw.devices['Pixel 7'])
    ctx.add_cookies([dict(name='fixture', value='owner', url=origin, httpOnly=True, sameSite='Strict')])
    page = ctx.new_page()
    def wait(condition):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if page.evaluate(condition):
                return
            page.wait_for_timeout(50)
        raise AssertionError(condition)
    responses = []
    page.on('response', lambda r: responses.append(r.status) if r.url.endswith('/stream') else None)
    online_switch=mode in ['switch','switch-before']
    if online_switch:
        cdp=ctx.new_cdp_session(page)
        def set_link(kind):
            slow=kind=='cellular3g'
            cdp.send('Network.overrideNetworkState',dict(offline=False,connectionType=kind,
                     latency=450 if slow else 5,downloadThroughput=30000 if slow else 5000000,
                     uploadThroughput=30000 if slow else 5000000))
        set_link('wifi')
        page.add_init_script("window.switches=[];window.offlines=0;addEventListener('offline',()=>offlines++);navigator.connection.addEventListener('change',()=>switches.push([navigator.onLine,navigator.connection.effectiveType]))")
    def withdraw():
        print('withdraw',flush=True)
        assert sys.stdin.readline().strip()=='withdrawn'
    page.goto(origin+'/practice/media')
    page.locator('a[href="/practice/media/development-audio"]').tap()
    page.wait_for_url('**/practice/media/development-audio')
    audio = page.locator('audio')
    expect(audio).to_be_visible()
    wait('player.readyState>=2')
    page.locator('#remember').check()
    audio.tap(position={'x':20,'y':25})
    wait('player.currentTime>.45')
    before = audio.evaluate('p=>p.currentTime')
    if online_switch:
        buffered=audio.evaluate('p=>p.buffered.end(0)-p.currentTime')
        assert buffered>.8
        if mode=='switch-before':
            withdraw()
        set_link('cellular3g')
        wait("switches.some(s=>s[0]&&s[1]==='3g')")
    else:
        ctx.set_offline(True)
        wait('!navigator.onLine')
    if mode in ['before','switch-before']:
        page.wait_for_timeout(350)
        progress=audio.evaluate('p=>p.currentTime')
        assert progress>before+.15
        sample=dict(before=before,later=progress,responses=responses)
        if online_switch:
            sample.update(alreadyBufferedSeconds=buffered,afterWithdrawal=True,
                          events=page.evaluate('switches'),offlineEvents=page.evaluate('offlines'))
            assert sample['offlineEvents']==0
        print(json.dumps(sample),flush=True)
    else:
        def detached():
            wait("player.paused&&!player.hasAttribute('src')&&player.readyState===0")
        detached()
        if not online_switch:
            ctx.set_offline(False)
        retry=page.locator('#retry-media')
        expect(retry).to_be_enabled()
        page.evaluate("window.reconnectSeeks=[];player.addEventListener('seeked',()=>reconnectSeeks.push(player.currentTime))")
        retry.tap()
        wait('!player.paused&&player.currentTime>.65')
        resumed=audio.evaluate('p=>p.currentTime')
        seeks=page.evaluate('reconnectSeeks')
        assert resumed>=before and any(before-.05<=t<=before+.4 for t in seeks), (before,seeks)
        if online_switch:
            withdraw()
            set_link('wifi')
            wait("switches.some(s=>s[0]&&s[1]==='4g')")
            detached()
        else:
            ctx.set_offline(True)
            detached()
            withdraw()
            ctx.set_offline(False)
        retry.tap()
        expect(page.locator('#media-status')).to_contain_text('无法获取受控媒体')
        detached()
        expect(retry).to_be_visible()
        assert responses[-1]==404 and audio.evaluate('p=>p.paused||p.readyState===0')
        assert page.evaluate("Number(localStorage.getItem('dharmagate.media.position.'+player.dataset.media+'.'+player.dataset.digest))")>0
        summary=dict(before=before,resumed=resumed,reconnectSeeks=seeks,bufferReleasedTwice=True,
                     withheldAfterGrantWithdrawal=True,responses=responses,physicalDevice=False)
        if online_switch:
            summary.update(alreadyBufferedSeconds=buffered,events=page.evaluate('switches'),
                           offlineEvents=page.evaluate('offlines'))
            assert summary['offlineEvents']==0 and page.evaluate('navigator.onLine')
        print(json.dumps(summary),flush=True)
    browser.close()
