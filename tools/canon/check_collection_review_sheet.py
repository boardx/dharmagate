"""Development replay with clearly marked generated observations and real registered catalogue records."""
import argparse
import json
import shutil
import subprocess
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument('output', type=Path)
cli.add_argument('--cbeta-originals', type=Path)
args = cli.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
command = [sys.executable, str(Path(__file__).with_name('review_collection_pairs.py'))]
if args.cbeta_originals:
    command += ['--cbeta-originals', str(args.cbeta_originals)]


def generate(name, reviews=None):
    target = out / (name + '.html')
    options = ['--reviews', str(reviews)] if reviews else []
    report = json.loads(subprocess.check_output(command + options + ['--review-sheet', str(target)]))
    return f'http://127.0.0.1:{server.server_port}/'+target.name, report


with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=out)) as server, sync_playwright() as driver:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = driver.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page()
    first, inventory = generate('sample')
    page.goto(first)
    read = lambda: page.locator('#data').evaluate('node => JSON.parse(node.textContent)')
    sample = read()
    assert not sample['history'] and page.locator('#export').is_disabled()
    assert len(sample['pairs']) == sum(min(3, n) for n in sample['population'].values())
    for i,pair in enumerate(sample['pairs']):
        page.locator('#pair').select_option(str(i))
        for key in pair['records']:
            note=sample['records'][key].get('versionNote')
            if note:
                assert page.locator('#sources').get_by_text('版本说明：'+note,exact=True).is_visible()
    select = next(i for i, p in enumerate(sample['pairs']) if p['workHint'] == 'shared_work_reference')
    item = sample['pairs'][select]
    page.locator('#pair').select_option(str(select))
    assert page.locator('#sources a').evaluate_all('rows=>rows.map(a=>a.href)') == item['sourceUrls']

    def judge(level, proposed, observed, reason):
        page.locator('#level').select_option(level)
        for key, value in [('proposed', proposed), ('observed', observed)]:
            page.locator('#' + key).select_option(value)
        page.locator('#reviewer').fill('synthetic-development-replay')
        page.locator('#reason').fill(reason)
        page.get_by_role('button', name='暂存此项').click()

    def export(name):
        with page.expect_download() as downloaded:
            page.locator('#export').click()
        target = out / name
        downloaded.value.save_as(target)
        return target

    judge('work', 'different', 'same', '合成漏配判断，仅检查流程。')
    judge('edition', 'same', 'different', '合成误并判断，仅检查流程。')
    original = export('synthetic-first.json')
    second, report = generate('continue', original)
    assert report['auditCounts']['work'] == {'missed_match': 1}
    assert report['auditCounts']['edition'] == {'false_merge': 1}
    page.goto(second)
    assert [x['records'] for x in read()['pairs']] == [x['records'] for x in sample['pairs']]
    page.locator('#pair').select_option(str(select))
    judge('edition', 'same', 'unknown', '合成修订，仅检查证据不足时的回读与历史。')
    revised = export('synthetic-revised.json')
    final_url, final = generate('revised', revised)
    page.goto(final_url)
    page.locator('#pair').select_option(str(select))
    page.locator('#level').select_option('edition')
    assert page.locator('#history li').count() == 2
    rows = json.loads(revised.read_text())
    assert rows[:2] == json.loads(original.read_text())
    audited = next(p for p in final['pairs'] if p['records'] == item['records'])
    assert rows[-1]['supersedes'] == audited['audits'][1]['reviewSha256']
    assert final['auditCounts'] == {'work': {'missed_match': 1}, 'edition': {'unresolved': 1}}
    assert inventory['coverage'] == final['coverage'] and audited['editionRelation'] == 'unresolved'
    page.close()
    browser.close()
    server.shutdown()
print(json.dumps({'mode':'synthetic development observations; no human judgments', 'seed':sample['seed'],
    'eligiblePairs':sum(sample['population'].values()), 'strata':sample['population'], 'selected':len(sample['pairs']),
    'records':item['records'], 'urls':item['sourceUrls'], 'coverage':final['coverage'],
    'initialSampleOutcomes':report['auditCounts'], 'correctedSampleOutcomes':final['auditCounts'],
    'priorEditionReviewRetained':True, 'pairEvidence':item['evidenceSha256']}, ensure_ascii=False, indent=2))
