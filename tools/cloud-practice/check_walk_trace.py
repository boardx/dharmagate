"""Trace the real loopback walk. Run with --output-dir DIR; inspect summary.json and frames.json.gz."""
import argparse
import copy
import gzip
import hashlib
import json
import math
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from check_walk_collisions import Course, DT
from check_walk_motion import ROOT, SITES, frames

PROBE = Path(__file__).with_name('walk_trace_probe.js')
POSE = ('x', 'z', 'eye', 'yaw', 'pitch')


class TraceBrowser:
    def __init__(self, browser):
        self.browser = browser

    def new_page(self, **options):
        page = self.browser.new_page(**options, has_touch=True, reduced_motion='reduce')
        page.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).hostname == '127.0.0.1' else r.abort())
        page.add_init_script(path=PROBE)
        return page


def phase(page, label):
    page.evaluate('s=>walkTrace.enter(s)', label)


def mark(page, label):
    return page.evaluate('s=>walkTrace.checkpoint(s)', label)


def contact_sequence(course):
    p = course.page
    phase(p, 'approach bank')
    course.to('x', -3.4)
    phase(p, 'steep bank')
    course.hit('bank', ['w'], 'slope')
    phase(p, 'approach boundary')
    course.to('z', 12.2)
    phase(p, 'south boundary')
    course.hit('edge', ['s'], 'boundary')
    phase(p, 'return to ramp')
    course.to('z', 12)
    course.to('x', 0)
    phase(p, 'accessible ramp')
    course.to('z', -6.4)
    phase(p, 'approach post')
    course.to('x', 1.7)
    phase(p, 'door post')
    course.hit('post', ['w'], 'wall')
    phase(p, 'slide off door post')
    course.slide('opening', ['w', 'a'], 'wall', 0, .8)
    course.to('x', 0)
    phase(p, 'through doorway')
    course.to('z', -9.3)


def touch_sequence(course):
    page = course.page
    cdp = page.context.new_cdp_session(page)
    try:
        page.locator('#walk-touch').scroll_into_view_if_needed()
        pads = [page.locator('#touch-'+name).bounding_box() for name in ('walk', 'look')]
        points = [dict(id=i, x=b['x']+b['width']/2, y=b['y']+b['height']/2) for i,b in enumerate(pads, 1)]
        def send(kind, pts):
            cdp.send('Input.dispatchTouchEvent', {'type':kind, 'touchPoints':pts})
        phase(page, 'two-handed walk and look')
        mark(page, 'before two hands')
        send('touchStart', points)
        points[0]['y'] -= 30
        points[1]['x'] += 20
        points[1]['y'] -= 10
        send('touchMove', points)
        frames(page, 25, DT)
        mark(page, 'after two hands')
        phase(page, 'touch cancellation')
        send('touchCancel', [])
        expect(page.locator('#walk-touch [data-held]')).to_have_count(0)
        mark(page, 'cancelled')
        frames(page, 18, DT)
        mark(page, 'after cancellation')
        phase(page, 'accidental tap')
        # A single tap on the look pad with no drag must not rotate the camera
        # or continue translation from either cancelled finger.
        mark(page, 'before accidental tap')
        page.locator('#touch-look').tap()
        frames(page, 18, DT)
        mark(page, 'after accidental tap')
    finally:
        cdp.detach()


def read_sequence(course, documents):
    page = course.page
    phase(page, 'read notes')
    mark(page, 'leave to read')
    page.locator('#route-text-link').click()
    expect(page.locator('#route-observation')).to_be_visible()
    documents['nalanda departure'] = json.loads(page.evaluate("sessionStorage.getItem('dg-local-walk-trace-before-notes')"))
    link = page.locator('[data-return-stop]')
    note_path = page.evaluate('location.pathname + location.search + location.hash')
    link.click()
    expect(page.locator('#campus-canvas')).to_be_focused()
    phase(page, 'return from notes')
    mark(page, 'returned from reading')
    current = page.evaluate('walkTrace.snapshot()')
    current['viaTextPage'] = note_path
    current['textReturnInput'] = json.loads(page.evaluate("sessionStorage.getItem('dg-local-walk-trace-return-input')"))
    documents['nalanda return'] = current


