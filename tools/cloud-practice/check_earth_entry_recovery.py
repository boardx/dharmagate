"""Exercise local entry recovery with a fresh browser profile for each language and width."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def check(browser, origin, lang, touch):
    context = browser.new_context(viewport={'width':390 if touch else 1280,'height':844},
                                  has_touch=touch, is_mobile=touch)
    context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == urlsplit(origin).netloc else route.abort())
    try:
        page = context.new_page()
        steps = {}
        for name, suffix in [('archive', ''), ('application', '/steward')]:
            response = page.goto(origin+'/monastery/earth/sites/DG-99'+suffix+'?lang='+lang)
            assert response.status == 404
            expect(page.locator('html')).to_have_attribute('lang', 'en' if lang=='en' else 'zh-CN')
            page.locator('main a').click()
            expect(page.locator('#DG-01 [data-site-primary]')).to_be_visible()
            assert page.url == origin+'/monastery/earth?lang='+lang+'&view=text'
            steps[name] = {'missing':response.status,'recoveredDirectory':urlsplit(page.url).path,'lang':lang}
        page.locator('#DG-01 [data-site-primary]').click()
        site='/monastery/earth/sites/DG-01'
        page.locator('[data-steward-site="DG-01"]').click()
        login = page.locator('a[target="_blank"][href$="/login"]')
        expect(login).to_be_visible()
        with page.expect_popup() as opened:
            login.click()
        popup = opened.value
        expect(popup.locator('form')).to_be_visible()
        assert urlsplit(popup.url).path=='/'+lang+'/login'
        popup.close()
        page.locator('main a').first.click()
        assert urlsplit(page.url).path==site
        steps['signedOut']={'login': '/'+lang+'/login','returnedSite':site}
        response=page.goto(origin+site+'/room/huazang?lang='+lang+'&room=missing')
        assert response.status==400
        page.locator('[data-room-guide]').click()
        assert urlsplit(page.url).path==site+'/guide/huazang'
        expect(page.locator('html')).to_have_attribute('lang','en' if lang=='en' else 'zh-CN')
        steps['room']={'invalidInvitation':response.status,'recoveredGuide':urlsplit(page.url).path,'lang':lang}
        return {'width':390 if touch else 1280,'touchSimulation':touch,'lang':lang,'steps':steps}
    finally:
        context.close()


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output',type=Path)
    args=cli.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/steward-preview.mjs','--fixture-accounts'],cwd=ROOT,
                          env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True) as host:
        try:
            url=urlsplit(host.stdout.readline().strip())
            assert url.hostname=='127.0.0.1'
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
                try:
                    cases=[check(browser,'http://'+url.netloc,lang,touch) for touch in [False,True] for lang in ['en','zh']]
                    args.output.write_text(json.dumps({'browser':browser.version,'cases':cases},indent=2)+'\n')
                finally:
                    browser.close()
        finally:
            host.terminate()

if __name__=='__main__':
    main()
