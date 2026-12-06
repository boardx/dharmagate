"""Replay the five recovered Mac destinations on the offline practice and canon host."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, urldefrag, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
UNIT = 'T19n0945'
HASH = 'ae261d68ba2457fcf3d556ac1ffa251594e3ca1479b74407cab2ffee3e7764e9'
TARGETS = [('/zh/library', '/canon/zh'), ('/practice/sounds', '/canon/zh?unit='+UNIT+'&juan=6')]
for p, line in [(20,'0128b18'),(21,'0130c18'),(22,'0131b06')]:
    TARGETS.append(('/practice/sounds', f'/canon/zh?unit={UNIT}&page={p}#{UNIT}:{line}'))


@contextmanager
def server(xml):
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'PORT':'0','HOST':'127.0.0.1','DG_PRACTICE_CANON_XML':str(xml)}) as process:
        try: yield 'http://'+urlsplit(json.loads(process.stdout.readline())['preview']).netloc
        finally: process.terminate()


@contextmanager
def credential_host(xml, credentials, translation):
    env={**os.environ,'PORT':'0','DG_PRACTICE_CANON_XML':str(xml),'DG_STEWARD_DEV_CREDENTIALS':str(credentials),
         'DG_STUDY_BILARA_MN10':str(translation)}
    with subprocess.Popen(['node','tools/cloud-practice/steward-preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,env=env) as process:
        try:
            url=urlsplit(process.stdout.readline().strip())
            if url.hostname!='127.0.0.1':raise RuntimeError('Loopback main site did not start')
            yield 'http://'+url.netloc
        finally:process.terminate()


def run(xml, output, main_site=None):
    results=[]
    with (server(xml) if main_site is None else main_site) as host, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for mobile in (False, True):
            ctx=browser.new_context(viewport={'width':390 if mobile else 1100,'height':840},has_touch=mobile,is_mobile=mobile)
            page=ctx.new_page()
            for start,to in TARGETS:
                page.goto(host+start)
                link=page.locator('a[href="'+to+'"]:visible').first
                if mobile:link.tap()
                else:link.focus();link.press('Enter')
                entry={'input':'touch' if mobile else 'keyboard','from':start,'to':to}
                if '?' not in to:
                    expect(page.locator('#canon-tree summary').first).to_be_visible()
                    entry['catalogueUnits']=(page.request.get(host+'/canon/zh/api/catalogue').json())['sourceUnits']
                    assert entry['catalogueUnits']==1
                else:
                    expect(page.locator('#page-label')).to_contain_text('卷 6',timeout=25000)
                    expect(page.locator('#header')).to_contain_text('Available for non-commercial use when distributed with this header intact.')
                    entry['page']=page.locator('#page-label').inner_text()
                    expected_page=parse_qs(urlsplit(to).query).get('page', ['20'])[0]
                    assert f"{expected_page} / 40" in entry['page']
                    _,fragment=urldefrag(to)
                    if fragment:
                        target=page.locator('[id="'+fragment+'"]')
                        expect(target).to_be_in_viewport()
                        assert page.url.endswith('#'+fragment)
                        entry['anchor']=fragment
                        entry['lineSha256']=hashlib.sha256(target.inner_text().encode()).hexdigest()
                entry['arrived']=urlsplit(page.url).path
                page.go_back()
                assert urlsplit(page.url).path==start
                results.append(entry)
            ctx.close()
        source=browser.new_page().request.get(host+'/canon/zh/api/source/'+UNIT)
        assert source.ok and hashlib.sha256(source.body()).hexdigest()==HASH
        historical={}
        if main_site is not None:
            audit=browser.new_page()
            for target in ['/canon','/chatrooms','/explore','/explore/research','/explore?kind=school','/whitepaper','/zh/articles','/#experience','/zh#agents']:
                response=audit.request.get(host+target)
                fragment=urlsplit(target).fragment
                found=None
                if fragment and response.ok:
                    audit.goto(host+target)
                    found=bool(audit.locator('[id="'+fragment+'"]').count())
                historical[target]={'status':response.status,'final':urlsplit(response.url).path,
                                    'fragmentFound':found if fragment else None}
            audit.close()
        output.write_text(json.dumps({'historical':historical,'host':'credential main site' if main_site else 'practice preview','browser':browser.version,'unit':UNIT,'xmlSha256':HASH,'targets':results},
                                    ensure_ascii=False,indent=2)+'\n')
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('xml',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--main-site', nargs=2, type=Path, metavar=('CREDENTIAL_BINDINGS','MN10_TRANSLATION'))
    args=parser.parse_args()
    host=credential_host(args.xml.resolve(),*(v.resolve() for v in args.main_site)) if args.main_site else None
    run(args.xml.resolve(),args.output,host)
