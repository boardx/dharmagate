"""Open every campus map record; enter the actual gate/stair and return to the same marker and viewport."""
import json
import os
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT


def inspect(browser,base,lang):
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    page.goto(base+'/monastery/earth?lang='+lang+'&q=DG-28')
    page.locator('#DG-28 [data-site-primary]').click()
    page.locator('a[href="#campus-buildings"]').first.click()
    markers=page.locator('[data-map-building]')
    expect(markers).to_have_count(17)
    report=[]; canvas=page.locator('#campus-canvas')
    top='el=>el.getBoundingClientRect().top'
    for mark in markers.all():
        id_=mark.get_attribute('data-map-building')
        state=mark.get_attribute('data-access-state')
        mark.evaluate('el=>el.scrollIntoView({block:"center"})')
        mark.focus(); before=mark.evaluate(top)
        page.keyboard.press('Enter')
        row=page.locator('[data-building-record="'+id_+'"]')
        status=row.locator('[data-access-state]')
        expect(status).to_have_attribute('data-access-state',state)
        assert status.inner_text()
        entry=row.locator('[data-building-entry]')
        expect(entry).to_have_count(1 if state=='enter' else 0)
        record={'id':id_,'state':state,'label':status.inner_text()}
        if state=='enter':
            entry.click()
            expect(canvas).to_be_focused()
            pose=canvas.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.yaw]')
            x,z,yaw=pose
            if id_=='T3':assert abs(x+4.5)<.01 and -.10<z<.2 and abs(yaw-3.142)<.01,pose
            else:assert abs(x-1.68)<.01 and abs(z-2.125)<.02 and abs(yaw-1.571)<.01,pose
            record['entrancePose']=pose
            back=page.locator('#campus-bird-origin')
        else:back=row.locator('[data-bird-back]')
        back.click();expect(mark).to_be_focused()
        after=mark.evaluate(top)
        assert abs(before-after)<3,(id_,before,after)
        record.update({'pointBefore':before,'pointAfter':after})
        report.append(record)
    # Reading from a selected stop crosses documents; the in-tab map return survives that round trip.
    mark=page.locator('#bird-point-M9')
    mark.evaluate('el=>el.scrollIntoView({block:"center"})')
    before=mark.evaluate(top);mark.click()
    page.locator('[data-building-stop="cell"]').click()
    expect(canvas).to_have_attribute('data-stop','cell')
    page.locator('#route-text-link').click();page.locator('[data-return-stop]').click()
    try:expect(canvas).to_have_attribute('data-stop','cell',timeout=20000)
    except AssertionError as failure:
        state=page.evaluate('''()=>({url:location.href,ready:document.querySelector('#walk-geometry').dataset.ready,
            entries:navigation.entries().slice(-4).map(e=>[e.url,e.key,e.getState()?.walkReading])})''')
        raise AssertionError(state) from failure
    page.locator('#campus-bird-origin').click();expect(mark).to_be_focused()
    after=mark.evaluate(top)
    assert abs(before-after)<3,(before,after)
    page.close()
    return {'records':report,'afterCellNotes':{'id':'M9','before':before,'after':after}}


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            base='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps({'item':'EARTH-24.06','scope':'local public directory, 390px Chromium SwiftShader',
                    'visits':{lang:inspect(browser,base,lang) for lang in ['zh','en']}},ensure_ascii=False,indent=2))
                browser.close()
        finally:server.terminate()
