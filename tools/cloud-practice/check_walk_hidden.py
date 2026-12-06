"""Change actual Chromium tabs and check that a late campus asset cannot repaint a hidden walk."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
from urllib.parse import urlsplit

from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT
from check_walk_residency import PROBE


def until(page, expression):
    deadline=time.monotonic()+8
    while not page.evaluate(expression):
        if time.monotonic()>deadline:
            raise AssertionError(expression)
        page.wait_for_timeout(50)


def check(context,origin,site,baseline):
    page=context.new_page()
    page.bring_to_front()
    page.add_init_script(script=PROBE)
    requests=[]
    if site=='DG-28':
        page.route('**/campus/detail/*.json',lambda route:requests.append(route))
    suffix='/campus' if site=='DG-28' else ''
    page.goto(origin+'/monastery/earth/sites/'+site+suffix+'?lang=en')
    page.locator('#campus-start').click()
    canvas=page.locator('#campus-canvas')
    expect(canvas).to_be_visible()
    # Fulfil the initial request after switching tabs. Force an actual request
    # at the first station if the entrance lies outside the high-detail radius.
    if site=='DG-28' and not requests:
        page.locator('#visit-next').click()
        page.wait_for_timeout(200)
    canvas.focus();page.keyboard.down('w')
    other=context.new_page()
    try:
        other.bring_to_front()
        until(page,'document.hidden')
        hidden=page.evaluate('sceneMonitor.state()')
        requested=[r.request.url.split('/')[-1] for r in requests]
        if site=='DG-28':
            assert requests
            for r in requests:r.continue_()
            until(page,"document.getElementById('campus-stream-state').hidden")
        page.evaluate("dispatchEvent(new Event('resize'))")
        page.wait_for_timeout(600)
        after=page.evaluate('sceneMonitor.state()')
        if not baseline or site!='DG-28':
            assert hidden['frames']==after['frames'],(hidden,after,requested)
        page.bring_to_front()
        until(page,'!document.hidden')
        page.keyboard.up('w')
        until(page,'sceneMonitor.state().frames>'+str(after['frames']))
        state=page.evaluate('sceneMonitor.state()')
        return {'site':site,'hidden':hidden,'afterHiddenInterval':after,'visibleAgain':state,
                'assetsDeliveredWhileHidden':requested}
    finally:other.close();page.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('out',type=Path)
    parser.add_argument('--baseline',type=Path,help='Measure the previous checkout without enforcing the new late-asset guard')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as profile,subprocess.Popen(
        ['node','tools/cloud-practice/preview.mjs'],cwd=args.baseline or ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            chromium=subprocess.Popen([shutil.which('chromium'),'--headless','--no-sandbox','--no-first-run',
                '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
                '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            try:
                port_file=Path(profile)/'DevToolsActivePort'
                for _ in range(100):
                    if port_file.exists():break
                    time.sleep(.1)
                with sync_playwright() as pw:
                    # A normal Playwright-launched target forces focus. The default browser context
                    # attached without overrides preserves Chromium's real visibility transitions.
                    browser=pw.chromium.connect_over_cdp('http://127.0.0.1:'+port_file.read_text().splitlines()[0],no_defaults=True)
                    rows=[check(browser.contexts[0],origin,site,bool(args.baseline)) for site in ['DG-28','DG-30','DG-71']]
                    args.out.write_text(json.dumps(rows,indent=2)+'\n')
            finally:chromium.terminate();chromium.wait()
        finally:server.terminate()
