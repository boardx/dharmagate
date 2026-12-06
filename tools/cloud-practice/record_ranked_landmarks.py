"""Record reproducible public walk cameras and text fallbacks on a specified local source snapshot."""
import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_ranked_bilingual_routes import IDS


def capture(element, directory, name):
    image = directory / (name + '.png')
    data = element.screenshot(path=image, animations='disabled')
    return {'path': image.name, 'sha256': hashlib.sha256(data).hexdigest()}


def pose(canvas):
    return canvas.evaluate("""c=>Object.fromEntries(
        ['x','z','yaw','pitch','stop'].map(k=>[k,c.dataset[k]??null]))""")


def archive(page, origin, site):
    page.goto(origin + '/monastery/earth?lang=en&rank=top10&q=' + site)
    page.locator('#' + site + ' [data-site-primary]').click()


def record(context, fallback_context, origin, site, directory):
    page = context.new_page()
    fallback = fallback_context.new_page()
    try:
        archive(page, origin, site)
        archive(fallback, origin, site)
        heading = fallback.locator('#site-title').inner_text()
        fallback.locator('#route-text-link').click()
        first_note = fallback.locator('#route-observation')
        expect(first_note).to_be_visible()
        text = {'first': first_note.inner_text(), 'url': urlsplit(fallback.url).path + '?' + urlsplit(fallback.url).query,
                'image': capture(first_note.locator('..'), directory, 'text')}
        row = {'name': heading, 'noScriptTextRecovery': text}
        start = page.locator('#campus-start')
        if not start.count():
            row['walk'] = 'archive only on this snapshot'
            return row
        start.click()
        canvas = page.locator('#campus-canvas')
        expect(canvas).to_be_visible()
        views = {}
        def view(key):
            views[key] = {'pose': pose(canvas), 'image': capture(canvas, directory, key)}
        view('start')
        # Record genuine directed motion separate from subsequent fixed observation cameras.
        canvas.focus()
        before = pose(canvas)
        page.keyboard.down('w')
        try:
            page.wait_for_function("""before=>{
                const c=document.getElementById('campus-canvas');
                return Math.hypot(c.dataset.x-before.x,c.dataset.z-before.z)>.15
            }""", arg=before, timeout=5000)
        finally:
            page.keyboard.up('w')
        row['walkedSegment'] = {'input': 'w', 'from': before, 'to': pose(canvas)}
        landmarks_at_end = {'DG-23','DG-59','DG-61','DG-71'}
        for index in (0, 1):
            page.locator('#visit-next').click()
            expect(canvas).to_have_attribute('data-stop', 'visit-' + str(index))
            if index == 0 and site not in landmarks_at_end:
                if site == 'DG-25':
                    # Tilt up at the approach to include the apex of the main tower.
                    canvas.scroll_into_view_if_needed()
                    rect = canvas.bounding_box()
                    x, y = rect['x'] + rect['width']/2, rect['y'] + rect['height']/2
                    page.mouse.move(x, y)
                    page.mouse.down()
                    page.mouse.move(x, y-32, steps=4)
                    page.mouse.up()
                    page.wait_for_function("Number(document.getElementById('campus-canvas').dataset.pitch)>.18")
                view('landmark')
            if index == 1:
                view('end')
                if site in landmarks_at_end:
                    if site == 'DG-23':
                        canvas.scroll_into_view_if_needed()
                        rect = canvas.bounding_box()
                        x, y = rect['x'] + rect['width'] * .9, rect['y'] + rect['height'] / 2
                        page.mouse.move(x, y)
                        page.mouse.down()
                        page.mouse.move(x-240, y, steps=4)
                        page.mouse.up()
                        page.wait_for_function("Number(document.querySelector('canvas').dataset.yaw)<-1.3")
                    view('landmark')
        for frame in views.values():
            stop = frame['pose']['stop']
            if stop in ('visit-0','visit-1'):
                frame['title'] = page.locator('#stop-' + stop + ' a').inner_text()
        row['walk'] = views
        return row
    finally:
        page.close()
        fallback.close()


