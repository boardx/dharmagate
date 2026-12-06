"""Time and film the four public Earth-to-notes steps against a loopback development build."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def served_files(har, base):
    """Fingerprint delivered response bodies without retaining headers, cookies or raw traffic."""
    result = []
    for entry in json.loads(har.read_text())['log']['entries']:
        request, response = entry['request'], entry['response']
        url = urlsplit(request['url'])
        if url.netloc != urlsplit(base).netloc or request['method'] != 'GET' or response['status'] != 200:
            continue
        content = response['content']
        text = content.get('text')
        data = (base64.b64decode(text) if content.get('encoding') == 'base64' else text.encode()) if text is not None else None
        result.append({'route': url.path + ('?' + url.query if url.query else ''), 'type': content['mimeType'],
                       'bytes': len(data) if data is not None else None,
                       'sha256': hashlib.sha256(data).hexdigest() if data is not None else None})
    return result


def capture(browser, base, folder, width, interrupt=False, globe=False):
    touch = width < 500
    name = 'controlled-failure' if interrupt else 'touch' if touch else 'desktop'
    with tempfile.TemporaryDirectory() as scratch:
        record_capture(browser, base, folder, width, interrupt, touch, name, Path(scratch) / 'session.har', globe)


def record_capture(browser, base, folder, width, interrupt, touch, name, har, globe):
    context = browser.new_context(record_har_path=har,record_har_content='embed',viewport={'width':width,'height':740},
        has_touch=touch,is_mobile=touch,record_video_dir=folder,record_video_size={'width':width,'height':740})
    context.route(lambda url: urlsplit(url).netloc != urlsplit(base).netloc, lambda route: route.abort())
    page = context.new_page()
    page.set_default_timeout(20000)
    video = page.video
    entries, failures, http_errors = [], [], []
    page.on('response', lambda response: http_errors.append({'path':urlsplit(response.url).path,'status':response.status})
            if response.status >= 400 else None)
    page.on('requestfailed',lambda req: failures.append({'path':urlsplit(req.url).path,'reason':req.failure}))
    if interrupt:
        page.route('**/first-walk.js?*',lambda route:route.abort('failed'))
    activate = lambda el: el.tap() if touch else el.click()
    origin = time.monotonic()
    def step(label, action):
        entry={'step':label,'startSeconds':round(time.monotonic()-origin,3)}
        entries.append(entry)
        started=time.monotonic()
        try:
            action()
            entry['result']='ok'
        except Exception as exc:
            entry.update(result='failed',error=str(exc)[:1200])
            raise
        finally:
            url=urlsplit(page.url)
            entry['route']=url.path+('?'+url.query if url.query else '')+('#'+url.fragment if url.fragment else '')
            entry['durationSeconds']=round(time.monotonic()-started,3)
    def earth():
        if globe:
            page.goto(base+'/preview/globe?lang=zh&view=text')
            activate(page.locator('#enable'))
            canvas = page.locator('#globe canvas').first
            expect(canvas).to_be_visible(timeout=60000)
            page.wait_for_function("document.querySelector('#globe canvas')?.width > 0")
            return
        page.goto(base+'/monastery/earth?lang=zh')
        expect(page.locator('[data-site-primary]')).to_have_count(81)
    def region():
        if globe:
            activate(page.locator('#sites button[data-site=DG-01]'))
            activate(page.locator('#selection [data-site-archive=DG-01]'))
        else:
            activate(page.locator('#DG-01 [data-site-primary]'))
        region=page.locator('[data-region-target=foothill]')
        activate(region)
        expect(page.locator('[data-emei-area=foothill]')).to_be_visible()
    def first_step():
        if interrupt:
            failure=page.locator('[data-resource=walk-geometry]')
            expect(failure.get_by_role('button')).to_be_visible()
            expect(failure.get_by_role('link')).to_be_visible()
            raise RuntimeError('Controlled failure: geometry request aborted; retry and text controls visible')
        activate(page.locator('#campus-start'))
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        # Keep the first marker on camera with ordinary movement controls.
        activate(page.locator('#walk-skip'))
        page.locator('#campus-quality').select_option('low')
        canvas.focus()
        starting_z=float(canvas.get_attribute('data-z'))
        if touch:
            forward=page.locator('[data-action=forward]')
            forward.scroll_into_view_if_needed()
            box=forward.bounding_box()
            session=context.new_cdp_session(page)
            session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[
                {'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
        else:
            page.keyboard.down('w')
        try:
            expect(canvas).to_have_attribute('data-stop','visit-0',timeout=30000)
            assert float(canvas.get_attribute('data-z')) < starting_z
        finally:
            if touch:session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            else:page.keyboard.up('w')
    def notes():
        activate(page.locator('#visit-note'))
        expect(page.locator('#observation-title')).to_be_visible()
        assert page.locator('#observation-title').inner_text().strip()
    passed=False
    try:
        for label, action in [('earth-globe' if globe else 'earth-directory',earth),('foothill-region',region),('first-steps-to-marker',first_step),
                              ('open-first-observation',notes)]:
            step(label,action)
        passed=not interrupt
    except RuntimeError as exc:
        if not interrupt or not str(exc).startswith('Controlled failure:'):raise
        passed=any(row['path'].endswith('first-walk.js') for row in failures)
    finally:
        context.close()
        path=Path(video.path())
        path.rename(folder/(name+'.webm'))
        served=served_files(har,base)
        artifact={'servedFiles':served,'browser':browser.version,'viewport':width,'touchEmulated':touch,'controlledFailure':interrupt,
                  'steps':entries,'requestsFailed':failures,'httpErrors':http_errors,'video':name+'.webm','observedExpectedOutcome':passed}
        (folder/(name+'.json')).write_text(json.dumps(artifact,ensure_ascii=False,indent=2)+'\n')
    assert passed
    entry_path = '/preview/globe?' if globe else '/monastery/earth?'
    assert any(r['sha256'] and r['route'].startswith(entry_path) for r in served)
    if globe:
        assert any(r['sha256'] and r['route'] == '/local-cesium/Cesium.js' for r in served)
    if not interrupt:
        assert any(r['sha256'] and '/first-walk.js?' in r['route'] for r in served)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--cesium', type=Path, help='Local Build/Cesium directory to film the interactive 3D Earth entry')
    args=parser.parse_args()
    folder=args.output.resolve()
    folder.mkdir(parents=True,exist_ok=True)
    host = 'tools/cloud-practice/globe-preview.mjs' if args.cesium else 'tools/cloud-practice/preview.mjs'
    command = ['node', str((ROOT / host).resolve())]
    if args.cesium:
        command.extend([str(args.cesium.resolve()), '0'])
    with subprocess.Popen(command,cwd=ROOT,stdout=subprocess.PIPE,
                          text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            startup=server.stdout.readline().strip()
            origin='http://'+urlsplit(startup if args.cesium else json.loads(startup)['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    for width,interrupt in [(960,False),(390,False),(390,True)]:
                        capture(browser,origin,folder,width,interrupt,globe=bool(args.cesium))
                finally:browser.close()
        finally:server.terminate()
    files=[host,'apps/web/src/earth/site-directory.mjs','apps/web/src/earth/emei-region.mjs',
           'apps/web/src/earth/first-visit.mjs','apps/web/src/earth/nalanda-campus-client.mjs','apps/web/src/earth/walk-seat-client.mjs']
    if args.cesium:
        files.append('apps/web/src/earth/globe-preview-client.mjs')
    (folder/'input-files.json').write_text(json.dumps({name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
                                                      for name in files},indent=2)+'\n')


if __name__=='__main__':main()