def analyze(documents):
    checks, anomalies = [], []
    def check(name, passed, doc_name, row, expected, actual):
        entry = {'name':name, 'passed':bool(passed), 'document':doc_name,
                 'scene':documents[doc_name]['path'], 'frame':row['frame'], 'phase':row['phase'],
                 'tick':row['tick'], 'inputThrough':row['input'], 'pose':row['pose'],
                 'expected':expected, 'actual':actual}
        checks.append(entry)
        if not passed:
            anomalies.append(entry)
    for scene, doc in documents.items():
        for row in doc['frames']:
            pose = row['pose']
            if not all(isinstance(pose[k], (int,float)) and math.isfinite(pose[k]) for k in POSE):
                check('finite camera', False, scene, row, 'finite x/z/eye/yaw/pitch', pose)
            if row['phase']=='south boundary' and pose['z']>13.111:
                check('boundary crossing', False, scene, row, 'z <= 13.111', pose['z'])
            if row['phase']=='steep bank' and pose['z']<11.15:
                check('bank penetration', False, scene, row, 'z >= 11.15', pose['z'])
            if row['phase']=='door post' and pose['z']< -7.62:
                check('post penetration', False, scene, row, 'z >= -7.62 while walking into the post', pose['z'])
    if 'emei collision course' in documents:
        name='emei collision course'
        doc=documents[name]
        for label,reason in [('steep bank','slope'),('south boundary','boundary'),('door post','wall')]:
            rows=[r for r in doc['frames'] if r['phase']==label]
            hits=[r for r in rows if r['contact']==reason]
            at=hits[0] if hits else (rows or doc['frames'])[-1]
            check(label+' contact',bool(hits),name,at,reason,at['contact'])
        expected_keys={'steep bank':'KeyW','south boundary':'KeyS','door post':'KeyW','through doorway':'KeyW'}
        observed_keys={label:[(e['type'],e['code']) for e in doc['inputs'] if
            e['phase']==label and e['trusted'] and e['target']=='campus-canvas' and e.get('code')==code]
            for label,code in expected_keys.items()}
        complete=all(('keydown',key) in observed_keys[label] and ('keyup',key) in observed_keys[label]
                     for label,key in expected_keys.items())
        check('trusted keyboard course inputs',complete,name,doc['frames'][-1],
              'trusted canvas keydown and keyup for each named approach',observed_keys)
        for label,axis,threshold,up in [('accessible ramp','ground',.9,True),('through doorway','z',-9.15,False)]:
            rows=[r for r in doc['frames'] if r['phase']==label]
            at=(rows or doc['frames'])[-1]
            actual=at['ground'] if axis=='ground' else at['pose'][axis]
            check(label,bool(rows) and (actual>threshold if up else actual<threshold),name,at,
                  f'{axis} {">" if up else "<"} {threshold}',actual)
    if 'nalanda departure' in documents:
        name='nalanda departure'
        doc=documents[name]
        marks={m['label']:m for m in doc['marks'] if 'label' in m}
        def checkpoint(label):
            return doc['frames'][marks[label]['frame']-1]
        for phase_name,labels,move in [
            ('combined move and look',('before two hands','after two hands'),True),
            ('cancelled controls idle',('cancelled','after cancellation'),False),
            ('accidental tap stationary',('before accidental tap','after accidental tap'),False)]:
            before,after=map(checkpoint,labels)
            delta={k:after['pose'][k]-before['pose'][k] for k in POSE}
            # The cancellation and trivial tap include idle ticks with no draw;
            # inspect intermediate draws too, so an excursion cannot cancel out.
            ok=(math.hypot(delta['x'],delta['z'])>.13 and abs(delta['yaw'])>.05 and abs(delta['pitch'])>.025) if move else True
            for frame in doc['frames'][before['frame']:after['frame']]:
                if not move and any(abs(frame['pose'][k]-before['pose'][k])>.0001 for k in POSE):
                    check(phase_name,False,name,frame,'unchanged throughout',frame['pose']);ok=False
            check(phase_name,ok,name,after,'translated and turned' if move else 'unchanged',delta)
        active=[e for e in doc['inputs'] if e['phase']=='two-handed walk and look' and e['type']=='pointerdown' and e['trusted']]
        cancelled=[e for e in doc['inputs'] if e['phase']=='touch cancellation' and e['type']=='pointercancel' and e['trusted']]
        targets={'touch-walk','touch-look'}
        check('trusted independent pointers',{e['target'] for e in active}==targets and
              len({e['pointer'] for e in active})==2 and {e['target'] for e in cancelled}==targets,
              name,checkpoint('cancelled'),'both pad downs and cancels',[(e['type'],e['target'],e['pointer']) for e in active+cancelled])
        taps=[e for e in doc['inputs'] if e['phase']=='accidental tap' and e['trusted'] and e['target']=='touch-look']
        check('trusted tap received',{'pointerdown','pointerup'}.issubset({e['type'] for e in taps}),
              name,checkpoint('after accidental tap'),'pointerdown and pointerup',[e['type'] for e in taps])
        if 'nalanda return' in documents:
            name='nalanda return'
            returned=documents[name]
            after=next(m for m in returned['marks'] if m.get('label')=='returned from reading')
            row=returned['frames'][after['frame']-1]
            before=checkpoint('leave to read')['pose']
            delta={k:row['pose'][k]-before[k] for k in POSE}
            leave=next((e for e in reversed(doc['inputs']) if e.get('target')=='route-text-link' and e['type']=='click'),{})
            back=returned.get('textReturnInput') or {}
            check('trusted reading round trip',leave.get('trusted') is True and leave.get('href')==returned['viaTextPage']
                  and back.get('trusted') is True and back.get('type')=='click' and back.get('href')==returned['path'],
                  name,row,'trusted notes link and trusted return link to the walk',{'leave':leave,'return':back})
            check('read and return to pose',max(map(abs,delta.values()))<.0001,name,row,'same five camera uniforms within 0.0001',delta)
    return checks,anomalies


