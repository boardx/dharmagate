"""Follow the recovered map client to all 17 excavation records and their five real observation stops."""
import json
import os
import re
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT
from test_directory_history import DirectoryHistoryTest


def examine(browser,base,lang):
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    shell=DirectoryHistoryTest.map_shell({'sites':[{'id':'DG-28','name':'Nalanda','position':{'longitude':85.44,'latitude':25.14}}],'samples':[]})
    page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
    page.goto(base+'/preview/globe?site=DG-28&lang='+lang)
    direct=page.locator('[data-direct-stops]')
    direct.locator('summary').click()
    map_stops=direct.locator('a[data-building-id]').evaluate_all("els=>els.map(a=>[new URL(a.href).hash,a.dataset.buildingId])")
    assert len(map_stops)==5,map_stops
    direct.locator('[data-building-register]').click()
    register=page.locator('#campus-buildings')
    expect(register.locator('h2')).to_be_in_viewport()
    assert urlsplit(page.url).path.endswith('/DG-28/campus')
    rows=register.locator('[data-building-record]')
    expect(rows).to_have_count(17)
    canvas=page.locator('#campus-canvas')
    observations=[]
    for row in rows.all():
        id_=row.get_attribute('data-building-record')
        point=register.locator('[data-map-building="'+id_+'"]')
        point.focus();page.keyboard.press('Enter')
        expect(page).to_have_url(re.compile('#'+re.escape(row.get_attribute('id'))+'$'))
        expect(row.locator('h4')).to_be_in_viewport()
        assert len(row.locator('dl dd').all_text_contents())==2
        sources=row.locator('a').evaluate_all('els=>els.map(a=>a.href)')
        assert any('isro.gov.in' in s for s in sources)
        modes=[]
        for button in row.locator('button[data-building-stop]').all():
            stop=button.get_attribute('data-building-stop')
            button.click()
            expect(canvas).to_be_visible()
            expect(canvas).to_have_attribute('data-stop',stop)
            expect(canvas).to_have_attribute('data-building-id',id_)
            expect(page.locator('#stop-'+stop)).to_have_attribute('aria-current','location')
            assert ['#stop-'+stop,id_] in map_stops
            back=page.locator('#campus-current-building')
            expect(back).to_contain_text(id_)
            back.click()
            expect(page).to_have_url(re.compile('#'+re.escape(row.get_attribute('id'))+'$'))
            modes.append(stop)
        observations.append({'id':id_,'map':'relationship to M4' if id_=='M5' else 'approximate plan label',
            'label':row.locator('h4').inner_text(),'upperAndAccess':row.locator('dd').all_text_contents(),
            'planReferences':sources,'openedStops':modes})
    page.close()
    # The map and records also function when GPU and scripts are unavailable.
    page=browser.new_page(java_script_enabled=False,viewport={'width':320,'height':720})
    page.goto(base+'/monastery/earth/sites/DG-28?lang='+lang)
    page.locator('a[href$="#campus-buildings"]').click()
    expect(page.locator('[data-building-record]')).to_have_count(17)
    expect(page.locator('[data-building-stop]:visible')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.close()
    return {'mapStops':map_stops,'records':observations,'noScriptWidth':320}


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            url='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps({'item':'EARTH-24.01','scope':'local recovered map client in a host fixture, application campus and archive, Chromium SwiftShader',
                    'languages':{lang:examine(browser,url,lang) for lang in ['zh','en']}},ensure_ascii=False,indent=2))
                browser.close()
        finally:server.terminate()
