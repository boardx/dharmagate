"""Repeat the directory selection with keyboard and touch on real catalog routes."""
import json
import subprocess
import unittest
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect
from test_first_visit import FirstVisitTest as PreviewHost
from test_directory_history import ROOT, DirectoryHistoryTest


class DirectoryReturnChoices(unittest.TestCase):
    setUpClass = classmethod(PreviewHost.setUpClass.__func__)

    def activate(self, page, link, touch):
        if touch:
            link.tap()
            return
        for _ in range(180):
            if link.evaluate('node => node === document.activeElement'):
                page.keyboard.press('Enter')
                return
            page.keyboard.press('Tab')
        self.fail('Control unreachable with Tab: ' + link.inner_text())

    def test_real_walk_and_text_site_return_to_selected_card(self):
        for touch in (False, True):
            context = self.browser.new_context(
                viewport={'width': 390 if touch else 1024, 'height': 800},
                is_mobile=touch, has_touch=touch, reduced_motion='reduce')
            try:
                page = context.new_page()
                for site, walk in [('DG-52', True), ('DG-80', False)]:
                    with self.subTest(site=site, touch=touch):
                        page.goto(self.base + '/monastery/earth?lang=en&q=' + site)
                        card = page.locator('#' + site + ' [data-site-primary]')
                        self.activate(page, card, touch)
                        expect(page.locator('#site-title')).to_have_attribute('data-site-id', site)
                        self.assertEqual(urlsplit(page.url).path, '/monastery/earth/sites/' + site)
                        if walk:
                            self.activate(page, page.locator('#campus-start'), touch)
                            expect(page.locator('#campus-canvas')).to_be_focused(timeout=30000)
                            self.activate(page, page.locator('#campus-close'), touch)
                            expect(page.locator('#campus-start')).to_be_focused()
                        else:
                            expect(page.locator('#campus-start')).to_have_count(0)
                        self.activate(page, page.get_by_role('link', name='Back to the directory'), touch)
                        expect(card).to_be_focused()
                        expect(page.locator('#q')).to_have_value(site)
                        self.assertEqual(urlsplit(page.url).fragment, site)
                        print(json.dumps({'site': site, 'touch': touch, 'walk': walk,
                                          'selected': urlsplit(page.url).fragment}), flush=True)
            finally:
                context.close()

    def real_catalog_shell(self):
        # Serve the recovered map client with all actual catalog coordinates;
        # the optional map shell itself is a development host.
        rows=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {sites} from './apps/web/src/earth/site-directory-data.mjs';console.log(JSON.stringify(sites))"],cwd=ROOT))
        self.assertEqual(len(rows),81)
        return DirectoryHistoryTest.map_shell({'sites':rows,'samples':[]})

    def test_shared_archive_without_history_returns_to_visible_selection(self):
        shell=self.real_catalog_shell()
        for touch in (False,True):
            for site,region in [('DG-52','asia'),('DG-80','africa')]:
                with self.subTest(site=site,touch=touch):
                    sender=self.browser.new_context()
                    try:
                        source=sender.new_page()
                        source.goto(self.base+'/monastery/earth?lang=en&q='+site+'&region='+region)
                        source.locator('#'+site+' [data-site-primary]').click()
                        deep=source.url
                        if site=='DG-52':
                            source.locator('[data-area-sequence="intro-walk"] a').last.click()
                            deep=source.locator('[data-observation-url]').evaluate('a=>a.href')
                    finally:sender.close()
                    context=self.browser.new_context(has_touch=touch,is_mobile=touch,
                        viewport={'width':390 if touch else 1024,'height':800})
                    context.route('**/preview/globe?*', lambda route:route.fulfill(content_type='text/html',body=shell))
                    try:
                        page=context.new_page()
                        page.goto(deep)
                        self.assertEqual(page.evaluate('history.length'),2)
                        self.assertEqual(page.evaluate('sessionStorage.length'),0)
                        if site=='DG-52':expect(page.locator('#observation-title')).to_have_text('Pagoda forecourt')
                        open_map=page.get_by_role('link',name='Show this site on the map')
                        expect(open_map).to_be_visible()
                        target=open_map.get_attribute('href')
                        tap=lambda target:target.tap() if touch else target.press('Enter')
                        tap(open_map)
                        q=site if site=='DG-80' else ''
                        expect(page.locator('#search')).to_have_value(q)
                        expect(page.locator('.earth-map-filters [name=region]')).to_have_value(region if q else '')
                        marker=page.locator('[data-origin-site="'+site+'"]')
                        expect(marker).to_be_focused()
                        print(json.dumps({'shared':urlsplit(deep).path+'?'+urlsplit(deep).query,'device':'touch' if touch else 'keyboard',
                            'map':target,'focused':marker.get_attribute('data-origin-site'),'q':q,'region':region if q else ''}),flush=True)
                        page.goto(deep)
                        tap(page.get_by_role('link',name='Back to the directory'))
                        expect(page.locator('#'+site+' [data-site-primary]')).to_be_focused()
                        self.assertEqual(urlsplit(page.url).fragment,site)
                        expect(page.locator('#q')).to_have_value(q)
                    finally:context.close()

    def test_stale_filter_and_emei_permalink_preserve_a_reachable_return(self):
        page=self.browser.new_page()
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth/sites/DG-80?lang=en&q=DG-52&region=africa&rank=bogus#site-title')
        back=page.get_by_role('link',name='Show this site in matching results')
        href=urlsplit(back.get_attribute('href'))
        self.assertEqual(parse_qs(href.query),{'lang':['en'],'region':['africa']})
        back.click()
        expect(page.locator('#DG-80 [data-site-primary]')).to_be_focused()
        self.assertEqual(urlsplit(page.url).fragment,'DG-80')
        page.goto(self.base+'/monastery/earth/sites/DG-01?lang=en')
        page.locator('[data-area-sequence="summit"] a').first.click()
        permalink=page.locator('[data-observation-url]').evaluate('a=>a.href')
        self.assertNotIn('point=',permalink)
        recipient=self.browser.new_context()
        self.addCleanup(recipient.close)
        shell=self.real_catalog_shell()
        recipient.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=shell))
        receipt=recipient.new_page()
        receipt.goto(permalink)
        resolved=parse_qs(urlsplit(receipt.locator('#site-title').get_attribute('data-map-target')).query)
        self.assertEqual(resolved['point'],['huazang'])
        receipt.get_by_role('link',name='Show this site on the map').press('Enter')
        expect(receipt.locator('[data-guide-point="huazang"]')).to_have_attribute('aria-pressed','true')
        expect(receipt.locator('[data-origin-site="DG-01"]')).to_be_focused()
        print(json.dumps({'staleReturn':href.geturl(),'sharedSummitArea':permalink.split('?')[-1],'resolvedMap':resolved}),flush=True)
