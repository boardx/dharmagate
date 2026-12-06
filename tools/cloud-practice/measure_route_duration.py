"""Time the authored Emei and Nalanda paths with the same 390px keyboard walk."""
import argparse
import json
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import time
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def run_walk(browser, base, point):
    campus = point == 'campus'
    site = '/monastery/earth/sites/' + ('DG-28/campus' if campus else 'DG-01')
    page = browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1)
    try:
        page.goto(base + site + '?lang=en&point=' + point)
        page.locator('#campus-start').click()
        canvas = page.locator('#campus-canvas')
        expect(canvas).to_have_attribute('data-z','12.00')
        legs = [('ArrowUp','z',-3.3)]
        if campus:
            legs = [('ArrowUp','z',2.1),('ArrowRight','x',4),('ArrowUp','z',-.9),
                    ('ArrowRight','x',11.25),('ArrowLeft','x',4.1),('ArrowDown','z',1.8),
                    ('ArrowLeft','x',.2),('ArrowUp','z',-7.2)]
        started = time.monotonic()
        for key, axis, target in legs:
            direction = 1 if key in ('ArrowRight','ArrowDown') else -1
            page.keyboard.down(key)
            try:
                deadline = time.monotonic()+15
                while direction*(float(canvas.get_attribute('data-'+axis))-target)<0:
                    if time.monotonic()>deadline: raise RuntimeError('Blocked on '+point+' '+key)
                    page.wait_for_timeout(20)
            finally:
                page.keyboard.up(key)
        elapsed = round(time.monotonic()-started,2)
        expect(canvas).to_have_attribute('data-stop','temple-14' if campus else 'visit-1')
        expect(page.locator('#campus-stops [data-visited=true]')).to_have_count(5 if campus else 2)
        return elapsed
    finally:
        page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs',type=int,default=3)
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[2]
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,
        text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
    try:
        address=urlsplit(json.loads(server.stdout.readline())['preview'])
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                routes={point:[] for point in ('baoguo','wannian','huazang','campus')}
                for _ in range(args.runs):
                    for point,runs in routes.items():
                        runs.append(run_walk(browser,'http://'+address.netloc,point))
                print(json.dumps({point:{'seconds':runs,'median':statistics.median(runs)}
                                  for point,runs in routes.items()},indent=2))
            finally:browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':main()
