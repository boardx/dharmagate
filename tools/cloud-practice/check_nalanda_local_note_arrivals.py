"""Open actual bilingual local notes and restore each named stop in software WebGL."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright
from check_nalanda_local_note_pairs import ROOT, audit


def run(browser,origin,lang,cards):
    touch=lang=='zh'
    context=browser.new_context(viewport={'width':390 if touch else 1280,'height':800},has_touch=touch,is_mobile=touch)
    try:
        page=context.new_page()
        for index,card in enumerate(cards):
            name=card['stop']
            query=urlencode({'lang':lang,'note':name,'q':'DG-28','region':'asia'})
            page.goto(origin+card['route']+'?'+query+'#observation-title')
            back=page.locator('#observation-title [data-return-stop]')
            back.tap() if touch else back.click()
            page.wait_for_url('**#stop-'+name,wait_until='domcontentloaded')
            assert urlsplit(page.url).fragment=='stop-'+name
            start=page.locator('#campus-start')
            start.tap() if touch else start.click()
            canvas=page.locator('#campus-canvas')
            expect(canvas).to_have_attribute('data-stop',name)
            pose=canvas.evaluate('''c=>{const gl=c.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);
                const u=k=>gl.getUniform(p,gl.getUniformLocation(p,k));return [...u('camera'),u('eye'),u('pitch')]}''')
            w,e,n,s=card['bounds']
            assert w-.001<=pose[0]<=e+.001 and n-.001<=pose[1]<=s+.001,(card,pose)
            card.setdefault('arrivals',{})[lang]=pose
            print(lang,index+1,card['route'].split('/campus/')[1],name,flush=True)
    finally:
        context.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--new-since',type=Path,help='check newly registered or relocated observation ranges since a prior inventory')
    args=parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            cards=audit(origin)
            if args.new_since:
                def identity(card):return (card['route'],card['stop'],tuple(card['bounds']),tuple(card['title']))
                prior={identity(c) for c in json.loads(args.new_since.read_text())}
                cards=[card for card in cards if identity(card) not in prior]
                assert cards,'no new or relocated observations'
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    for lang in ['en','zh']:run(browser,origin,lang,cards)
                finally:browser.close()
            args.output.write_text(json.dumps(cards,ensure_ascii=False,indent=2)+'\n')
        finally:server.terminate()
