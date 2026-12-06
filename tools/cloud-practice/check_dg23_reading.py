"""Exercise the DG-23 public archive, scoped Fayin Road walk, reading and return."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]

def main():
    output=Path(sys.argv[1]);rows=[]
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            url=urlsplit(json.loads(server.stdout.readline())['preview'])
            base=url.scheme+'://'+url.netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                for lang,width in [('zh',390),('en',1200)]:
                    page=browser.new_page(viewport={'width':width,'height':820},has_touch=width<500)
                    page.goto(base+'/monastery/earth?lang='+lang)
                    entry=page.locator('#DG-23 [data-site-primary]')
                    (entry.tap if width<500 else entry.click)()
                    page.wait_for_url('**/monastery/earth/sites/DG-23?**')
                    assert urlsplit(page.url).path=='/monastery/earth/sites/DG-23',page.url
                    reading=page.locator('#dg23-reading');expect(reading).to_contain_text('207')
                    assert reading.locator('a[href^="https://"]').count()==3
                    page.locator('#campus-start').click()
                    canvas=page.locator('#campus-canvas')
                    def pose():
                        return canvas.evaluate("c=>Object.fromEntries(['x','z','yaw','pitch','stop'].map(k=>[k,c.dataset[k]]))")
                    start=pose();canvas.focus()
                    page.keyboard.down('w')
                    try:page.wait_for_function("z=>Math.abs(Number(document.querySelector('#campus-canvas').dataset.z)-z)>1",arg=float(start['z']))
                    finally:page.keyboard.up('w')
                    page.locator('[data-fayin-reading]').click()
                    resume=page.locator('[data-walk-continue]');expect(resume).to_be_focused()
                    stopped=pose();expect(reading.locator('[lang=pi]')).to_contain_text('Sabbe saṅkhārā aniccā')
                    page.keyboard.down('w');page.wait_for_timeout(170);page.keyboard.up('w')
                    assert pose()==stopped
                    resume.click();expect(canvas).to_be_focused();assert pose()==stopped
                    page.locator('#campus-close').click()
                    page.locator('a[href*="/monastery/earth?"][href*="#DG-23"]').first.click()
                    page.wait_for_url('**/monastery/earth?**')
                    assert urlsplit(page.url).path=='/monastery/earth',page.url
                    rows.append({'language':lang,'width':width,'start':start,'reading':stopped,'restored':stopped,
                                 'returned':urlsplit(page.url).path,'scope':'browser WebGL; keyboard movement, touch-emulated entry at 390px'})
                    page.close()
                page=browser.new_page(java_script_enabled=False)
                page.goto(base+'/monastery/earth/sites/DG-23?lang=zh');page.locator('[data-fayin-text-reading]').click()
                assert urlsplit(page.url).fragment=='dg23-reading'
                page.locator('#dg23-reading a[href="#first-walk"]').click();assert urlsplit(page.url).fragment=='first-walk'
                rows.append({'javascript':False,'readingAnchor':'dg23-reading','returned':'first-walk'})
                browser.close()
        finally:server.terminate()
    output.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':main()
