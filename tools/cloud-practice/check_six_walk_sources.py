"""Join the preserved continuous walk tracks to the current bilingual notes, source record, and map return."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from test_directory_history import DirectoryHistoryTest, ROOT
from test_five_walk_tracks import ROUTES


def previous_tracks(site,area):
    rows=[]
    for device in ['desktop','touch']:
        file=ROOT/'tools/cloud-practice/baselines/five-tracks-r52'/f'{site}-{area}-{device}.json'
        track=json.loads(file.read_bytes())
        assert track['site']==site and track['area']==area
        samples=track['worldTrack']
        assert samples[0]['stop']=='path' and samples[-1]['stop']=='visit-1'
        assert set(p['stop'] for p in samples)=={'path','visit-0','visit-1'}
        rows.append({'file':file.name,'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),
                     'device':device,'samples':len(samples),'distance':track['walkedModelUnits'],
                     'terminal':samples[-1],'notes':track['observations']})
    return rows


def run(page,origin,site,area,lang):
    page.goto(origin+'/preview/globe?lang='+lang+'&site='+site+'&q='+site+'&view=text')
    expect(page.locator('#selection [data-site-primary]')).to_be_visible()
    page.locator('#selection [data-site-primary]').click()
    if site=='DG-01':page.locator('[data-region-target='+area+']').click()
    expect(page.locator('[data-walk-plan]')).to_have_attribute('data-walk-plan',area)
    stop_items=page.locator('#campus-stops li')
    stops=stop_items.evaluate_all('rows=>rows.map(r=>({label:r.querySelector("a").textContent,url:r.dataset.textNotes}))')
    assert len(stops)==2
    for ordinal,stop in enumerate(stops,1):
        page.goto(origin+stop['url'])
        expect(page.locator('#route-observation')).to_have_text(stop['label'])
        stop['number']=parse_qs(urlsplit(page.url).query)['stop'][0]
        assert stop['number']==str(ordinal)
    source=page.locator('[data-route-source-record]')
    source.click()
    source_id=urlsplit(page.url).fragment
    record=page.locator('#'+source_id)
    expect(record).to_be_in_viewport()
    link=record.locator('a').first
    href=link.get_attribute('href')
    assert href.startswith('https://')
    assert parse_qs(urlsplit(page.url).query)['area']==[area]
    result={'lang':lang,'stops':stops,'sourceId':source_id,'sourceTitle':link.inner_text(),'reference':href}
    page.go_back()
    page.locator('[data-notes-map-return]').click()
    expect(page.locator('#sites [aria-current=location]')).to_have_attribute('data-site',site)
    params=parse_qs(urlsplit(page.url).query)
    assert params['q']==[site] and params['lang']==[lang]
    if site=='DG-01':assert params['point']==['huazang' if area=='summit' else 'baoguo']
    result['map']=urlsplit(page.url).path+'?'+urlsplit(page.url).query
    # Direct text visits return to the directory even when the optional map host is absent.
    page.goto(origin+'/monastery/earth/sites/'+site+'/route-notes?lang='+lang+'&area='+area+'&stop=2&q='+site)
    page.locator('[data-notes-map-return]').click()
    assert urlsplit(page.url).path=='/monastery/earth' and urlsplit(page.url).fragment==site
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    args=parser.parse_args()
    sites=json.loads(subprocess.check_output(['node','--input-type=module','-e',
        "import{sites}from'./apps/web/src/earth/site-directory-data.mjs'; console.log(JSON.stringify(sites))"],cwd=ROOT))
    shell=DirectoryHistoryTest.map_shell({'sites':sites,'samples':[]})
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                page=browser.new_page(viewport={'width':760,'height':780})
                page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
                results=[]
                for site,area in ROUTES:
                    tracks=previous_tracks(site,area)
                    current=[run(page,origin,site,area,lang) for lang in ['en','zh']]
                    assert tracks[0]['notes']==[s['label'] for s in current[0]['stops']]
                    assert current[0]['sourceId']==current[1]['sourceId']
                    results.append({'site':site,'area':area,'preservedR52Tracks':tracks,'currentRoutes':current})
                    print(site,area,'OK',flush=True)
                args.out.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
                browser.close()
        finally:server.terminate()


if __name__=='__main__':main()
