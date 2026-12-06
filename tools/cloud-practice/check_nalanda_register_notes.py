"""Follow the building register's text route, including with scripts disabled."""
import argparse
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def visit(browser, origin, lang, touch, prior):
    context = browser.new_context(viewport={'width': 390 if touch else 980, 'height': 844},
                                  is_mobile=touch, has_touch=touch, java_script_enabled=not touch)
    page = context.new_page()

    def activate(link):
        if touch:
            link.tap()
        else:
            link.focus()
            page.keyboard.press('Enter')

    page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-28')
    activate(page.locator('#DG-28 [data-site-primary]'))
    activate(page.locator('nav a[href="#campus-buildings"]'))
    records = page.locator('[data-building-record]')
    expect(records).to_have_count(17)
    observed = []
    for record in records.all():
        assert len(record.locator('dd').all_text_contents()) == 2
    for site, stops in [('T3', ['temple-3']), ('M9', ['m9-court', 'gallery', 'cell']), ('T14', ['temple-14'])]:
        record = records.filter(has=page.locator('h4',has_text=site))
        if prior:
            assert record.locator('a[href*="/route-notes"]').count() == 0
            continue
        for stop in stops:
            activate(record.locator('a[data-record-notes="'+stop+'"]'))
            expect(page).to_have_url(re.compile(r"/route-notes\?.*#route-observation$"))
            query = parse_qs(urlsplit(page.url).query)
            assert query['q'] == ['DG-28'] and query['lang'] == [lang], query
            heading = page.locator('#route-observation').inner_text()
            assert len(page.locator('#route-sources a').all()) >= 3
            activate(page.locator('[data-stop-building-record]'))
            expect(page).to_have_url(re.compile('#nalanda-building-'+site+'$'))
            expect(record.locator('h4')).to_be_in_viewport()
            observed.append({'building':site,'stop':stop,'title':heading})
    print(json.dumps({'language':lang,'touchEmulation':touch,'scripts':not touch,'records':17,
                      'readingLoops':observed},ensure_ascii=False),flush=True)
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prior',type=Path)
    args = parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=args.prior or ROOT,
                          env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True) as server:
        try:
            origin = 'http://' + urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=shutil.which('chromium'))
                for lang, touch in [('en',False),('zh',True)]:
                    visit(browser,origin,lang,touch,bool(args.prior))
                browser.close()
        finally:
            server.terminate()
