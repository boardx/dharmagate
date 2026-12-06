"""Decode a real loopback-only R2 MP4 with normal desktop and touch Chromium."""
import json
import os
import shutil
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

base, output = sys.argv[1:]
def wait_media(page, expression):
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        if page.evaluate(expression):
            return
        page.wait_for_timeout(100)
    raise AssertionError((expression, page.evaluate('({ready:player.readyState,error:player.error?.message,time:player.currentTime,cues:player.textTracks[0]?.cues?.length,paused:player.paused})')))

results = []
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for device in ['Desktop Chrome', 'Pixel 7']:
        context = browser.new_context(**playwright.devices[device])
        context.add_cookies([dict(name='fixture', value='owner', url=base, httpOnly=True, sameSite='Strict')])
        page = context.new_page()
        ranges = []
        page.on('response', lambda response: ranges.append(response.status) if response.url.endswith('/stream') else None)
        page.goto(base + '/practice/media?q=木鱼声')
        page.locator('a[data-seek]').click()
        wait_media(page, 'player.readyState >= 2 && player.currentTime >= 0.49 && player.textTracks[0]?.cues?.length === 1')
        page.locator('#remember').check()
        # A trusted user gesture starts the native media element.
        height = page.locator('#player').bounding_box()['height']
        if device == 'Pixel 7':
            page.locator('#player').tap()
            # Chromium touch controls can consume the first tap to reveal their overlay.
            page.evaluate("player.play()")
        else:
            page.locator('#player').click(position={'x': 23, 'y': height - 28})
        wait_media(page, 'player.currentTime > 1.3 && player.getVideoPlaybackQuality().totalVideoFrames > 5')
        state = page.evaluate('''() => {player.pause();return {time:player.currentTime,
          frames:player.getVideoPlaybackQuality().totalVideoFrames,width:player.videoWidth,
          audioBytes:player.webkitAudioDecodedByteCount,cues:player.textTracks[0].cues.length,
          touch:navigator.maxTouchPoints}}''')
        assert state['audioBytes'] > 0 and state['width'] == 320 and 206 in ranges
        page.screenshot(path=str(Path(output) / (device.replace(' ', '-') + '.png')))
        page.goto(base + '/practice/media/development-film')
        page.locator('#resume').click()
        wait_media(page, 'player.currentTime > 1.25')
        # Looking at a search hit is not a request to replace the saved position.
        saved=page.evaluate('player.currentTime')
        page.goto(base+'/practice/media?q=木鱼声')
        page.locator('a[data-seek]').click()
        wait_media(page,'player.paused&&!player.seeking&&Math.abs(player.currentTime-.5)<.01')
        page.locator('a[href="/practice/media"]').click()
        page.locator('a[href="/practice/media/development-film"]').click()
        page.locator('#resume').click()
        wait_media(page,'!player.seeking&&player.currentTime>0')
        recovered=page.evaluate('player.currentTime')
        expected=.5 if os.environ.get('DG_CUE_BEFORE') else saved
        assert abs(recovered-expected)<.02,(saved,recovered,expected)
        state['cuePreview']={'previous':saved,'viewedWithoutPlayback':.5,'recovered':recovered}
        foreign = context.new_page()
        other = base.replace('127.0.0.1', 'localhost') + '/development-cross-origin'
        foreign.route(other, lambda route: route.fulfill(body='local development peer', content_type='text/html'))
        foreign.goto(other)
        denied = foreign.evaluate("""async url => {try{await fetch(url,{credentials:'include'});return false}catch(e){return e.name==='TypeError'}}""", base + '/practice/media/development-film/stream')
        assert denied
        page.goto(base+'/practice/media')
        page.locator('a[href="/practice/media/development-audio"]').click()
        wait_media(page,"player.tagName==='AUDIO' && player.readyState>=2")
        assert page.get_by_text('暂无可用字幕',exact=False).is_visible()
        audio=page.locator('#player')
        if device=='Pixel 7':audio.tap(position={'x':20,'y':25})
        else:audio.click(position={'x':20,'y':25})
        wait_media(page,'player.currentTime>.25 && player.webkitAudioDecodedByteCount>0')
        private_audio=page.evaluate('({time:player.currentTime,decoded:player.webkitAudioDecodedByteCount})')
        results.append(dict(privateAudio=private_audio,browserCrossOriginDenied=denied, device=device, chromium=browser.version, ranges=ranges, resumed=True, **state))
        context.close()
    browser.close()
print(json.dumps(results))