def compare(before, after, output):
    """Build an ID-keyed, self-contained index next to both capture directories."""
    from os.path import relpath
    rows = {}
    headers = ['起点', '地标', '终点', '文字恢复']
    body = ['<!doctype html><html lang="zh"><meta charset="utf-8"><title>十站机位记录</title>',
            '<style>body{font:16px system-ui;margin:2em}table{border-collapse:collapse}td,th{padding:.5em;border:1px solid #999}img{width:160px;max-height:150px;object-fit:contain}</style>',
            '<h1>十站机位记录</h1><p>390 × 750 Chromium，标准画质。同名站点由导览定位；键盘实走段的起止坐标列在各站记录中。文字入口另用禁用脚本的会话打开。</p>']
    for site in IDS:
        row = {}
        route = output/'prior-walks'/(site+'.json')
        if route.is_file():
            row['priorRouteEvidence']={'path':relpath(route,output),'sha256':hashlib.sha256(route.read_bytes()).hexdigest()}
        body.append('<h2 id="'+site+'">'+site+'</h2><table><tr><th>版本</th>'+''.join('<th>'+h+'</th>' for h in headers)+'</tr>')
        poses = {}
        for folder in (before, after):
            record_path = folder/site/'record.json'
            record = json.loads(record_path.read_text())
            walk = record['walk']
            views = walk if isinstance(walk, dict) else {}
            poses[folder.name] = {k:v['pose'] for k,v in views.items()}
            row[folder.name] = {'record':relpath(record_path,output),'name':record['name'],
                                'hasWalk':bool(views),'text':record['noScriptTextRecovery']['first']}
            body.append('<tr><th><a href="'+html.escape(relpath(record_path,output))+'">'+html.escape(folder.name)+'</a></th>')
            for frame in [views.get(k) for k in ['start','landmark','end']]+[record['noScriptTextRecovery']]:
                if not frame:
                    body.append('<td>此版仅有档案</td>')
                    continue
                image=frame['image']
                path=folder/site/image['path']
                assert hashlib.sha256(path.read_bytes()).hexdigest()==image['sha256'], path
                link=html.escape(relpath(path,output))
                body.append('<td><a href="'+link+'"><img alt="'+html.escape(frame.get('title',frame.get('first',site)))+'" src="'+link+'"></a></td>')
            body.append('</tr>')
        body.append('</table>')
        if route.is_file():
            body.append('<p><a href="'+html.escape(relpath(route,output))+'">此前步道开发的实走记录</a></p>')
        a,b=poses.values()
        row['fixedPoseMatch']={key:a[key]==b[key] for key in a.keys() & b.keys()}
        assert all(row['fixedPoseMatch'].values()), (site, row)
        rows[site]=row
    (output/'index.html').write_text(''.join(body)+'</html>')
    (output/'index.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False)+'\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', metavar='INDEX_FOLDER', type=Path, help='Compare two captured directories instead of starting a preview')
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--site', action='append', choices=IDS)
    args = parser.parse_args()
    if args.compare:
        args.compare.mkdir(parents=True,exist_ok=True)
        compare(args.source,args.destination,args.compare)
        return
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'], cwd=args.source, stdout=subprocess.PIPE,
                          text=True, env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin = 'http://' + urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser = driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                options = {'viewport': {'width':390,'height':750}, 'device_scale_factor':1, 'reduced_motion':'reduce'}
                context = browser.new_context(**options)
                fallback = browser.new_context(java_script_enabled=False, **options)
                for site in args.site or IDS:
                    directory = args.destination / site
                    directory.mkdir(parents=True, exist_ok=True)
                    row = record(context, fallback, origin, site, directory)
                    (directory/'record.json').write_text(json.dumps(row, ensure_ascii=False, indent=2)+'\n')
                browser.close()
        finally:
            server.terminate()


if __name__ == '__main__':
    main()
