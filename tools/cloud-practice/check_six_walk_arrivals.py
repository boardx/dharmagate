"""Replay the six continuous desktop tracks, open the reached stop's source and return to the directory."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT
from test_five_walk_tracks import ROUTES,WalkTracks


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output',type=Path)
    cli.add_argument('--site',help='Run one stable site ID')
    args=cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                          env={**os.environ,'PORT':'0','HOST':'127.0.0.1'}) as server:
        try:
            course=WalkTracks()
            course.base='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                for site,area in ROUTES:
                    if args.site and args.site!=site:continue
                    page=browser.new_page(viewport={'width':760,'height':740},reduced_motion='reduce')
                    # Constrain the software raster size only; input, geometry, collision and route controls remain live.
                    page.add_init_script("""addEventListener('DOMContentLoaded',()=>{
                      const c=document.querySelector('#campus-canvas');
                      if(c){c.style.width='160px';c.style.height='100px'}
                    })""")
                    try:
                        trace=course.follow(page,site,area,False,None)
                        page.locator('[data-walk-text-mode]').press('Enter')
                        expect(page.locator('#route-observation')).to_have_text(trace['observations'][-1])
                        source=page.locator('[data-route-source-record]')
                        source.press('Enter')
                        anchor=urlsplit(page.url).fragment
                        expect(page.locator('#'+anchor)).to_be_in_viewport()
                        record=page.locator('#'+anchor+' a').first.get_attribute('href')
                        page.go_back()
                        page.locator('[data-notes-map-return]').press('Enter')
                        assert urlsplit(page.url).fragment==site
                        report={k:trace[k] for k in ['site','area','observations','recovered','walkedModelUnits','largestSampleGap']}
                        report.update(samples=len(trace['worldTrack']),sourceId=anchor,reference=record,
                                      returnedTo=urlsplit(page.url).path+'#'+site)
                        (args.output/(site+'-'+area+'.json')).write_text(json.dumps(report,indent=2)+'\n')
                        print(site,area,'OK',flush=True)
                    finally:page.close()
                browser.close()
        finally:server.terminate()


if __name__=='__main__':main()
