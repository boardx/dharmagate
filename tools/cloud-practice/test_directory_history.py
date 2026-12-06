"""Development regression for directory URLs using a local preview and Chromium."""
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import parse_qsl, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


class DirectoryHistoryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        preview = subprocess.Popen(['node', 'tools/cloud-practice/preview.mjs'], cwd=ROOT,
                                   stdout=subprocess.PIPE, text=True,
                                   env={**os.environ, 'PORT':'0', 'HOST':'127.0.0.1'})
        cls.addClassCleanup(preview.wait)
        cls.addClassCleanup(preview.terminate)
        cls.addClassCleanup(preview.stdout.close)
        address = urlsplit(json.loads(preview.stdout.readline())['preview'])
        cls.origin = f'{address.scheme}://{address.netloc}'
        driver = sync_playwright().start()
        cls.addClassCleanup(driver.stop)
        cls.browser = driver.chromium.launch(executable_path=shutil.which('chromium'))
        cls.addClassCleanup(cls.browser.close)

    def test_share_reload_back_and_forward_keep_the_displayed_filters(self):
        directory = self.origin + '/monastery/earth'
        browser = self.browser
        page = browser.new_page()
        def published_count(filters):
            html=page.request.get(directory+'?lang=en&view=text&'+filters).text()
            return len(re.findall(r'<li id="DG-[0-9]{2}">',html))
        asia_guides=published_count('region=asia&content=guide')
        all_guides=published_count('content=guide')
        self.assertGreater(asia_guides,1)
        self.assertGreater(all_guides,asia_guides)
        page.goto(directory + '?lang=en&view=text&region=asia&content=guide')
        def state(q, region, content, results, lang='en'):
            self.assertEqual(page.locator('html').get_attribute('lang'), lang)
            self.assertEqual(page.locator('#q').input_value(), q)
            self.assertEqual(page.locator('[name=region]').input_value(), region)
            self.assertEqual(page.locator('[name=content]').input_value(), content)
            expect(page.locator('li[id^=DG-]')).to_have_count(results)
        state('', 'asia', 'guide', asia_guides)
        page.locator('#q').fill('ＫＯＹＡ')
        page.get_by_role('button', name='Find sites').click()
        state('ＫＯＹＡ', 'asia', 'guide', 1)
        shared = page.url
        page.reload()
        state('ＫＯＹＡ', 'asia', 'guide', 1)
        page.go_back()
        state('', 'asia', 'guide', asia_guides)
        page.go_forward()
        state('ＫＯＹＡ', 'asia', 'guide', 1)
        self.assertEqual(page.url, shared)
        page.locator('[name=region]').select_option('europe')
        page.locator('[name=content]').select_option('')
        page.locator('#q').fill('Tuscany')
        page.get_by_role('button', name='Find sites').click()
        state('Tuscany', 'europe', '', 1)
        page.go_back()
        state('ＫＯＹＡ', 'asia', 'guide', 1)
        page.go_forward()
        state('Tuscany', 'europe', '', 1)
        page.go_back()
        page.get_by_role('link', name='中文').click()
        state('ＫＯＹＡ', 'asia', 'guide', 1, 'zh-CN')
        page.goto(directory + '?lang=en&view=text&region=unknown&content=guide&q=koya&q=emei')
        state('', '', 'guide', all_guides)
        page.get_by_role('link', name='Clear filters').click()
        state('', '', '', 81)
        expect(page.locator('#q')).to_be_focused()
        page.goto(directory + '?lang=en&view=text#DG-02')
        expect(page.locator('#DG-02 [data-site-primary]')).to_have_attribute('aria-current','location')
        page.evaluate("location.hash='DG-52'")
        expect(page.locator('#DG-52 [data-site-primary]')).to_have_attribute('aria-current','location')
        expect(page.locator('[aria-current]')).to_have_count(1)
        page.evaluate("window.originalStatus = document.querySelector('[role=status]')")
        page.locator('[name=region]').select_option('europe')
        page.locator('[name=rank]').select_option('top10')
        expect(page.locator('#directory-status')).to_contain_text('DG-52 is outside')
        expect(page.locator('li[id^=DG-]')).to_have_count(1)
        page.locator('[name=walk]').select_option('available')
        expect(page.locator('#directory-status')).to_contain_text('1 of 81')
        self.assertTrue(page.evaluate("window.originalStatus === document.querySelector('[role=status]')"))
        page.get_by_role('link', name='Clear filters').click()
        expect(page.locator('#q')).to_be_focused()
        expect(page.locator('#DG-52 [data-site-primary]')).to_have_attribute('aria-current','location')
        expect(page.locator('li[id^=DG-]')).to_have_count(81)
        # Back cancels a queued draft before its first response can replace the restored list.
        page.locator('#q').fill('no such place')
        page.go_back()
        expect(page.locator('li[id^=DG-]')).to_have_count(81)
        expect(page.locator('#q')).to_have_value('')
        # A delayed response from an earlier history entry cannot replace the current results.
        page.evaluate("""
          const originalFetch = window.fetch;
          window.fetch = async (url, options) => {
            const response = await originalFetch(url, options);
            if (new URL(url).searchParams.get('q') === 'stale-query')
              await new Promise(resolve => { window.releaseStaleDirectory = resolve; document.body.dataset.stale = 'held'; });
            return response;
          };
          void 0;
        """)
        page.locator('#q').fill('stale-query')
        expect(page.locator('body')).to_have_attribute('data-stale', 'held')
        page.go_back()
        expect(page.locator('#q')).to_have_value('')
        page.evaluate("releaseStaleDirectory()")
        expect(page.locator('#directory-status')).to_contain_text('81 of 81')
        expect(page.locator('li[id^=DG-]')).to_have_count(81)
        fresh = browser.new_page()
        fresh.goto(shared)
        expect(fresh.locator('li[id^=DG-]')).to_have_count(1)
        expect(fresh.locator('#DG-52 [data-site-primary]')).to_have_text('DG-52 · Wakayama · Mount Kōya · Open the first-person visit')
        expect(fresh.locator('#DG-52 .region')).to_have_text('Asia')

    @staticmethod
    def map_shell(data):
        controls = ('avatar-preset avatar-wave enable flat flat-map globe my-practice-dashboard '
                    'my-practice-open room-host room-host-mute room-join room-leave room-name room-peers '
                    'room-space room-status room-voice sample sample-location '
                    'sample-notice sample-practice sample-sources sample-state sample-title '
                    'selection shared-practice single-player social status').split()
        app = (ROOT / 'apps/web/src/earth/globe-preview-client.mjs').read_text()
        return ('<!doctype html><html lang="en"><meta charset="utf-8">'
                   '<meta name="viewport" content="width=device-width, initial-scale=1"><input id="search"><svg id="flat-map-svg" viewBox="0 0 720 360"></svg>'
                   '<p id="count"></p><ul id="sites"></ul><button id="sample-enter"></button>'
                   '<button id="sample-exit"></button><button id="sample-return"></button>' +
                   ''.join('<input id="room-name">' if id_=='room-name' else
                           '<button id="'+id_+'"></button>' if id_ in ('room-join','room-leave','room-host','room-host-mute') else
                           '<div id="' + id_ + '"></div>' for id_ in controls) +
                   '<script type="application/json" id="data">' + json.dumps(data) +
                   '</script><script>' + app + '</script>')

    def test_archives_show_missing_sources_localized_walk_and_return(self):
        page = self.browser.new_page()
        self.addCleanup(page.close)
        for lang, sources, position, notes in [
            ('en', 'An institutional reference has yet', 'Site coordinates await verification', 'Visit sequence'),
            ('zh', '机构来源待补录', '地点坐标待核', '参访顺序'),
        ]:
            for site in ['DG-02','DG-52']:
                path = '/monastery/earth/sites/' + site
                page.goto(self.origin + path + '?lang=' + lang)
                expect(page.locator('#site-title')).to_be_visible()
                expect(page.locator('section[aria-labelledby=evidence]')).to_contain_text(position)
                if site == 'DG-02':
                    expect(page.locator('main')).to_contain_text(sources)
                else:
                    expect(page.locator('main')).to_contain_text(notes)
                    expect(page.locator('a[href="https://www.koyasan.or.jp/en/meguru/"]')).to_be_visible()
                page.locator('nav a').first.click()
                expect(page.locator('#' + site + ' [data-site-primary]')).to_have_attribute('aria-current','location')

    def test_heritage_sources_and_visitor_navigation_on_both_prototypes(self):
        page = self.browser.new_page()
        self.addCleanup(page.close)
        for site, source_id, visitor in [
            ('DG-28','1502','https://tourism.bihar.gov.in/en/destinations/nalanda/nalanda-ka-khandahar'),
            ('DG-49','592','https://ticket.borobudurpark.com/en/borobudur-temple/'),
        ]:
            page.goto(self.origin + '/monastery/earth/sites/' + site + '?lang=en&view=text')
            page.get_by_role('link',name='Source for this introduction').click()
            self.assertTrue(page.url.endswith('#source-UNESCO-WHC-' + source_id))
            section = page.locator('section[aria-labelledby=evidence]')
            for url in ['https://whc.unesco.org/en/list/' + source_id + '/',
                        'https://whc.unesco.org/en/list/' + source_id + '/maps/', visitor]:
                expect(section.locator('a[href="' + url + '"]')).to_be_visible()
            page.get_by_role('link', name='中文').click()
            expect(page.locator('#site-introduction')).to_have_text('认识此地')
            page.get_by_role('link',name='返回道场目录').click()
            expect(page.locator('#' + site + ' [data-site-primary]')).to_have_attribute('aria-current','location')

    def test_three_card_actions_and_mobile_route_ranges(self):
        fixture=self.map_shell({'samples':[],'sites':[
            {'id':id_, 'name':id_, 'position':{'longitude':i*100-100,'latitude':0}}
            for i,id_ in enumerate(['DG-01','DG-28','DG-02'])]})
        for lang in ['en','zh']:
            page=self.browser.new_page(viewport={'width':390,'height':844},has_touch=True)
            self.addCleanup(page.close)
            page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=fixture))
            for id_ in ['DG-01','DG-28','DG-02']:
                page.goto(self.origin+'/monastery/earth?lang='+lang+'&q='+id_+'&region=asia')
                primary=page.locator('#'+id_+' [data-site-primary]')
                label=primary.locator('strong').inner_text()
                target=urlsplit(primary.get_attribute('href'))
                primary.click()
                if id_!='DG-02':
                    plans=page.locator('[data-route-overview]')
                    expect(plans).to_have_count(3 if id_=='DG-01' else 1)
                    for plan in plans.all():
                        rows=plan.locator('dd')
                        expect(rows).to_have_count(4)
                        for row in rows.all():
                            box=row.bounding_box()
                            self.assertGreaterEqual(box['x'],0)
                            self.assertLessEqual(box['x']+box['width'],390.5)
                            self.assertTrue(row.inner_text())
                directory_return=page.locator('[data-directory-return]' if id_=='DG-28' else 'main > nav > a').first
                directory_return.click()
                expect(page.locator('#'+id_+' [data-site-primary]')).to_be_focused()
                expect(page.locator('#q')).to_have_value(id_)
                page.goto(self.origin+'/preview/globe?lang='+lang)
                page.locator('.earth-map-filters [name=region]').select_option('asia')
                page.locator('#search').fill(id_)
                expect(page.locator('#sites button')).to_have_count(1)
                for entry in ['marker','list']:
                    control=page.locator('[data-origin-site="'+id_+'"]' if entry=='marker' else '#sites [data-site="'+id_+'"]')
                    control.click()
                    action=page.locator('#selection [data-site-primary]')
                    expect(action).to_have_count(1)
                    expect(action).to_have_text(label)
                    where=urlsplit(action.get_attribute('href'))
                    self.assertEqual((where.path,where.fragment),(target.path,target.fragment))
                    action.click()
                    if id_=='DG-01':
                        page.locator('[data-area-entry=wannian]').click()
                        self.assertIn('point=wannian',page.url)
                    shared=page.url
                    page.locator('[data-map-return]').click()
                    expect(page.locator('.earth-map-filters [name=region]')).to_have_value('asia')
                    expect(page.locator('#search')).to_have_value(id_)
                    expect(page.locator('#sites button')).to_have_count(1)
                    expect(control).to_be_focused()
                    # A separate recipient has none of the sender's session camera records.
                    recipient=self.browser.new_page(viewport={'width':390,'height':844})
                    try:
                        recipient.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=fixture))
                        recipient.goto(shared)
                        recipient.locator('[data-map-return]').click()
                        expect(recipient.locator('#sites button')).to_have_count(1)
                        expect(recipient.locator('#search')).to_have_value(id_)
                        expect(recipient.locator('[data-origin-site="'+id_+'"]' if entry=='marker' else '#sites [data-site="'+id_+'"]')).to_be_focused()
                    finally:recipient.close()

    def test_filtered_map_pins_selection_and_directory_use_the_same_ids(self):
        # These three synthetic positions exercise the SVG controls, not institutional coordinates.
        data = {'sites': [{'id': id_, 'name': 'Fixture ' + id_,
                           'position': {'longitude': -100 + 100*i, 'latitude': 0}} for i, id_ in
                          enumerate(['DG-02','DG-52','DG-61'])], 'samples': []}
        fixture = self.map_shell(data)
        page = self.browser.new_page()
        self.addCleanup(page.close)
        page.route('**/test-map?*', lambda route: route.fulfill(content_type='text/html', body=fixture))
        page.goto(self.origin + '/test-map?lang=en')
        page.locator('select[name=rank]').wait_for()
        status = page.locator('#count')
        page.evaluate("window.originalStatus = document.querySelector('#count')")
        def check(*expected):
            pins = page.locator('#flat-map-svg circle:visible')
            cards = page.locator('#sites button')
            expect(cards).to_have_count(len(expected))
            self.assertEqual(cards.evaluate_all('nodes => nodes.map(n => n.dataset.site)'), list(expected))
            self.assertEqual(pins.evaluate_all('nodes => nodes.map(n => n.dataset.site)'), list(expected))
            expect(status).to_contain_text(str(len(expected)) + ' / 3')
        check('DG-02','DG-52','DG-61')
        page.locator('button[data-site=DG-52]').click()
        page.locator('[name=rank]').select_option('top10')
        check('DG-52','DG-61')
        page.locator('[name=region]').select_option('europe')
        check('DG-61')
        expect(page.locator('#selection')).to_be_hidden()
        expect(status).to_contain_text('outside')
        page.locator('[name=walk]').select_option('available')
        check('DG-61')
        page.get_by_role('button', name='Clear filters').click()
        check('DG-02','DG-52','DG-61')
        expect(page.locator('#search')).to_be_focused()
        expect(page.locator('#selection')).to_be_visible()
        expect(page.locator('#sites [aria-current]')).to_have_count(1)
        page.locator('[data-origin-site=DG-02]').press('Enter')
        expect(page.locator('#sites button[data-site=DG-02]')).to_have_attribute('aria-current', 'location')
        self.assertTrue(page.evaluate("window.originalStatus === document.getElementById('count')"))

    def test_keyboard_clusters_mobile_widths_and_shared_archive_return(self):
        # The recovered client runs against a small host fixture. Coordinates and
        # gate dimensions belong to this test. The directory and its archives
        # are served by the unmodified local preview.
        data = {'sites': [
            {'id': key, 'name': key, 'position': {'longitude': x, 'latitude': y}}
            for key, x, y in [('DG-01', 0, 0), ('DG-02', 1, 1), ('DG-03', 80, 40)]],
            'samples': [{'id': 'DG-01', 'name': 'Fixture gate', 'label': 'Fixture',
                         'anchor': {'latitude': 0, 'longitude': 0}, 'gate': {},
                         'sources': [], 'defaultPoint': 'huazang', 'childPoints': [
                             {'id': point, 'label': point, 'description': 'Fixture stop',
                              'anchor': {'longitude': i, 'latitude': i}}
                             for i, point in enumerate(['baoguo', 'wannian', 'huazang'])]}]}
        shell = self.map_shell(data)
        for width in (320, 390, 768):
            with self.subTest(width=width):
                touch = width < 768
                context = self.browser.new_context(viewport={'width': width, 'height': 850},
                                                   is_mobile=touch, has_touch=touch)
                try:
                    page = context.new_page()
                    page.set_default_timeout(5000)
                    def map_route(route):
                        route.fulfill(content_type='text/html; charset=utf-8', body=shell)
                    page.route('**/preview/globe?*', map_route)
                    def activate(control):
                        if touch:
                            control.tap()
                        else:
                            for _ in range(160):
                                if control.evaluate('el => el === document.activeElement'):
                                    break
                                page.keyboard.press('Tab')
                            expect(control).to_be_focused()
                            page.keyboard.press('Enter')
                    def check_width():
                        self.assertEqual(page.evaluate('document.documentElement.scrollWidth'), width)
                        self.assertEqual(page.evaluate("""[...document.querySelectorAll('input,select,button,a')].filter(el => {
                            const rect=el.getBoundingClientRect();
                            return rect.width && (rect.left < -1 || rect.right > innerWidth+1);
                        }).map(el=>el.textContent)"""), [])

                    page.goto(self.origin + '/monastery/earth?lang=en')
                    check_width()
                    page.locator('select[name=region]').select_option('europe')
                    expect(page.locator('#directory-status')).to_contain_text('8 of 81')
                    activate(page.locator('#DG-61 [data-site-primary]'))
                    activate(page.get_by_role('link', name='Back to the directory'))
                    expect(page.locator('#DG-61 [data-site-primary]')).to_be_focused()

                    page.goto(self.origin + '/preview/globe?lang=en')
                    page.locator('.earth-map-filters select').first.wait_for()
                    check_width()
                    cluster = page.locator('[data-origin-site="DG-01"]')
                    single = page.locator('[data-origin-site="DG-03"]')
                    activate(cluster)
                    if not touch:
                        expect(page.locator('#earth-cluster-sites button').first).to_be_focused()
                        page.keyboard.press('Escape')
                        expect(cluster).to_be_focused()
                        activate(cluster)
                    activate(page.locator('#earth-cluster-sites [data-site="DG-01"]'))
                    expect(page.locator('#selection h2')).to_be_focused()
                    check_width()
                    activate(page.locator('#selection [data-gate]'))
                    activate(page.locator('#sample-enter'))
                    self.assertIn('stop=inside', page.url)
                    activate(page.locator('#sample-return'))
                    expect(cluster).to_be_focused()
                    activate(page.get_by_role('link', name='Open site details'))
                    expect(page.locator('#site-title')).to_be_focused()
                    activate(page.locator('[data-map-return]'))
                    expect(cluster).to_be_focused()
                    self.assertIn('point=huazang', page.url)
                    activate(single)
                    expect(page.locator('#selection h2')).to_be_focused()
                    activate(page.get_by_role('button', name='Return to map markers'))
                    expect(single).to_be_focused()
                    activate(single)
                    activate(page.get_by_role('link', name='Open site details'))
                    page.wait_for_url('**/sites/DG-03?**')
                    shared = page.url
                    page.goto('about:blank')
                    page.goto(shared)
                    activate(page.locator('[data-map-return]'))
                    expect(single).to_be_focused()
                    page.locator('.earth-map-filters select[name=region]').select_option('europe')
                    expect(page.locator('#flat-map-svg [data-origin-site]')).to_have_count(0)
                    activate(page.get_by_role('button', name='Clear filters'))
                    expect(cluster).to_be_visible()

                    page.unroute('**/preview/globe?*', map_route)
                    page.goto(shared)
                    activate(page.get_by_role('link', name='Back to the directory'))
                    expect(page.locator('#DG-03 [data-site-primary]')).to_be_focused()
                finally:
                    context.close()

    def test_observation_sharing_bilingual_clipboard_and_manual_copy(self):
        sender = self.browser.new_context(permissions=['clipboard-read','clipboard-write'])
        self.addCleanup(sender.close)
        page = sender.new_page()
        path = '/monastery/earth/sites/DG-23'
        page.goto(self.origin + path + '?lang=en&area=intro-walk&stop=2&view=text&room=private&token=x&q=test#private')
        def current():
            return (page.url, page.locator('html').get_attribute('lang'),
                    page.locator('#observation-title').inner_text(), page.locator('#observation-note').inner_text())
        before = current()
        self.assertEqual(before[1:], ('en', 'Education campus', 'Read about the campus and its educational role.'))
        page.get_by_role('button',name='Copy observation link').click()
        expect(page.locator('[data-observation-share]').get_by_role('status')).to_have_text('Link copied.')
        copied = page.evaluate('navigator.clipboard.readText()')
        self.assertEqual(current(), before)
        self.assertEqual(urlsplit(copied).path, path)
        self.assertFalse(urlsplit(copied).fragment)
        self.assertCountEqual(parse_qsl(urlsplit(copied).query),
                              [('area','intro-walk'),('stop','2'),('lang','en'),('view','text')])
        # Exercise the real catch path even on Chromium setups that grant the
        # clipboard permission automatically after a user gesture.
        page.evaluate("""Object.defineProperty(navigator.clipboard,'writeText',{value:async()=>{
                         throw new DOMException('Denied','NotAllowedError')}});void 0;""")
        page.get_by_role('button',name='Copy observation link').click()
        field = page.get_by_role('textbox',name='Observation link for manual copying')
        expect(field).to_have_value(copied)
        expect(field).to_be_focused()
        self.assertEqual(field.evaluate('e=>[e.selectionStart,e.selectionEnd]'), [0,len(copied)])
        self.assertEqual(current(), before)

        clean = self.browser.new_context(locale='zh-CN')
        self.addCleanup(clean.close)
        recipient = clean.new_page()
        recipient.goto(copied)
        expect(recipient.locator('#observation-title')).to_have_text(before[2])
        expect(recipient.locator('#observation-note')).to_have_text(before[3])
        expect(recipient.locator('html')).to_have_attribute('lang','en')

        page.get_by_role('link',name='中文',exact=True).click()
        zh = current()
        self.assertEqual(zh[1:], ('zh-CN','教育园区','阅读园区介绍，了解它在教育方面的作用。'))
        page.get_by_role('button',name='复制观察点链接').click()
        expect(page.locator('[data-observation-share]').get_by_role('status')).to_have_text('链接已复制。')
        copied_zh = page.evaluate('navigator.clipboard.readText()')
        self.assertEqual(copied_zh, copied.replace('lang=en','lang=zh'))
        self.assertEqual(current(), zh)
        opposite = self.browser.new_context(locale='en-US')
        self.addCleanup(opposite.close)
        reader = opposite.new_page()
        reader.goto(self.origin + path + '?lang=zh')
        reader.get_by_role('link',name='English',exact=True).click()
        expect(reader.locator('html')).to_have_attribute('lang','en')
        reader.goto(copied_zh)
        expect(reader.locator('html')).to_have_attribute('lang','zh-CN')
        expect(reader.locator('#observation-title')).to_have_text(zh[2])
        expect(reader.locator('#observation-note')).to_have_text(zh[3])

    def gate_shell(self):
        data = {'sites': [{'id':'DG-01','name':'峨眉山','position':{'longitude':0,'latitude':0}}],
                'samples':[{'id':'DG-01','name':'示意山门','sources':[], 'label':'合成测试',
                            'anchor':{'longitude':0,'latitude':0},'gate':{},'defaultPoint':'huazang',
                            'childPoints':[{'id':'huazang','label':'金顶华藏寺','description':'合成山门说明',
                                            'anchor':{'longitude':0,'latitude':0}}]}]}
        return self.map_shell(data)
    def test_gate_share_keeps_only_supported_observation_fields(self):
        shell = self.gate_shell()
        def start(locale):
            context = self.browser.new_context(locale=locale,permissions=['clipboard-read','clipboard-write'])
            self.addCleanup(context.close)
            context.route('**/preview/globe?*', lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=shell))
            return context.new_page()
        sender = start('en-US')
        sender.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en&room=r&target=x#private')
        root = sender.locator('#gate-observation-share')
        before = sender.url
        root.get_by_role('button',name='Copy observation link').click()
        expect(root.get_by_role('status')).to_have_text('Link copied.')
        share = sender.evaluate('navigator.clipboard.readText()')
        self.assertEqual(sender.url,before)
        self.assertCountEqual(parse_qsl(urlsplit(share).query), [
            ('site','DG-01'),('point','huazang'),('scene','gate'),('stop','inside'),('lang','en'),('view','text')])
        self.assertFalse(urlsplit(share).fragment)
        recipient=start('zh-CN')
        recipient.goto(share)
        expect(recipient.locator('#sample-title')).to_have_text('Huazang Temple at the Golden Summit · Schematic gate')
        expect(recipient.locator('#sample-notice')).to_contain_text('original schematic gate')
        expect(recipient.locator('#sample-location')).to_have_text('Inside the gate')
        root.get_by_role('link',name='中文').click()
        expect(sender.locator('#sample-title')).to_have_text('金顶华藏寺 · 山门样板')
        root.get_by_role('button',name='复制观察点链接').click()
        expect(root.get_by_role('status')).to_have_text('链接已复制。')
        chinese = sender.evaluate('navigator.clipboard.readText()')
        self.assertEqual(chinese,share.replace('lang=en','lang=zh'))
        recipient.goto(chinese)
        expect(recipient.locator('#sample-location')).to_have_text('山门内')
        expect(recipient.locator('#sample-notice')).to_contain_text('合成山门说明')

    def test_invitation_and_guide_return_preserve_gate_stop_without_joining(self):
        shell = self.gate_shell()
        for lang, locale in [('en','zh-CN'),('zh','en-US')]:
            with self.subTest(lang=lang):
                sender = self.browser.new_context(locale=locale,has_touch=True,viewport={'width':390,'height':844})
                self.addCleanup(sender.close)
                sender.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=shell))
                page=sender.new_page()
                page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang='+lang)
                invitation=page.locator('[data-room-invite]').get_attribute('href')
                self.assertEqual(dict(parse_qsl(urlsplit(invitation).query)),dict(site='DG-01',point='huazang',
                                 scene='gate',stop='inside',lang=lang,view='text',room='huazang-preview'))
                recipient=self.browser.new_context(locale=locale,is_mobile=True,has_touch=True,
                                                   viewport={'width':390,'height':844})
                self.addCleanup(recipient.close)
                recipient.grant_permissions([],origin=self.origin)
                recipient.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=shell))
                incoming=recipient.new_page()
                sockets=[]
                incoming.on('websocket',lambda ws:sockets.append(ws.url))
                incoming.goto(invitation)
                expect(incoming.locator('#room-status')).to_contain_text('huazang-preview')
                expect(incoming.locator('#room-join')).to_have_text('Join room' if lang=='en' else '加入房间')
                arrival=incoming.locator('#gate-invite-arrival')
                expect(arrival).to_be_in_viewport(ratio=1)
                expect(arrival.get_by_role('button')).to_have_css('min-height','44px')
                self.assertEqual(incoming.evaluate('scrollY'),0)
                self.assertEqual(recipient.cookies(),[])
                self.assertEqual(incoming.evaluate("Promise.all(['geolocation','camera','microphone'].map(async name=>(await navigator.permissions.query({name})).state))"),['denied']*3)
                expect(arrival).to_contain_text('Huazang gate interior' if lang=='en' else '金顶华藏寺 · 山门内')
                expect(arrival).to_contain_text('huazang-preview')
                if folder:=os.environ.get('DG_INVITE_PREVIEW_EVIDENCE'):
                    dest=Path(folder);dest.mkdir(parents=True,exist_ok=True)
                    incoming.screenshot(path=str(dest/(lang+'-public-invite.png')))
                arrival.get_by_role('button').tap()
                expect(incoming.locator('#room-name')).to_be_focused()
                self.assertEqual(sockets,[])
                incoming.locator('[data-gate-guide]').tap()
                expect(incoming.locator('#current-observation')).to_contain_text('Inside the gate' if lang=='en' else '山门内')
                expect(incoming.locator('html')).to_have_attribute('lang','en' if lang=='en' else 'zh-CN')
                incoming.get_by_role('link',name='← Return to Huazang preview' if lang=='en' else '← 返回华藏寺预览').tap()
                expect(incoming.locator('#sample-location')).to_have_text('Inside the gate' if lang=='en' else '山门内')
                self.assertEqual(sockets,[])
                variant=recipient.new_page()
                variant.goto(invitation+'&room=private-sentinel')
                expect(variant.locator('#gate-invite-arrival')).to_have_count(0)
                self.assertNotIn('private-sentinel',variant.locator('body').inner_text())
                self.assertNotIn('room=',urlsplit(variant.url).query)
                variant.close()
                incoming.locator('#sample-exit').tap()
                expect(incoming.locator('#gate-invite-arrival')).to_have_count(0)
                incoming.goto(invitation)
                with incoming.expect_websocket():
                    incoming.locator('#room-join').tap()
                self.assertEqual(len(sockets),1)
                self.assertEqual(urlsplit(sockets[0]).path,'/preview/globe/room')

    def test_bad_share_parameters_and_adjacent_site_remain_navigable(self):
        page=self.browser.new_page(locale='en-US',has_touch=True)
        self.addCleanup(page.close)
        for site, english, chinese in [('DG-23','Education campus','教育园区'),('DG-24','Open outlook','开阔眺望处')]:
            path=self.origin+'/monastery/earth/sites/'+site
            for lang,title in [('zh',chinese),('en',english)]:
                page.goto(path+'?area=intro-walk&stop=2&lang='+lang)
                page.locator('[data-observation-text]').tap()
                expect(page.locator('#observation-title')).to_have_text(title)
                self.assertEqual(dict(parse_qsl(urlsplit(page.url).query)),dict(area='intro-walk',stop='2',lang=lang,view='text'))
            for stop in ['-1','9','1&stop=2']:
                page.goto(path+'?area=intro-walk&stop='+stop+'&lang=en&lang=zh')
                expect(page.locator('html')).to_have_attribute('lang','zh-CN')
                expect(page.locator('#observation-title')).to_have_count(0)
                page.locator(f'a[href^="/monastery/earth/sites/{site}?"][href*="area=intro-walk"][href*="stop=1"]').first.tap()
                expect(page.locator('#observation-title')).to_be_visible()
        shell=self.gate_shell()
        page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=shell))
        for invalid in ['site=DG-01&site=DG-01','site=-1','site=DG-99']:
            page.goto(self.origin+'/preview/globe?'+invalid+'&room=huazang-preview&lang=en')
            expect(page.locator('#selection')).to_be_hidden()
            expect(page.locator('#sites button')).to_have_count(1)
            self.assertNotIn('room=',page.url)
        page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=wrong&lang=en&lang=zh')
        expect(page.locator('#sample-location')).to_have_text('山门内')
        self.assertNotIn('room=',page.url)

    def test_pending_modules_across_restore_and_new_socket(self):
        page=self.browser.new_page()
        self.addCleanup(page.close)
        page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=self.gate_shell()))
        page.route('**/globe-dashboard-client.js',lambda route:route.fulfill(content_type='text/javascript',
            body='export function mountGlobeDashboard(){return {}}'))
        practice=[];voice=[];rooms=[]
        page.route('**/globe-practice-client.js',lambda route:practice.append(route))
        page.route('**/globe-voice-client.js',lambda route:voice.append(route))
        page.route_web_socket('**/preview/globe/room',lambda route:rooms.append(route))
        page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
        def wait_count(items,count):
            for _ in range(150):
                if len(items)==count:return
                page.wait_for_timeout(20)
            self.fail('Timed out waiting for deferred resource')
        join=page.locator('#room-join')
        join.click();wait_count(rooms,1)
        rooms[0].send(json.dumps({'type':'welcome','room':'huazang-preview','id':'first'}))
        wait_count(voice,1);wait_count(practice,1)
        page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
        page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
        join.click();wait_count(rooms,2)
        rooms[1].send(json.dumps({'type':'welcome','room':'huazang-preview','id':'second'}))
        expect(page.locator('#room-status')).to_contain_text('Joined')
        voice[0].fulfill(content_type='text/javascript',body="""export function mountRoomVoice({container}){
          container.dataset.mounts=String(1+Number(container.dataset.mounts||0));
          return {setRoom(room){container.dataset.member=room.selfId},setPracticeMuted(){},onRoomMessage(){},stop(){}}}""")
        practice[0].fulfill(content_type='text/javascript',body="""export function mountGlobePractice({root}){
          root.dataset.mounts=String(1+Number(root.dataset.mounts||0));
          return {setRoomContext(state){root.dataset.joined=String(state.joined)},snapshot(){return {}},dispose(){}}}""")
        expect(page.locator('#room-voice')).to_have_attribute('data-member','second')
        expect(page.locator('#room-voice')).to_have_attribute('data-mounts','1')
        expect(page.locator('#shared-practice')).to_have_attribute('data-mounts','1')
        expect(page.locator('#shared-practice')).to_have_attribute('data-joined','true')
        page.locator('#room-leave').click()

    def next_request(self, page, requests):
        # Playwright dispatches interception events while its message loop is running.
        for _ in range(100):
            if requests:
                return requests.pop(0)
            page.wait_for_timeout(20)
        self.fail('The browser did not request the expected resource')

    def test_weak_directory_wait_retry_fallback_and_stale_response(self):
        for lang, waiting, failed, again in [
            ('en','Updating directory','Update failed.','failed again'),
            ('zh','正在更新目录','更新失败','再次更新失败'),
        ]:
            with self.subTest(lang=lang):
                page = self.browser.new_page()
                self.addCleanup(page.close)
                path = '/monastery/earth?lang=' + lang + '&view=text'
                page.goto(self.origin + path + '#DG-52')
                pending = []
                page.route('**/monastery/earth?**q=*', lambda route:pending.append(route))
                state = page.locator('[data-resource=directory]')
                page.locator('#q').fill('Koya')
                expect(state).to_contain_text(waiting)
                expect(page.locator('#DG-52 [data-site-primary]')).to_be_visible()
                self.next_request(page,pending).abort()
                expect(state).to_contain_text(failed)
                state.get_by_role('button').click()
                expect(state).to_contain_text(waiting)
                self.next_request(page,pending).continue_()
                expect(page.locator('#directory-results li')).to_have_count(1)
                page.locator('#q').fill('stale-query')
                expect(state).to_contain_text(waiting)
                stale = self.next_request(page,pending)
                page.locator('#q').fill('missing')
                expect(state).to_contain_text(waiting)
                self.next_request(page,pending).abort()
                expect(state).to_contain_text(failed)
                stale.continue_()
                state.get_by_role('button').click()
                self.next_request(page,pending).abort()
                expect(state).to_contain_text(again)
                expect(state.get_by_role('link')).to_have_attribute('href','#DG-52')
                expect(page.locator('#DG-52 [data-site-primary]')).to_be_visible()
                page.locator('#DG-52 [data-site-primary]').click()
                expect(page.locator('#site-title')).to_have_attribute('data-site-id','DG-52')

    def test_archive_waits_for_optional_host_without_losing_observation(self):
        shell = self.gate_shell()
        for lang in ['en','zh']:
            page = self.browser.new_page()
            self.addCleanup(page.close)
            held = []
            page.route('**/preview/globe?*',lambda route:held.append(route))
            page.goto(self.origin + '/monastery/earth/sites/DG-01?lang=' + lang + '&point=huazang&area=summit&stop=1')
            status=page.locator('[data-resource=map]')
            expect(status).to_contain_text('Checking' if lang=='en' else '正在查找')
            self.next_request(page,held).abort()
            status.get_by_role('button').click()
            self.next_request(page,held).abort()
            expect(status).to_contain_text('still unavailable' if lang=='en' else '仍不可用')
            status.get_by_role('link').click()
            expect(page.locator('#observation-title')).to_be_visible()
            self.assertTrue(page.url.endswith('stop=1#observation-title'))
            status.get_by_role('button').click()
            self.next_request(page,held).fulfill(content_type='text/html',body=shell)
            link=page.get_by_role('link',name='Show this site on the map' if lang=='en' else '在地图上定位此道场')
            expect(link).to_be_visible()
            self.assertIn('point=huazang',link.get_attribute('href'))

    def test_optional_map_tools_failure_keeps_the_original_site(self):
        page=self.browser.new_page()
        self.addCleanup(page.close)
        shell=self.gate_shell()
        page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=shell))
        held=[]
        page.route('**/directory-interaction.js*',lambda route:held.append(route))
        page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&lang=en')
        panel=page.locator('[data-resource=map-tools]')
        expect(panel).to_contain_text('Loading')
        self.next_request(page,held).abort()
        panel.get_by_role('button').click()
        self.next_request(page,held).abort()
        expect(panel).to_contain_text('still unavailable')
        self.assertIn('point=huazang',panel.get_by_role('link').get_attribute('href'))
        expect(page.locator('#sites [data-site=DG-01]')).to_be_visible()
        panel.get_by_role('button').click()
        self.next_request(page,held).continue_()
        expect(page.locator('.earth-map-filters')).to_be_visible()
        expect(page.locator('[data-show-sources]')).to_be_visible()
        expect(panel).to_have_count(0)

    def test_weak_map_sources_and_engine_from_selected_site(self):
        # The local preview supplies real archive pages; this shell represents the optional globe host.
        sites = [{'id':id_, 'name':id_, 'position':{'longitude':i*90,'latitude':0}}
                 for i,id_ in enumerate(['DG-52','DG-61'])]
        fixture = self.map_shell({'sites':sites,'samples':[],'cesiumBase':'/engine/',
                                  'cesiumScript':'/engine/test.js'})
        engine = """window.Cesium={EllipsoidTerrainProvider:class{},ScreenSpaceEventType:{LEFT_CLICK:1},
          Cartesian3:{fromDegrees(){}},Color:{GOLD:1},Viewer:class{constructor(id,options){
          window.testOptions=options;this.entities={values:[],add(){},getById(){}};this.camera={flyTo(){}};
          this.screenSpaceEventHandler={setInputAction(){}};this.scene={requestRender(){}};this.destroy=()=>{};}}}"""
        for lang in ['en','zh']:
            with self.subTest(lang=lang):
                en = lang == 'en'
                page = self.browser.new_page()
                self.addCleanup(page.close)
                page.route('**/preview/globe?*', lambda route: route.fulfill(content_type='text/html',body=fixture))
                held = []
                page.route('**/monastery/earth?lang=*', lambda route:held.append(route))
                page.goto(self.origin + '/preview/globe?lang='+lang+'&site=DG-52&view=text')
                filters = page.locator('[data-resource=map-directory]')
                expect(filters).to_contain_text('Loading' if en else '正在加载')
                self.next_request(page,held).abort()
                expect(filters.get_by_role('button')).to_be_visible()
                filters.get_by_role('button').click()
                self.next_request(page,held).abort()
                expect(filters).to_contain_text('still unavailable' if en else '仍不可用')
                self.assertIn('/sites/DG-52?',filters.get_by_role('link').get_attribute('href'))
                filters.get_by_role('button').click()
                self.next_request(page,held).continue_()
                expect(page.locator('.earth-map-filters')).to_be_visible()

                page.route('**/monastery/earth/sites/DG-*',lambda route:
                           held.append(route) if route.request.resource_type=='fetch' else route.continue_())
                page.locator('[data-show-sources]').click()
                state=page.locator('[data-resource=sources]')
                expect(state).to_contain_text('Loading' if en else '正在加载')
                first=self.next_request(page,held)
                page.locator('#sites [data-site=DG-61]').click()
                page.locator('[data-show-sources]').click()
                expect(state).to_contain_text('Loading' if en else '正在加载')
                self.next_request(page,held).abort()
                first.continue_()
                expect(state).to_contain_text('could not' if en else '失败')
                state.get_by_role('button').click()
                self.next_request(page,held).continue_()
                expect(page.locator('#selection')).to_contain_text('Our Hamlets')
                self.assertNotIn('Kongobu-ji', page.locator('#selection').inner_text())
                page.locator('[data-show-sources]').click()
                self.next_request(page,held).abort()
                state.get_by_role('button').click()
                self.next_request(page,held).abort()
                expect(state).to_contain_text('still unavailable' if en else '仍无法')
                self.assertIn('/sites/DG-61?',state.get_by_role('link').get_attribute('href'))
                # Script failure/success is host simulation. No independent measured-terrain endpoint exists.
                page.route('**/engine/test.js',lambda route:held.append(route))
                enable=page.locator('#enable')
                status=page.locator('#status')
                enable.evaluate('node=>node.click()')
                expect(status).to_contain_text('Loading' if en else '正在加载')
                self.next_request(page,held).abort()
                expect(status).to_contain_text('Retry' if en else '可重试')
                enable.evaluate('node=>node.click()')
                self.next_request(page,held).abort()
                expect(status).to_contain_text('still unavailable' if en else '仍不可用')
                expect(page.locator('#flat-map-svg')).to_be_visible()
                expect(page.locator('#selection [data-site-archive]')).to_have_attribute('data-site-archive','DG-61')
                enable.evaluate('node=>node.click()')
                self.next_request(page,held).fulfill(content_type='text/javascript',body=engine)
                expect(status).to_contain_text('measured terrain' if en else '实测地形')
                self.assertTrue(page.evaluate('testOptions.terrainProvider instanceof Cesium.EllipsoidTerrainProvider'))
                state.get_by_role('link').click()
                expect(page.locator('#site-title')).to_have_attribute('data-site-id','DG-61')
                self.assertTrue(page.url.endswith('#evidence'))
                expect(page.locator('#source-plum-village-hamlets')).to_be_visible()

    def test_cesium_scheduler_visibility_and_pending_load_exit(self):
        page=self.browser.new_page()
        self.addCleanup(page.close)
        data={'sites':[],'samples':[],'cesiumScript':'/held-cesium.js','cesiumBase':'/cesium/'}
        page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=self.map_shell(data)))
        page.add_init_script(path=ROOT/'tools/cloud-practice/scene_lifecycle.js')
        page.goto(self.origin+'/preview/globe?lang=en')
        page.evaluate("""window.Cesium={EllipsoidTerrainProvider:class{},ScreenSpaceEventType:{LEFT_CLICK:1},
          Viewer:class{constructor(id,options){window.testViewer=this;this.options=options;
            this.screenSpaceEventHandler={setInputAction(){}};this.scene={requestRender(){}};this.destroy=()=>{};}}}""")
        page.locator('#enable').evaluate('b=>b.click()')
        self.assertTrue(page.evaluate('testViewer.options.requestRenderMode && testViewer.options.maximumRenderTimeChange===Infinity'))
        page.evaluate('sceneProbe.visibility(true)')
        self.assertFalse(page.evaluate('testViewer.useDefaultRenderLoop'))
        page.evaluate('sceneProbe.visibility(false)')
        self.assertTrue(page.evaluate('testViewer.useDefaultRenderLoop'))
        page.locator('#flat').evaluate('b=>b.click()')
        page.evaluate('delete window.Cesium')
        pending=[]
        page.route('**/held-cesium.js',lambda route:pending.append(route))
        page.locator('#enable').evaluate('b=>b.click()')
        self.assertIn(15000,page.evaluate('[...sceneProbe.timeouts.values()]'))
        page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
        self.assertNotIn(15000,page.evaluate('[...sceneProbe.timeouts.values()]'))
        expect(page.locator('script[src="/held-cesium.js"]')).to_have_count(0)
        page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
        expect(page.locator('#enable')).to_be_enabled()
        for route in pending:route.abort()

    def test_gate_remote_position_blends_stops_and_corrects(self):
        page=self.browser.new_page(reduced_motion='no-preference')
        self.addCleanup(page.close)
        shell=self.gate_shell()
        page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
        sockets=[]
        page.route_web_socket('**/preview/globe/room',lambda r:sockets.append(r))
        page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=huazang-preview')
        page.locator('#room-join').click()
        for _ in range(50):
            if sockets:break
            page.wait_for_timeout(20)
        room='huazang-preview'
        sockets[0].send(json.dumps({'type':'welcome','room':room,'id':'me'}))
        def position(x):
            sockets[0].send(json.dumps({'type':'state','room':room,'peers':[{'id':'me','name':'我'},
                {'id':'friend','name':'同伴','position':{'x':x,'z':3}}]}))
        position(0)
        marker=page.locator('#room-space [data-member=friend]')
        expect(marker).to_have_attribute('x','120')
        page.evaluate("""() => {window.drawnPositions=[];new MutationObserver(()=>{
          const el=document.querySelector('#room-space [data-member=friend]');
          if(el)drawnPositions.push(Number(el.getAttribute('x')));
        }).observe(document.querySelector('#room-space'),{attributes:true,subtree:true,attributeFilter:['x']});}""")
        position(.8)
        expect(marker).to_have_attribute('x','121.6')
        read=lambda:page.evaluate('drawnPositions')
        self.assertTrue(any(120<x<121.6 for x in read()),read())
        count=len(read())
        page.wait_for_timeout(300)
        self.assertEqual(len(read()),count)
        page.evaluate('drawnPositions.length=0')
        position(10)
        expect(marker).to_have_attribute('x','140')
        self.assertTrue(all(x==140 for x in read()),read())
        page.locator('#room-leave').click()
        expect(marker).to_have_count(0)

    def test_mobile_invited_room_states_and_timeout_retry(self):
        context=self.browser.new_context(locale='zh-CN',is_mobile=True,has_touch=True,
                                         viewport={'width':390,'height':844})
        self.addCleanup(context.close)
        shell=self.gate_shell()
        context.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=shell))
        page=context.new_page()
        messages=[]
        rooms=[]
        def room(route):
            rooms.append(route)
            route.on_message(lambda message:messages.append(json.loads(message)))
        page.route_web_socket('**/preview/globe/room',room)
        page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=huazang-preview&lang=en')
        context_label=page.locator('#room-location')
        expect(context_label).to_contain_text('Mount Emei · Golden Summit · Huazang gate interior')
        expect(context_label).to_contain_text('huazang-preview')
        join=page.locator('#room-join')
        leave=page.locator('#room-leave')
        expect(join).to_be_enabled()
        expect(leave).to_be_disabled()
        self.assertFalse(rooms)
        page.locator('#room-name').fill('Guest')
        page.clock.install()
        page.evaluate((ROOT/'tools/cloud-practice/scene_lifecycle.js').read_text())
        join.evaluate('(button)=>{button.click();button.click()}')
        expect(leave).to_have_text('Cancel connection')
        expect(join).to_be_disabled()
        page.wait_for_function("document.querySelector('#room-status').textContent.startsWith('Connecting')")
        page.clock.fast_forward(15001)
        expect(join).to_have_text('Retry joining')
        expect(join).to_be_enabled()
        expect(leave).to_be_disabled()
        self.assertEqual([m['type'] for m in messages].count('join'),1)
        join.tap()
        page.wait_for_function("document.querySelector('#room-status').textContent.startsWith('Connecting')")
        # Wait for the second client Join message before sending a server response.
        for _ in range(50):
            if len(rooms)==2 and [m['type'] for m in messages].count('join')==2:break
            page.wait_for_timeout(20)
        self.assertEqual([m['name'] for m in messages if m['type']=='join'],['Guest','Guest'])
        rooms[-1].send(json.dumps({'type':'welcome','room':'huazang-preview','id':'visitor'}))
        expect(page.locator('#room-status')).to_contain_text('Joined the Golden Summit')
        expect(join).to_be_disabled()
        expect(leave).to_have_text('Leave room')
        peers=[{'id':'visitor','name':'Guest'},{'id':'friend','name':'Guest'}]
        rooms[-1].send(json.dumps({'type':'state','room':'huazang-preview','peers':peers}))
        expect(page.locator('#room-space [data-member=friend]')).to_have_text('Guest #1')
        expect(page.locator('#room-peers [data-member=friend]')).to_have_text('Guest #1')
        rooms[-1].send(json.dumps({'type':'wave','id':'friend'}))
        expect(page.locator('#room-space [data-member=friend]')).to_have_text('Guest #1 waving')
        expect(page.locator('#room-peers [data-member=friend]')).to_have_text('Guest #1 · waving')
        self.assertIn(1800,page.evaluate('[...sceneProbe.timeouts.values()]'))
        page.evaluate('sceneProbe.visibility(true)')
        self.assertNotIn(1800,page.evaluate('[...sceneProbe.timeouts.values()]'))
        page.evaluate('sceneProbe.visibility(false)')
        expect(page.locator('#room-space [data-member=friend]')).to_have_text('Guest #1')
        rooms[-1].send(json.dumps({'type':'wave','id':'friend'}))
        expect(page.locator('#room-space [data-member=friend]')).to_have_text('Guest #1 waving')
        leave.tap()
        self.assertNotIn(1800,page.evaluate('[...sceneProbe.timeouts.values()]'))
        expect(page.locator('#room-space [data-member=friend]')).to_have_count(0)
        expect(leave).to_be_disabled()
        expect(join).to_be_enabled()
        expect(context_label).to_contain_text('huazang-preview')
        self.assertEqual(len(rooms),2)

    def test_text_guide_lobby_survives_failed_3d_without_auto_join(self):
        shell=self.gate_shell()
        page=self.browser.new_page()
        self.addCleanup(page.close)
        page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=shell))
        page.add_init_script("Object.defineProperty(window,'WebGLRenderingContext',{value:undefined})")
        sockets=[]
        page.on('websocket',lambda ws:sockets.append(ws.url))
        page.goto(self.origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
        page.locator('[data-gate-guide]').click()
        page.get_by_role('link',name='Open the Huazang room lobby (2D)').click()
        expect(page.locator('#room-status')).to_contain_text('huazang-preview')
        page.locator('#enable').evaluate('button=>button.click()')
        expect(page.locator('#status')).to_contain_text('WebGL is unavailable')
        self.assertFalse(page.locator('#flat-map').evaluate('map=>map.hidden'))
        expect(page.locator('#room-join')).to_be_enabled()
        self.assertEqual(sockets,[])


if __name__ == '__main__':
    unittest.main()
