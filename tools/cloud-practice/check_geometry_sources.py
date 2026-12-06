"""Follow the first-person route notes to the plan, terrain and building records."""
import json
import os
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from test_walk_text_routes import IDS, ROOT

def inspect(page,origin,site,lang):
    area='campus' if site=='DG-28' else 'foothill' if site=='DG-01' else 'walk' if site=='DG-61' else 'intro-walk'
    page.goto(origin+'/monastery/earth/sites/'+site+'/route-notes?lang='+lang+'&area='+area+'&stop=1')
    links=page.locator('[data-geometry-reference]')
    records=links.evaluate_all('items=>items.map(a=>({url:a.href,key:a.dataset.geometryReference,label:a.textContent}))')
    assert len(records)==(3 if site=='DG-28' else 5),site
    links.first.click()
    expect(page.locator('#'+records[0]['key'])).to_be_in_viewport()
    for row in records:
        assert urlsplit(row['url']).fragment==row['key']
        element=page.locator('#'+row['key'])
        expect(element).to_have_count(1)
        if site=='DG-28':
            source=element.locator('a[href]').first
        else:
            detail=element.locator('xpath=following-sibling::dd[1]')
            source=detail.locator('a[href^="#source-"]').first
            ref=source.get_attribute('href')
            source=page.locator(ref+' a').first
        href=source.get_attribute('href')
        assert href and (href.startswith('https://') or site=='DG-28'),(site,row)
        row['reference']=href
        row['url']=urlsplit(row['url']).path+'#'+row['key']
    return {'site':site,'lang':lang,'records':records}

if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True) as proc:
        try:
            origin=json.loads(proc.stdout.readline())['preview'].split('/practice')[0]
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                page=browser.new_page(java_script_enabled=False,viewport={'width':390,'height':844})
                for site in IDS:
                    for lang in ['zh','en']:
                        print(json.dumps(inspect(page,origin,site,lang),ensure_ascii=False),flush=True)
                browser.close()
        finally:proc.terminate()
