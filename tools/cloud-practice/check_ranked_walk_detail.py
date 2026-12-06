"""Compare real standard/low views and release after travelling between the available ranked scenes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
from check_nalanda_chunks import PROBE as GL
from measure_nalanda_quality import PROBE as QUALITY,stats
from check_walk_motion import ROOT

CANDIDATES=['DG-52','DG-57','DG-59','DG-23','DG-61','DG-71','DG-01','DG-24','DG-30','DG-25']


def browser_memory(session):
    # PSS apportions shared resident pages across processes. A disappearing child
    # makes this sample incomplete, so never present a partial sum as the total.
    samples = []
    missed = []
    for process in session.send('SystemInfo.getProcessInfo')['processInfo']:
        pid = process['id']
        try:
            lines = Path(f'/proc/{pid}/smaps_rollup').read_text().splitlines()
            pss = next(int(line.split()[1]) for line in lines if line.startswith('Pss:'))
        except (OSError, StopIteration):
            pss = None
            missed.append(process['type'])
        try:
            lines = Path(f'/proc/{pid}/status').read_text().splitlines()
            rss = next(int(line.split()[1]) for line in lines if line.startswith('VmRSS:'))
        except (OSError, StopIteration):
            rss = None
        samples.append({'type': process['type'], 'pssKiB': pss, 'rssKiB': rss})
    return {'processes': samples, 'unavailablePss': missed,
            'summedRssKiB': sum(p['rssKiB'] for p in samples) if samples and all(p['rssKiB'] is not None for p in samples) else None,
            'totalPssKiB': sum(p['pssKiB'] for p in samples) if samples and not missed else None}


def measure(browser,origin,dest):
    process_session=browser.new_browser_cdp_session()
    context=browser.new_context(viewport={'width':390,'height':750},device_scale_factor=1,reduced_motion='reduce')
    context.add_init_script(script='('+GL.replace('/campus/walk.js','/first-walk.js')+')()')
    context.add_init_script(script=QUALITY)
    page=context.new_page();cdp=context.new_cdp_session(page)
    page.goto(origin+'/monastery/earth?lang=en&rank=top10&walk=available')
    ids=[id_ for id_ in CANDIDATES if page.locator('#'+id_+' [data-site-primary]').count()]
    assert len(ids)>=3
    page.locator('#'+ids[0]+' [data-site-primary]').click()
    visits=[];previous=None
    # Revisit three consecutive scenes on this same tab after completing the initial circuit.
    sequence=ids+ids[:3]
    for site in sequence:
        if previous:
            marker=page.evaluate("JSON.parse(sessionStorage.getItem('lastVisitGL'))")
            assert marker['site']==previous and not any(marker['live'].values()) and marker['pending']==[0,0,0],marker
            visits[-1]['afterLeaving']=marker
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_visible()
        stop='visit-0' if site in ('DG-52','DG-57') else 'visit-1'
        page.locator('#visit-next').click()
        if stop=='visit-1':
            page.locator('#visit-next').click()
        expect(canvas).to_have_attribute('data-stop',stop)
        label=page.locator('#stop-'+stop+' a').inner_text()
        if site=='DG-23':
            # The site guide directs visitors to look left toward the building frontage.
            canvas.scroll_into_view_if_needed()
            rect=canvas.bounding_box()
            x=rect['x']+rect['width']*.9; y=rect['y']+rect['height']/2
            page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-240,y,steps=4);page.mouse.up()
            page.wait_for_function("Number(document.querySelector('#campus-canvas').dataset.yaw)<-1.3")
        item={'site':site,'observation':label,'revisit':site in [v['site'] for v in visits]}
        for quality in ['normal','low']:
            select=page.locator('#campus-quality')
            select.select_option(quality)
            page.wait_for_function("""mode=>{const c=document.getElementById('campus-canvas');
                return c.width===Math.round(c.clientWidth*(mode==='low'?.75:1));}""",arg=quality)
            measured=page.evaluate("campusQualityProbe.geometry()")
            samples=page.evaluate('campusQualityProbe.frames(12)')
            times=[b['t']-a['t'] for a,b in zip(samples,samples[1:])]
            measured['frameIntervalMs']=stats(times);measured['submitMs']=stats([s['submit'] for s in samples])
            measured['v8UsedHeapBytes']=cdp.send('Runtime.getHeapUsage')['usedSize']
            measured['chromiumMemory']=browser_memory(process_session)
            item[quality]=measured
            if not item['revisit']:
                name=site+'-'+quality+'.png';path=dest/name
                canvas.screenshot(path=path)
                measured['image']={'filename':name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
        normal=item['normal'];low=item['low']
        assert low['geometryBytes']<normal['geometryBytes'] and low['textureBytes']<normal['textureBytes'],item
        # The foothill's independently drawn meditation seats share a second chunk.
        expected_buffers=2 if canvas.get_attribute('data-entrance')=='foothill' else 1
        assert normal['pose']==low['pose'] and normal['buffers']==low['buffers']==expected_buffers,(site,normal,low)
        if item['revisit']:
            # Exercise the same document's close/resume controls at each of the three return visits.
            page.locator('#campus-close').click()
            expect(canvas).to_be_hidden()
            released=page.evaluate('glAudit()')
            assert not any(released['live'].values()) and released['pending']==[0,0,0],released
            assert canvas.evaluate('c=>[c.width,c.height]')==[1,1]
            page.locator('#campus-start').click()
            expect(canvas).to_be_visible()
            expect(canvas).to_have_attribute('data-stop',stop)
            assert page.locator('#campus-quality').input_value()=='low'
            resumed=page.evaluate('glAudit()')
            assert resumed['draws'] and len(resumed['live']['Program'])==1,resumed
            item['closedAndResumedInPlace']={'released':released['live'],'pending':released['pending'],
                'memoryAfterResume':browser_memory(process_session),
                'resumedDraws':len(resumed['draws']),'quality':'low','stop':stop}
        page.evaluate("""id=>addEventListener('pagehide',()=>{
            const {live,pending}=glAudit();sessionStorage.setItem('lastVisitGL',JSON.stringify({site:id,live,pending}));
        },{once:true})""",site)
        visits.append(item);previous=site
        if len(visits)<len(sequence):
            switch=page.locator('[data-walk-switcher]');switch.locator('summary').click()
            switch.locator('[data-switch-walk="'+sequence[len(visits)]+'"]').click()
    page.goto(origin+'/monastery/earth?lang=en')
    marker=page.evaluate("JSON.parse(sessionStorage.getItem('lastVisitGL'))")
    assert marker['site']==previous and not any(marker['live'].values()) and marker['pending']==[0,0,0],marker
    visits[-1]['afterLeaving']=marker
    after_leaving=browser_memory(process_session)
    process_session.detach()
    context.close()
    return {'item':'EARTH-26.07','environment':'390 × 750 Chromium SwiftShader on one tab, identical landmark camera at both graphics settings',
            'measurement':'12 native rAF draws per fixed-view sample; vertex and texture payload include mipmaps; V8 heap is process sampling, not total device memory.',
            'afterLeavingAllScenes':after_leaving,'memoryScope':'Linux PSS of Chromium-reported processes at sample time, including its GPU process when readable; per-process RSS counts shared pages in each process. Excludes unreported processes and device VRAM.',
            'available':ids,'remainingTextOnly':[id_ for id_ in CANDIDATES if id_ not in ids],
            'comparison':'Per-scene matched standard/low allocation; application or target-device time and memory limit not supplied.',
            'visits':visits}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('directory',type=Path);dest=parser.parse_args().directory
    dest.mkdir(parents=True,exist_ok=True)
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps(measure(browser,origin,dest),ensure_ascii=False,indent=2));browser.close()
        finally:server.terminate()
