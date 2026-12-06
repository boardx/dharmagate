"""Reconcile 81 source records with the actual bilingual map controls and local HTTP entries."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from test_directory_history import DirectoryHistoryTest

ROOT = Path(__file__).resolve().parents[2]
OWNER = 'entrance_navigation'  # Assigned checklist role for EARTH-29.01.


def run(output):
    audit = json.loads(subprocess.check_output(['node', 'apps/web/tools/audit-earth-directory.mjs'], cwd=ROOT))
    assert not audit['structuralErrors'] and len(audit['rows']) == 81
    records = audit['rows']
    data = {'sites': [{'id': r['id'], 'name': r['names']['zh'], 'position': r['position']} for r in records], 'samples': []}
    server = subprocess.Popen(['node', 'tools/cloud-practice/preview.mjs'], cwd=ROOT, env={**os.environ, 'PORT': '0'},
                              stdout=subprocess.PIPE, text=True)
    receipts = {}
    try:
        origin = 'http://' + urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
            browser_version = browser.version
            page = browser.new_page()
            page.route('**/preview/globe?*', lambda r: r.fulfill(content_type='text/html', body=DirectoryHistoryTest.map_shell(data)))
            for lang in ('zh', 'en'):
                page.goto(origin + '/preview/globe?site=DG-02&lang=' + lang)
                page.wait_for_selector('[data-site-primary="DG-02"]')
                receipt = page.evaluate("""async (lang) => {
                  const load=async href=>{
                    const response=await fetch(href);
                    if(response.status!==200)throw Error('Missing '+href);
                    return new DOMParser().parseFromString(await response.text(),'text/html');
                  };
                  const directory=await load('/monastery/earth?lang='+lang);
                  const rows=[];
                  for(const button of document.querySelectorAll('#sites [data-site]')){
                    const id=button.dataset.site;button.click();
                    const map=document.querySelector('#selection [data-site-primary="'+id+'"]');
                    const entry=directory.querySelector('li#'+id+' [data-site-primary]');
                    if(!map||!entry)throw Error('Missing entry '+id);
                    const actual=new URL(map.href),listed=new URL(entry.getAttribute('href'),location.href);
                    if(actual.pathname!==listed.pathname||actual.hash!==listed.hash||actual.searchParams.get('lang')!==lang)
                      throw Error('Map/directory mismatch '+id);
                    const archivePath='/monastery/earth/sites/'+id;
                    const archived=await load(archivePath+'?lang='+lang);
                    if(archived.querySelector('#site-title')?.dataset.siteId!==id)throw Error('Archive identity '+id);
                    const target=await load(actual.href);
                    const anchor=actual.hash?target.getElementById(actual.hash.slice(1)):target.querySelector('main');
                    if(!anchor)throw Error('Missing destination '+actual.href);
                    const geometry=target.querySelector('#walk-geometry');
                    const scripts=[];
                    for(const element of [geometry].filter(Boolean)){
                      const script=new URL(element.getAttribute('src'),actual.href),res=await fetch(script);
                      if(!res.ok||!(await res.text()).trim())throw Error('Unavailable walk asset '+script);
                      scripts.push(script.pathname+script.search);
                    }
                    const scene=actual.pathname.endsWith('/campus')?'campus':actual.hash==='#visit-areas'?'area-selector':
                      actual.hash==='#first-walk'?'first-walk':'archive';
                    if((scene!=='archive')!==Boolean(scripts.length))throw Error('Geometry mismatch '+id);
                    const intro=archived.querySelector('[aria-labelledby=site-introduction] p')?.textContent||null;
                    const noPosition=document.querySelector('#selection').textContent.includes(lang==='en'?'Coordinates await verification':'地点坐标待核');
                    rows.push({id,lang,scene,archiveTitle:archived.querySelector('#site-title').textContent,introduction:intro,
                      noPosition,target:actual.pathname+actual.hash,label:map.textContent,geometry:scripts});
                  }
                  return rows;
                }""", lang)
                assert len(receipt) == 81 and len({r['id'] for r in receipt}) == 81
                receipts[lang] = {r['id']: r for r in receipt}
            # Exercise the client/renderer boundary with the actual five documented points.
            # Three otherwise unlocated records receive invalid values in the renderer check only.
            engine = """window.pins=[];window.flights=[];window.Cesium={EllipsoidTerrainProvider:class{},
              ScreenSpaceEventType:{LEFT_CLICK:1},Color:{GOLD:1},
              Cartesian3:{fromDegrees(x,y,z){if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>90)
                throw Error('Invalid coordinates sent to renderer');return [x,y,z];}},
              Viewer:class{constructor(){this.entities={values:[],add(v){window.pins.push(v.id)},getById(){}};
                this.camera={flyTo(v){window.flights.push(v.destination)}};this.screenSpaceEventHandler={setInputAction(){}};
                this.scene={requestRender(){}};this.destroy=()=>{};}}};"""
            controls={'DG-06':{'latitude':91,'longitude':5},'DG-07':{'latitude':0,'longitude':'5'},'DG-08':{}}
            engine_sites=[{**r,'position':controls.get(r['id'],r['position'])} for r in data['sites']]
            shell=DirectoryHistoryTest.map_shell({**data,'sites':engine_sites,'cesiumBase':'/engine/','cesiumScript':'/engine/test.js'})
            shell=shell.replace('<div id="enable"></div>','<button id="enable">3D</button>')
            engine_page=browser.new_page()
            engine_page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
            engine_page.route('**/engine/test.js',lambda r:r.fulfill(content_type='text/javascript',body=engine))
            engine_page.goto(origin+'/preview/globe?site=DG-02&lang=en')
            engine_page.wait_for_selector('[data-site-primary="DG-02"]')
            engine_page.locator('#enable').click()
            engine_page.wait_for_function("document.querySelector('#status').textContent.includes('3D ellipsoid map.')")
            eligible=sorted(r['id'] for r in records if r['position'] is not None)
            assert sorted(engine_page.evaluate('window.pins'))==eligible
            assert not engine_page.evaluate('window.flights')
            for site_id in [*controls,'DG-03']:
                engine_page.locator('#sites [data-site="'+site_id+'"]').click()
                assert 'Coordinates await verification' in engine_page.locator('#selection').inner_text()
            assert not engine_page.evaluate('window.flights')
            engine_page.locator('#sites [data-site="'+eligible[0]+'"]').click()
            assert engine_page.evaluate('window.flights.length')==1
            browser.close()
    finally:
        server.terminate()
        server.wait()
        server.stdout.close()
    rows = []
    for r in records:
        id_ = r['id']
        zh, en = (receipts[lang][id_] for lang in ('zh', 'en'))
        assert zh['scene'] == en['scene'] and zh['target'] == en['target']
        assert zh['noPosition'] == en['noPosition'] == (r['position'] is None)
        issues = [i for i in r['issues'] if i['status'] not in ('source-referenced',)]
        if not zh['introduction'] or not en['introduction']:
            issues.append({'field': 'attributedIntroduction', 'status': 'missing', 'input': r['source']})
        if r['position']:
            issues.append({'field':'position.accuracyMeters','status':'unmeasured','input':r['position']['sourceId']})
        issues = [{**i, 'ownerRole': OWNER} for i in issues]
        rows.append({'id':id_,'names':r['names'],'region':r['region'],'coordinates':r['position'],'coordinateStatus':r['locationStatus'],
                     'accuracyMeters':None,'introductionSourceId':r['introductionSourceId'],'guideLanguages':r['guideLanguages'],
                     'institutionalSourceIds':[s['id'] for s in r['institutionalSources']], 'zh':zh,'en':en,'issues':issues})
    scope = ['apps/web/src/earth/'+s+'.mjs' for s in ['globe-preview-client','directory-interaction','site-directory','site-directory-data','site-evidence','second-five-evidence','entry-actions','monastery-entry']]
    summary = {'checklist':'EARTH-29.01','scope':'local source register plus both languages of the real recovered map client in a loopback test shell; no production check',
               'browser':browser_version,'sites':len(rows),'bilingualDestinations':sum(len(v) for v in receipts.values()),
               'mappedCoordinates':sum(r['coordinates'] is not None for r in rows),'coordinatePrecisionMeasured':0,'rendererBoundary':{'kind':'local Cesium API double','entityIds':eligible,'invalidControls':len(controls),'flightsForUnlocated':0},
               'sceneTypes':{s:sum(r['zh']['scene']==s for r in rows) for s in sorted({r['zh']['scene'] for r in rows})},
               'sourceSHA256':{p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in scope}}
    output.mkdir(parents=True,exist_ok=True)
    (output/'register.json').write_text(json.dumps({**summary,'rows':rows},ensure_ascii=False,indent=2)+'\n')
    with (output/'sites.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        w=csv.writer(stream);w.writerow(['编号','中文名','英文名','介绍出处','完整导览语种','坐标状态','米级定位精度','可进入状态','已核对的路由','缺项及证据状态','清单责任角色'])
        for r in rows:
            w.writerow([r['id'],r['names']['zh'],r['names']['en'],r['introductionSourceId'] or '待补',','.join(r['guideLanguages']) or '待补',
                        r['coordinateStatus'],'待核',r['zh']['scene'],r['zh']['target'],' | '.join(i['field']+'='+i['status'] for i in r['issues']),OWNER])
    print(json.dumps(summary,ensure_ascii=False))


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    run(parser.parse_args().output)
