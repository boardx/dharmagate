"""Verify the current southern, middle, northern and eastern campus observation cards."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, urljoin, urlsplit
from lxml import html
from playwright.sync_api import expect, sync_playwright
from check_nalanda_local_note_pairs import ROOT, read


SEGMENTS={'south':['temple-3'],'middle':['m9-court','gallery','cell','m9-north-cell'],'north':['temple-14'],
          'east':['m5-east','east-t2','east-sarai']}
CAMPUS='/monastery/earth/sites/DG-28/campus'


@contextmanager
def preview(root):
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'},text=True) as server:
        try:yield 'http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        finally:server.terminate()


def card_parts(origin,url):
    doc=html.fromstring(read(urljoin(origin,url)))
    return (doc.get_element_by_id('route-observation').text_content(),
            doc.xpath('//*[@aria-labelledby="route-observation"]/p[1]')[0].text_content(),
            doc.xpath('//*[@data-return-stop]/@href')[0],doc.xpath('//*[@data-component-notes]/@href')[0])


def collect(browser,origin,older,lang,selected=None):
    touch=lang=='zh'
    ctx=browser.new_context(viewport={'width':390 if touch else 1280,'height':800},has_touch=touch,is_mobile=touch)
    page=ctx.new_page()
    try:
        register=html.fromstring(read(origin+CAMPUS+'?lang='+lang+'&q=DG-28&region=asia'))
        stops=register.xpath('//*[@id="campus-stops"]/li')
        assert {s.get('id')[5:] for s in stops}=={i for ids in SEGMENTS.values() for i in ids}
        rows=[]
        for segment,ids in SEGMENTS.items():
            for sid in ids:
                if selected and selected!=sid:continue
                stop=register.get_element_by_id('stop-'+sid)
                href=stop.xpath('.//*[@data-stop-notes]/@href')[0]
                title,note,restore,evidence=card_parts(origin,href)
                assert title==stop.xpath('./strong')[0].text_content() and note==stop.xpath('./p')[0].text_content()
                assert urlsplit(restore).fragment=='stop-'+sid
                doc=html.fromstring(read(urljoin(origin,evidence)))
                group=doc.get_element_by_id(urlsplit(evidence).fragment)
                assert group.xpath('.//*[@data-component-return]/@href')==[href]
                components=[{'part':row.get('data-component'),'basis':row.xpath('./p')[0].text_content(),
                             'use':row.xpath('./p')[2].text_content(),
                             'sourceIds':row.xpath('.//*[@data-component-source]/@data-component-source')}
                            for row in group.xpath('.//*[@data-component]')]
                assert components and any(c['sourceIds'] for c in components)
                assert any('原创示意几何' in c['use'] or 'original project geometry' in c['use'].lower() for c in components),sid
                if sid=='temple-14':
                    plan=next(c for c in components if c['part']=='plan')
                    assert 'T12' in plan['basis'] and 'T13' in plan['basis']
                    assert 'vmis-nalanda-labelled-plan' in plan['sourceIds']
                old=None
                if sid in ['temple-3','m9-court','gallery','cell','temple-14'] and older:
                    original=card_parts(older,href)
                    assert original[0]==title and original[2:]==(restore,evidence),(sid,original,restore)
                    if sid=='gallery':
                        assert note.startswith(original[1]),(sid,original[1],note)
                    else:
                        assert original[1]==note,(sid,original[1],note)
                    old={'sameTitleAndLinks':True,'noteUnchanged':original[1]==note,'retainedOriginalNote':note.startswith(original[1]),'sha256':hashlib.sha256((title+'\n'+note).encode()).hexdigest(),
                         'oldStop':parse_qs(urlsplit(href).query)['stop'][0]}
                if sid=='m9-north-cell':
                    assert group.xpath('.//a[contains(@href,"21777.pdf")]')
                page.goto(urljoin(origin,href))
                back=page.locator('[data-return-stop]')
                back.tap() if touch else back.click()
                page.wait_for_url('**/campus?**#stop-'+sid,wait_until='domcontentloaded')
                page.locator('#campus-start:visible,#campus-canvas:visible').first.wait_for()
                start=page.locator('#campus-start')
                if start.is_visible():start.tap() if touch else start.click()
                canvas=page.locator('#campus-canvas')
                expect(canvas).to_have_attribute('data-stop',sid)
                expect(page.locator('#stop-'+sid)).to_have_attribute('aria-current','location')
                pose=canvas.evaluate('''c=>{const g=c.getContext('webgl'),p=g.getParameter(g.CURRENT_PROGRAM);
                        const u=k=>g.getUniform(p,g.getUniformLocation(p,k));return [...u('camera'),u('eye'),u('pitch')]}''')
                actual=page.locator('#route-text-link').get_attribute('href')
                assert parse_qs(urlsplit(actual).query)['stop']==parse_qs(urlsplit(href).query)['stop']
                rows.append({'segment':segment,'id':sid,'building':stop.get('data-building-id'),'lang':lang,
                             'title':title,'note':note,'href':href,'return':restore,'pose':pose,
                             'sourceCard':evidence,'components':components,'legacyCard':old})
                print(lang,segment,sid,pose[:2],flush=True)
        return rows
    finally:ctx.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--stop',choices=[sid for ids in SEGMENTS.values() for sid in ids])
    parser.add_argument('--older-root',type=Path,required=True)
    args=parser.parse_args()
    with preview(ROOT) as origin,preview(args.older_root) as older,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        try:result=[row for lang in ['en','zh'] for row in collect(browser,origin,older,lang,args.stop)]
        finally:browser.close()
        args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
