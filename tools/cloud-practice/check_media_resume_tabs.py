"""Exercise the native playback controls in same-origin tabs, then reopen from the index."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def wait_for(page, expression, arg=None):
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        if page.evaluate(expression, arg):
            return
        page.wait_for_timeout(80)
    raise AssertionError((expression, page.evaluate('({error:player.error?.message,time:player.currentTime,ready:player.readyState,paused:player.paused})')))


def open_recording(page, origin):
    page.goto(origin + '/practice/media')
    page.locator('a[href$="/recorded-bowl-struck"]').click()
    wait_for(page, 'player.readyState >= 2')
    return page.locator('#player')


def play_and_pause(page, device, until):
    audio = page.locator('#player')
    button = dict(x=20, y=25)
    activate = audio.tap if device == 'Pixel 7' else audio.click
    activate(position=button)
    wait_for(page, 't => !player.paused && player.currentTime > t', arg=until)
    activate(position=button)
    wait_for(page, 'player.paused')
    return page.evaluate('player.currentTime')


def replay(browser, devices, origin, prior):
    for device in ['Desktop Chrome', 'Pixel 7']:
        context = browser.new_context(**devices[device])
        old, current, waiting = [context.new_page() for _ in range(3)]
        open_recording(old, origin)
        old.locator('#remember').check()
        early = play_and_pause(old, device, .20)
        for page in [current, waiting]:
            open_recording(page, origin)
            page.locator('#resume').wait_for()
        current.locator('#resume').click()
        later = play_and_pause(current, device, early + .6)
        old.locator('a[href="/practice/media"]').click()
        fresh = context.new_page()
        open_recording(fresh, origin)
        for page in [waiting, fresh]:
            page.locator('#resume').click()
        recovered = [page.evaluate('player.currentTime') for page in [waiting, fresh]]
        target = early if prior else later
        print(json.dumps(dict(device=device, early=early, later=later, recovered=recovered)), flush=True)
        assert all(abs(t - target) < .02 for t in recovered)
        context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prior', type=Path, help='original tree with the known stale overwrite')
    args = parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'], cwd=args.prior or ROOT,
                          stdout=subprocess.PIPE, text=True, env={**os.environ, 'PORT':'0'}) as server:
        try:
            origin = 'http://' + urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
                replay(browser, pw.devices, origin, bool(args.prior))
                browser.close()
        finally:
            server.terminate()