def controlled_fault(documents):
    # Inject one displacement into a COPY. Keep test-only observations out of
    # the actual anomaly list and leave the archived source trajectory intact.
    name='emei collision course'
    sample=copy.deepcopy(documents[name])
    altered=next(r for r in sample['frames'] if r['phase']=='south boundary' and r['contact']=='boundary')
    altered['pose']['z']=13.5
    _,detected=analyze({name:sample})
    return next((r for r in detected if r['name']=='boundary crossing' and r['frame']==altered['frame']),None)


def check_saved(directory):
    report=json.loads((directory/'summary.json').read_text())
    trace=(directory/'frames.json.gz').read_bytes()
    if hashlib.sha256(trace).hexdigest()!=report['trace']['sha256']:
        raise SystemExit('Saved trace checksum mismatch')
    documents=json.loads(gzip.decompress(trace))
    checks,anomalies=analyze(documents)
    controlled=controlled_fault(documents)
    # JSON normalizes tuples (e.g. input pairs) into lists on disk.
    generated=json.loads(json.dumps([checks,anomalies,controlled]))
    if generated!=[report['checks'],report['observedAnomalies'],report['offlineInjectedFault']['detected']]:
        raise SystemExit('Saved results do not match the frame and input evidence')
    print(json.dumps({'checks':len(checks),'observedAnomalies':len(anomalies),'offlineFaultFrame':controlled['frame'] if controlled else None}))
    if anomalies or not controlled or not report['passed']:
        raise SystemExit(1)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--output-dir',type=Path,help='capture a fresh local browser run')
    mode.add_argument('--check-saved',type=Path,help='verify paired files and recompute checks without launching a browser')
    args=parser.parse_args()
    if args.check_saved:
        return check_saved(args.check_saved)
    out=args.output_dir
    out.mkdir(parents=True,exist_ok=True)
    documents,exceptions={},[]
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        base='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            browser_version=browser.version
            try:
                for name,site in [('emei collision course','Emei foothill'),('nalanda departure','Nalanda')]:
                    course=Course(TraceBrowser(browser),base+SITES[site])
                    page=course.page
                    page.set_default_timeout(8000)
                    try:
                        page.evaluate('walkTrace.attachClock()')
                        if site=='Emei foothill':
                            contact_sequence(course)
                            documents[name]=page.evaluate('walkTrace.snapshot()')
                        else:
                            touch_sequence(course)
                            read_sequence(course,documents)
                    except Exception as error:
                        doc=page.evaluate('walkTrace.snapshot()')
                        documents.setdefault(name,doc)
                        row=(doc['frames'] or [None])[-1]
                        exceptions.append({'name':'scenario execution','document':name,'scene':doc['path'],
                            'exception':str(error),'lastObservedFrame':row})
                    finally:
                        page.close()
            finally:
                browser.close()
    finally:
        server.terminate();server.wait();server.stdout.close()
    if exceptions:
        checks,anomalies=[],exceptions
    else:
        checks,anomalies=analyze(documents)
    controlled=controlled_fault(documents) if not exceptions else None
    trace=gzip.compress(json.dumps(documents,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),mtime=0)
    trace_path=out/'frames.json.gz'
    trace_path.write_bytes(trace)
    report={'item':'EARTH-22.09','method':'tools/cloud-practice/check_walk_trace.py',
        'environment':{'browser':'Chromium '+browser_version,'viewport':[390,844],'hasTouch':True,'reducedMotion':True,
                       'scope':'loopback public walking routes, SwiftShader, emulated touch; no real device or production'},
        'schema':{'frame':'1-based rendered frame within document (all chunk draws after one clear); pose = WebGL x/z and eye height in scene units, yaw/pitch in radians',
                  'input':'last captured input sequence when drawing; key/pointer events give their preceding frame and target',
                  'clock':'controlled ticks in milliseconds at 60 Hz after Course initializes; null tick means native browser scheduling',
                  'marks':'observations include current frame/tick even when an idle step requests no redraw'},
        'trace':{'file':trace_path.name,'sha256':hashlib.sha256(trace).hexdigest(),'bytes':len(trace)},
        'documents':{k:{'path':v['path'],'renderer':v['renderer'],'draws':len(v['frames']),'inputs':len(v['inputs']),'marks':v['marks']}
                     for k,v in documents.items()},
        'checks':checks,'observedAnomalies':anomalies,'offlineInjectedFault':{'kind':'copy-only boundary crossing','detected':controlled},
        'passed':not anomalies and controlled is not None and all('SwiftShader' in (d['renderer'] or '') for d in documents.values())}
    summary=out/'summary.json'
    summary.write_text(json.dumps(report,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    print(json.dumps({'summary':str(summary),'draws':sum(d['draws'] for d in report['documents'].values()),
                      'checks':len(checks),'observedAnomalies':len(anomalies),'passed':report['passed']}))
    if not report['passed']:
        raise SystemExit(1)


if __name__=='__main__':
    main()
