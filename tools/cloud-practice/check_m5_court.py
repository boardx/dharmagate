"""Replay the documented M5 approach and its northern evidence boundary."""
import json
import shutil
import sys
from playwright.sync_api import expect, sync_playwright


def replay(browser, origin, width, lang):
    page = browser.new_page(viewport={'width': width, 'height': 844}, has_touch=width == 390)
    def activate(locator):
        if width == 390:
            locator.tap()
        else:
            locator.click()
    page.goto(origin + '/monastery/earth?lang=' + lang + '&q=DG-28')
    for selector in ['#DG-28 [data-site-primary]', 'a[href="#campus-buildings"]', '#bird-point-M5',
                     '[data-m5-cells]', '[data-m5-court]']:
        activate(page.locator(selector).first)
    stops = ['m4-door', 'south-verandah', 'court', 'north-verandah']
    cover = ['门槛', '有廊覆盖', '露天天井', '有廊覆盖'] if lang == 'zh' else [
        'Threshold', 'Covered verandah', 'Open court', 'Covered verandah']
    record = []
    for step, index in enumerate([0, 1, 2, 3, 2, 1, 0]):
        if step:
            direction = 'next' if step < 4 else 'back'
            activate(page.locator('[data-direction=' + direction + ']'))
        expect(page.locator('article')).to_have_attribute('data-stop', stops[index])
        expect(page.locator('.area[aria-current=step]')).to_have_class('area ' + stops[index])
        expect(page.locator('[data-cover]')).to_have_text(cover[index])
        if index == 3:
            assert page.locator('[data-direction=next]').count() == 0
            page.reload()
            expect(page.locator('article')).to_have_attribute('data-stop', 'north-verandah')
        record.append([stops[index], cover[index]])
    page.close()
    return {'width': width, 'lang': lang, 'journey': record}


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        print(json.dumps([replay(browser, sys.argv[1], w, lang) for w, lang in [(1100,'en'),(390,'zh')]], ensure_ascii=False, indent=2))
        browser.close()
