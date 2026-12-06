"""Replay the real M5 register and recover the selected room after a terrain 503."""
import argparse
import json
import shutil
from urllib.parse import urljoin
from playwright.sync_api import expect, sync_playwright


def run(browser, origin, width, lang, number):
    context = browser.new_context(viewport={'width': width, 'height': 844}, has_touch=width == 390)
    page = context.new_page()
    def activate(locator):
        if width == 390:
            locator.tap()
        else:
            locator.click()
    page.goto(origin + '/monastery/earth?lang=' + lang + '&q=DG-28')
    for selector in ['#DG-28 [data-site-primary]', 'a[href="#campus-buildings"]',
                     '#bird-point-M5', '[data-m5-cells]']:
        activate(page.locator(selector).first)
    cell = 'm5-front-' + str(number)
    statuses = []
    def terrain(route):
        if not statuses:
            route.fulfill(status=503, body='injected local failure')
        else:
            route.continue_()
    page.route('**/m5-cells/terrain.json', terrain)
    page.on('response', lambda response: statuses.append(response.status)
            if response.url.endswith('/m5-cells/terrain.json') else None)
    activate(page.locator('[data-cell-link="' + cell + '"]'))
    retry = page.locator('[data-terrain] button')
    expect(retry).to_be_visible()
    expect(page.locator('[data-current-cell]')).to_have_attribute('data-current-cell', cell)
    expect(page.locator('svg')).to_be_hidden()
    text_url = urljoin(page.url, page.locator('[data-view-toggle]').get_attribute('href'))
    text = context.new_page()
    text.goto(text_url)
    expect(text.locator('[data-current-cell]')).to_have_attribute('data-current-cell', cell)
    assert text.locator('svg, [data-terrain], script').count() == 0
    assert urljoin(text.url, text.locator('[data-view-toggle]').get_attribute('href')) == page.url
    text.close()
    activate(retry)
    expect(page.locator('svg [aria-current=page]')).to_have_attribute('data-cell', cell)
    expect(page.locator('svg polygon')).to_have_count(7)
    assert statuses == [503, 200], statuses
    selected_url = page.url
    activate(page.locator('a[href$="#nalanda-building-M5"]'))
    expect(page.locator('#nalanda-building-M5')).to_be_in_viewport()
    context.close()
    return dict(width=width, lang=lang, selected=cell, terrainResponses=statuses,
                selectedUrl=selected_url.removeprefix(origin), recoveredText=text_url.removeprefix(origin))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('origin', help='Local development preview origin')
    origin = parser.parse_args().origin.rstrip('/')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        print(json.dumps([run(browser, origin, 1100, 'en', 2), run(browser, origin, 390, 'zh', 6)], indent=2))
        browser.close()
