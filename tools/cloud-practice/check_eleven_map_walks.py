"""Replay all eleven local map journeys, beginning with Nalanda's complete campus walk."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from check_ten_walk_journeys import DATA, ROOT, run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sdk', type=Path, help='Installed Cesium Build/Cesium directory')
    parser.add_argument('output', type=Path)
    parser.add_argument('--sites', nargs='+', help='Replay selected sites only')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    data = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DATA], cwd=ROOT))
    assert len(data['sites']) == 81 and len(data['routes']) == 10
    # Follow the courtyard lanes, gallery and cell before returning to the temple axis.
    data['routes']['DG-28'] = [(0, 7), (0, 2), (4.1, 2), (4.1, -.9), (11.25, -.9),
                               (4.1, -.9), (4.1, 1.8), (.2, 1.8), (.2, -7.2)]
    ordered = ['DG-28', *(site for site in data['routes'] if site != 'DG-28')]
    if args.sites:
        if not set(args.sites) <= set(ordered):
            parser.error('Unknown site')
        ordered = [site for site in ordered if site in args.sites]
    host = subprocess.Popen(['node', 'tools/cloud-practice/globe-preview.mjs', str(args.sdk.resolve()), '0'],
                            cwd=ROOT, stdout=subprocess.PIPE, text=True)
    results = {}
    try:
        base = 'http://' + urlsplit(host.stdout.readline().strip()).netloc
        with sync_playwright() as driver:
            browser = driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            try:
                for index, site in enumerate(ordered):
                    run(browser, base, site, 'zh' if index % 2 else 'en', data, args.output, live_map=True)
                    results[site] = json.loads((args.output / (site + '.json')).read_text())
            finally:
                browser.close()
    finally:
        host.terminate()
        host.wait()
        (args.output / 'eleven.json').write_text(json.dumps(results, ensure_ascii=False, indent=2)+'\n')
    if len(results) != len(ordered) or any('blocker' in value for value in results.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
