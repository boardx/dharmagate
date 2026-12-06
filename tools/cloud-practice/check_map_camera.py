"""Round-trip an actual Cesium camera through the recovered map client and local archive.

Pass a local unpacked Cesium Build/Cesium directory. The host shell and coordinates
are test fixtures. The Viewer, camera and software WebGL canvas use that SDK.
"""
import argparse
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright
from test_directory_history import DirectoryHistoryTest


def check(browser, origin, build):
    data={'sites':[{'id':'DG-28','name':'Nalanda fixture','position':{'longitude':85,'latitude':25}}],
          'samples':[],'cesiumBase':'/test-sdk/','cesiumScript':'/test-sdk/Cesium.js'}
    shell=DirectoryHistoryTest.map_shell(data).replace('<p id="count">',
        '<style>#globe{width:100%;height:350px}</style><p id="count">')
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    try:
        page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=shell))
        def sdk(route):
            relative=unquote(urlsplit(route.request.url).path).removeprefix('/test-sdk/')
            file=(build/relative).resolve()
            if not file.is_relative_to(build) or not file.is_file():
                route.fulfill(status=404)
            elif relative=='Cesium.js':
                # Observe the actual SDK's Viewer instance using a forwarding constructor.
                script=file.read_text()+''';window.Cesium={...Cesium,Viewer:class extends Cesium.Viewer{
                  constructor(...args){super(...args);window.testViewer=this;}}};'''
                route.fulfill(content_type='text/javascript',body=script)
            else:
                route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
        page.route('**/test-sdk/**',sdk)
        page.goto(origin+'/preview/globe?lang=en')
        page.locator('.earth-map-filters [name=region]').select_option('asia')
        page.locator('#sites [data-site=DG-28]').click()
        page.locator('#enable').evaluate('el=>el.click()')
        expect(page.locator('#status')).to_contain_text('Imagery and measured terrain',timeout=20000)
        result=page.evaluate('''() => {
          const camera=testViewer.camera;
          camera.cancelFlight();
          camera.setView({destination:Cesium.Cartesian3.fromDegrees(84.75,25.12,45678),
            orientation:{heading:1.13,pitch:-.82,roll:.04}});
          const gl=testViewer.scene.canvas.getContext('webgl2');
          return {version:Cesium.VERSION,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)};
        }''')
        read_pose='''() => {const c=testViewer.camera,p=c.positionCartographic;
          return [p.longitude,p.latitude,p.height,c.heading,c.pitch,c.roll];}'''
        before=page.evaluate(read_pose)
        page.locator('#selection [data-site-primary]').click()
        expect(page.locator('h1')).to_have_text('Ancient Nalanda campus')
        page.locator('[data-map-return]').click()
        expect(page.locator('#status')).to_contain_text('Imagery and measured terrain',timeout=20000)
        after=page.evaluate(read_pose)
        for i,(left,right) in enumerate(zip(before,after)):
            assert abs(left-right)<(1e-3 if i==2 else 1e-8),(i,left,right)
        expect(page.locator('.earth-map-filters [name=region]')).to_have_value('asia')
        expect(page.locator('#sites [data-site=DG-28]')).to_be_focused()
        return {**result,'before':before,'after':after,'filter':'asia','focusedSite':'DG-28'}
    finally:page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build',type=Path)
    args=parser.parse_args()
    build=args.build.resolve()
    if not (build/'Cesium.js').is_file():parser.error('Cesium.js is missing from the build directory')
    root=Path(__file__).resolve().parents[2]
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,
        text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
    try:
        address=urlsplit(json.loads(server.stdout.readline())['preview'])
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:print(json.dumps(check(browser,'http://'+address.netloc,build),indent=2))
            finally:browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':main()
