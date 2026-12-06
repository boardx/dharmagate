"""Replay slow map startup and an explicit courtyard text-mode choice through the local host."""
import argparse
import asyncio
import json
import mimetypes
import shutil
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def replay(browser, origin, build, touch):
    en = not touch
    page = await browser.new_page(viewport={'width':390 if touch else 1024,'height':844},has_touch=touch)
    started, release = asyncio.Event(), asyncio.Event()
    async def sdk(route):
        name = unquote(urlsplit(route.request.url).path)[5:]
        file = (build / name).resolve()
        if not file.is_relative_to(build) or not file.is_file():
            return await route.fulfill(status=404)
        if name == 'Cesium.js' and not started.is_set():
            started.set()
            await release.wait()
        await route.fulfill(path=file,content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
    await page.route('**/sdk/**',sdk)
    try:
        await page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&view=text&lang='+('en' if en else 'zh'))
        route = page.locator('[data-courtyards]')
        low = route.get_by_role('button',name='Low quality · text route' if en else '低画质 · 文字步道')
        async def choose(control):
            if touch: await control.tap()
            else: await control.press('Enter')
        await choose(route.locator('[data-zone=tea]'))
        enable=page.locator('#enable')
        await choose(enable)
        await asyncio.wait_for(started.wait(),timeout=15)
        await choose(low)
        await expect(low).to_have_attribute('aria-pressed','true')
        await expect(route).to_have_attribute('data-zone','tea')
        if en: await expect(low).to_be_focused()
        await expect(enable).to_be_enabled(timeout=2500)
        release.set()
        await page.wait_for_function("typeof Cesium !== 'undefined' || !document.querySelector('script[src$=\"Cesium.js\"]')")
        await expect(page.locator('#globe')).to_be_hidden()
        await expect(page.locator('#status')).to_contain_text('2D' if en else '二维')
        # An explicit later request uses the real SDK and clears the text-only indication.
        await choose(enable)
        await expect(page.locator('#globe canvas').first).to_be_visible(timeout=30000)
        await expect(low).to_have_attribute('aria-pressed','false')
        await expect(route).to_have_attribute('data-zone','tea')
        await choose(low)
        await expect(page.locator('#globe')).to_be_hidden()
        await expect(route.locator('canvas')).to_be_hidden()
        if en: await expect(low).to_be_focused()
        for zone in ('hall','court','gate'):
            await choose(route.locator('[data-zone='+zone+']'))
            await expect(route).to_have_attribute('data-zone',zone)
        return {'input':'touch emulation' if touch else 'keyboard','language':'en' if en else 'zh',
                'cancelledWhileLoading':True,'keptTeaGarden':True,'explicit3DRetry':True,
                'textZones':['hall','court','gate']}
    finally:
        release.set()
        await page.close()


async def run(args):
    host=await asyncio.create_subprocess_exec('node','tools/cloud-practice/fixed-room-preview.mjs',str(args.ws.resolve()),'-',
                                              cwd=args.root,stdout=asyncio.subprocess.PIPE)
    try:
        origin=json.loads(await host.stdout.readline())['origin']
        async with async_playwright() as driver:
            browser=await driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                profiles=[await replay(browser,origin,args.build.resolve(),touch) for touch in (False,True)]
                return {'browser':browser.version,'sdk':'local Cesium build','profiles':profiles}
            finally: await browser.close()
    finally:
        host.terminate()
        await host.wait()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ws',type=Path)
    parser.add_argument('build',type=Path)
    parser.add_argument('--root',type=Path,default=ROOT)
    print(json.dumps(asyncio.run(run(parser.parse_args())),ensure_ascii=False))
