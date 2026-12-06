"""Development check of bilingual entry labels, physical-access boundaries and source links."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from test_directory_history import DirectoryHistoryTest

ROOT=Path(__file__).resolve().parents[2]


def check(out):
    out.mkdir(parents=True,exist_ok=True)
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True)
    try:
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            page=browser.new_page(viewport={'width':800,'height':860})
            shell=DirectoryHistoryTest().gate_shell()
            page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
            records=[]
            for lang in ('zh','en'):
                awaitable_url=origin+'/monastery/earth?lang='+lang
                page.goto(awaitable_url)
                rows=page.evaluate("""async lang=>{
                  const docs=new Map(),load=async u=>{
                    const url=new URL(u,location.href);url.hash='';
                    if(!docs.has(url.href)){
                      const r=await fetch(url);if(r.status!==200)throw Error('HTTP '+r.status+' '+url);
                      docs.set(url.href,new DOMParser().parseFromString(await r.text(),'text/html'));
                    }
                    return docs.get(url.href);
                  };
                  const rows=[];
                  for(const a of document.querySelectorAll('li[id^="DG-"] [data-site-primary]')){
                    const id=a.closest('li').id,archive='/monastery/earth/sites/'+id+'?lang='+lang;
                    const detail=await load(archive),scope=detail.querySelector('[data-visit-type]');
                    if(!scope)throw Error('Missing scope '+id);
                    const source=scope.querySelector('a').getAttribute('href');
                    if(!detail.getElementById(source.slice(1)))throw Error('Missing evidence '+id);
                    const target=new URL(a.href),doc=await load(target);
                    if(target.hash&&!doc.getElementById(target.hash.slice(1)))throw Error('Broken primary '+id);
                    const kind=scope.dataset.visitType,walk=Boolean(doc.querySelector('#walk-geometry'));
                    if(walk!==['campus','walk'].includes(kind))throw Error('Incorrect availability '+id);
                    const text=a.closest('li').querySelector('[data-directory-text]');
                    if(kind==='text'&&!text)throw Error('Missing text route '+id);
                    if(text){
                      const notes=await load(text.href);
                      if(!notes.querySelector('#route-observation')||!new URL(text.href).pathname.endsWith('/route-notes'))throw Error('Missing text stop '+id);
                    }
                    rows.push({id,lang,kind,primaryLabel:a.querySelector('strong').textContent,primaryPath:target.pathname+target.hash,
                      sourceAnchor:source,scope:scope.querySelector('p').textContent,textEntry:text?.pathname||null});
                  }
                  return rows;
                }""",lang)
                assert len(rows)==81
                records.extend(rows)
                for id_ in ('DG-28','DG-49','DG-02'):
                    page.goto(awaitable_url);page.locator('#'+id_+' [data-site-primary]').click()
                    assert '/sites/'+id_ in page.url
                page.goto(awaitable_url);page.locator('#DG-01 [data-directory-prototype]').click()
                assert urlsplit(page.url).fragment=='digital-visit-scope'
                scope=page.locator('[data-gate-prototype]')
                evidence=scope.locator('a').nth(1).get_attribute('href')
                assert page.request.get(origin+evidence).ok
                scope.locator('a').first.click()
                assert 'scene=gate' in page.url
                page.locator('#sample').wait_for(state='visible')
                assert page.locator('#sample-enter').is_enabled() and page.locator('#sample-exit').is_disabled()
            (out/'entries.json').write_text(json.dumps({'checklist':'EARTH-29.02','browser':browser.version,
                'origin':'loopback','prototype':'real map client with local gate sample fixture','entries':records},ensure_ascii=False,indent=2)+'\n')
            print(json.dumps({'entries':len(records),'represented':sorted({r['kind'] for r in records}),
                              'prototypeOutsideBothLanguages':True}))
            browser.close()
    finally:
        server.terminate();server.wait();server.stdout.close()


if __name__=='__main__':
    check(Path(sys.argv[1]))
