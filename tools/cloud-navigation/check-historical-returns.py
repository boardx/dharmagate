"""Exercise recovered Mac links on the credential development main site."""
import argparse
import json
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright
import importlib.util

spec = importlib.util.spec_from_file_location('canon_links', Path(__file__).with_name('check-practice-canon-links.py'))
canon_links = importlib.util.module_from_spec(spec)
spec.loader.exec_module(canon_links)

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('credentials', type=Path)
    p.add_argument('translation', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    cases = {}
    with canon_links.credential_host('', args.credentials, args.translation) as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for mobile in (False, True):
            page = browser.new_page(viewport={'width': 375 if mobile else 1100, 'height': 840}, has_touch=mobile)
            for path in ['/canon','/chatrooms','/explore','/explore?kind=school','/explore/research','/whitepaper','/zh/articles','/#experience','/zh#agents']:
                for start in ['/zh/library','/zh/practice']:
                    page.goto(origin+start)
                    link = page.locator('a[href="'+path+'"]:visible').first
                    if link.count(): break
                assert link.count(), path
                with page.expect_navigation() as event:
                    if mobile: link.tap()
                    else:
                        link.focus()
                        link.press('Enter')
                dest=page.url.removeprefix(origin)
                fragment=path.partition('#')[2]
                row={'from':start,'final':dest,'status':event.value.status,'lang':page.locator('html').get_attribute('lang')}
                if fragment:
                    row['anchorPresent']=bool(page.locator('[id="'+fragment+'"]').count())
                else:
                    assert row['status']==404 and '开发版本' in page.locator('main').inner_text(), path
                    recovery=page.locator('main nav a').first
                    row['recovery']=recovery.get_attribute('href')
                    recovery.click()
                    assert page.url==origin+row['recovery']
                    page.go_back()
                page.go_back()
                assert page.url==origin+start
                cases[('touch ' if mobile else 'keyboard ')+path]=row
            redirect=page.request.get(origin+'/articles', max_redirects=0)
            assert redirect.status==307 and redirect.headers['location']=='/en/articles'
            assert page.goto(origin+'/articles').status==404
            assert page.locator('html').get_attribute('lang')=='en'
            page.get_by_role('link',name='Home',exact=True).click()
            assert page.url==origin+'/?lang=en'
            page.close()
        cases['/articles']={'status':307,'location':'/en/articles','targetStatus':404,'lang':'en','home':'/?lang=en'}
        browser.close()
    args.output.write_text(json.dumps(cases,ensure_ascii=False,indent=2)+'\n')
