"""Exercise opt-in and recovery with the recovered globe client, directory and a local Cesium build."""
import argparse
import hashlib
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.sync_api import expect, sync_playwright
from test_directory_history import DirectoryHistoryTest, ROOT


def run(browser, origin, build, output):
    sites = json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {sites} from './apps/web/src/earth/site-directory-data.mjs'; console.log(JSON.stringify(sites))",
    ], cwd=ROOT))
    results = {}
    for mode in ['render', 'cancel', 'timeout', 'no-webgl', 'no-config']:
        page = browser.new_page(viewport={'width': 900, 'height': 650})
        try:
            sdk_requests, held = [], []
            data = {'sites': sites, 'samples': []}
            if mode != 'no-config':
                data.update(cesiumBase='/engine', cesiumScript='/engine/Cesium.js')
            shell = DirectoryHistoryTest.map_shell(data).replace('<input id="search">',
                '<style>#globe{height:350px;width:100%}</style><input id="search">')
            for id_, label in [('enable', 'Enable 3D'), ('flat', 'Use 2D')]:
                shell = shell.replace(f'<div id="{id_}"></div>', f'<button id="{id_}">{label}</button>')
            page.route('**/preview/globe?*', lambda r: r.fulfill(content_type='text/html', body=shell))

            def asset(route):
                name = unquote(urlsplit(route.request.url).path).removeprefix('/engine/')
                sdk_requests.append(name)
                file = (build / name).resolve()
                if mode in ('timeout', 'cancel') and name == 'Cesium.js':
                    held.append(route)
                elif file.is_relative_to(build) and file.is_file():
                    route.fulfill(path=file, content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
                else:
                    route.fulfill(status=404)
            page.route('**/engine/**', asset)
            invalid_requests = []
            page.on('request', lambda request: invalid_requests.append(request.url) if 'undefined' in request.url else None)
            if mode == 'timeout':
                page.clock.install()
            if mode == 'no-webgl':
                page.add_init_script("Object.defineProperty(window,'WebGLRenderingContext',{value:undefined})")
            page.goto(origin + '/preview/globe?lang=en&site=DG-59&view=text')
            expect(page.locator('.earth-map-filters')).to_be_visible()
            rows = page.locator('#sites [data-site]')
            expect(rows).to_have_count(81)
            assert not sdk_requests
            status = page.locator('#status')
            page.locator('#enable').click()
            renderer = None
            if mode == 'render':
                expect(status).to_contain_text('measured terrain', timeout=30000)
                canvas = page.locator('#globe canvas').first
                expect(canvas).to_be_visible()
                renderer = canvas.evaluate("""canvas=>{
                  const gl=canvas.getContext('webgl2');
                  return {version:Cesium.VERSION,width:canvas.width,height:canvas.height,
                    device:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
                }""")
                assert renderer['width'] and renderer['height']
                assert sdk_requests.count('Cesium.js') == 1 and 'Widgets/widgets.css' in sdk_requests
                canvas.screenshot(path=output/'globe.png')
                page.locator('#flat').click()
            elif mode in ('cancel', 'timeout'):
                with_timeout = page.locator('#flat')
                expect(status).to_contain_text('Loading')
                while not held:
                    page.wait_for_event('request', predicate=lambda request: request.url.endswith('Cesium.js'), timeout=5000)
                    page.wait_for_timeout(10)
                if mode == 'cancel':
                    with_timeout.click()
                    expect(status).to_contain_text('2D map is ready')
                else:
                    page.clock.fast_forward(16000)
                    expect(status).to_contain_text('timed out')
                held[0].abort()
            else:
                expect(status).to_contain_text('WebGL is unavailable' if mode == 'no-webgl' else 'not configured')
                assert not sdk_requests
            expect(page.locator('#globe canvas')).to_have_count(0)
            expect(page.locator('#enable')).to_be_enabled()
            query = parse_qs(urlsplit(page.url).query)
            assert query['site'] == ['DG-59'] and query['view'] == ['text']
            notice = status.inner_text()
            page.locator('#search').fill('DG-81')
            expect(rows).to_have_count(1)
            expect(rows.first).to_have_attribute('data-site','DG-81')
            page.locator('#search').fill('')
            expect(rows).to_have_count(81)
            assert not invalid_requests
            results[mode] = {'renderer':renderer,'status':notice,'resourceCount':len(sdk_requests),
                             'selectedSite':query['site'][0],'searchMatch':'DG-81','clearedCount':rows.count()}
        finally:
            page.close()
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    build = args.build.resolve()
    digest = hashlib.sha256((build/'Cesium.js').read_bytes()).hexdigest()
    args.output.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'PORT':'0','HOST':'127.0.0.1'}) as server:
        try:
            address = urlsplit(json.loads(server.stdout.readline())['preview'])
            with sync_playwright() as driver:
                browser = driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    results = run(browser,'http://'+address.netloc,build,args.output)
                finally:
                    browser.close()
        finally:
            server.terminate()
    print(json.dumps({'client':'recovered map client in local host shell','sdkSHA256':digest,'cases':results},indent=2))


if __name__ == '__main__':
    main()
