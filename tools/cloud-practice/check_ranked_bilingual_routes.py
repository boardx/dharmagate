"""Open the ten public archive routes in both languages and follow their ordered, script-free notes and share links."""
import json
import os
import shutil
import subprocess
from urllib.parse import parse_qs,urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT

IDS=['DG-52','DG-23','DG-61','DG-71','DG-01','DG-57','DG-59','DG-24','DG-30','DG-25']


def visit(context,origin,site,lang):
    page=context.new_page()
    try:
        page.goto(origin+'/monastery/earth?lang='+lang+'&rank=top10&q='+site)
        page.locator('#'+site+' [data-site-primary]').click()
        siteName=page.locator('#site-title').inner_text()
        recorded=page.locator('[data-area-sequence] li a').evaluate_all('es=>es.map(e=>[e.textContent,e.href])')
        assert len(recorded)==(6 if site=='DG-01' else 2)
        access=page.locator('[data-ranked-access]').inner_text()
        page.locator('#route-text-link').click()
        visits=[]
        for index,(name,archive_url) in enumerate(recorded):
            expect(page.locator('#route-observation')).to_have_text(name)
            expect(page.locator('[data-ranked-access]')).to_have_text(access)
            expect(page.locator('[data-route-direction=previous]')).to_have_count(int(index>0))
            selected=parse_qs(urlsplit(page.url).query)
            share=context.new_page()
            try:
                share.goto(archive_url)
                expect(share.locator('#observation-title')).to_have_text(name)
                fixed=share.locator('[data-observation-url]').get_attribute('href')
                share.goto(origin+fixed)
                expect(share.locator('#observation-title')).to_have_text(name)
                q=parse_qs(urlsplit(share.url).query)
                assert q=={k:selected[k] for k in ['area','stop','lang']},q
                visits.append({'area':q['area'][0],'stop':q['stop'][0],'name':name,'share':fixed})
            finally:share.close()
            next_=page.locator('[data-route-direction=next]')
            if index+1<len(recorded):next_.click()
            else:expect(next_).to_have_count(0)
        return {'name':siteName,'scope':access,'observations':visits}
    finally:page.close()


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                ctx=browser.new_context(java_script_enabled=False,viewport={'width':390,'height':844})
                rows={}
                for site in IDS:
                    pair={lang:visit(ctx,origin,site,lang) for lang in ['en','zh']}
                    assert [[s['area'],s['stop']] for s in pair['zh']['observations']]==[[s['area'],s['stop']] for s in pair['en']['observations']]
                    rows[site]=pair
                print(json.dumps({'item':'EARTH-26.08','environment':'local public directory and fixed links, 390px Chromium with JavaScript disabled','routes':rows},ensure_ascii=False,indent=2))
                ctx.close();browser.close()
        finally:server.terminate()
