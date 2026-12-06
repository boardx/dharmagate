"""Compare R19 startup endpoints across two local source snapshots using alternating cold samples."""
import argparse
from contextlib import ExitStack,contextmanager
import json
import os
from pathlib import Path
import platform
import shutil
from statistics import median
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from measure_walk_startup import measure_sample

KEYS=['selectableMs','firstFrameMs','startToFrameMs','inputToMotionMs','movingMs']


@contextmanager
def preview(root):
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:yield 'http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        finally:server.terminate()


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('baseline',type=Path);ap.add_argument('current',type=Path);ap.add_argument('output',type=Path)
    ap.add_argument('--repeats',type=int,default=3)
    ap.add_argument('--profile',choices=['desktop','Pixel 7'])
    ap.add_argument('--phases',action='store_true',help='Trace synchronous canvas, shader and upload calls up to the first frame')
    args=ap.parse_args()
    with ExitStack() as stack,sync_playwright() as pw:
        hosts={name:stack.enter_context(preview(root)) for name,root in [('baseline',args.baseline),('current',args.current)]}
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        profiles={'desktop':{'viewport':{'width':1280,'height':800},'device_scale_factor':1},'Pixel 7':pw.devices['Pixel 7']}
        if args.profile:profiles={args.profile:profiles[args.profile]}
        cpu=next((line.split(':',1)[1].strip() for line in Path('/proc/cpuinfo').read_text().splitlines() if line.startswith('model name')),None)
        report={'browser':browser.version,'architecture':platform.machine(),'cpu':cpu,'system':platform.system(),'profiles':profiles,
                'definitions':{'selectableMs':'Directory navigation start to real first result actionability.',
                    'firstFrameMs':'DG-23 document navigation start to first submitted walk draw.',
                    'startToFrameMs':'Walk button click to first submitted walk draw.',
                    'inputToMotionMs':'First native movement input to the first submitted draw showing displacement.',
                    'movingMs':'R19-compatible scene navigation to observed movement, including test-driver overhead.',
                    'wireBytes':'Chromium PerformanceResourceTiming transferSize including response header overhead.',
                    'bodyBytes':'Chromium decodedBodySize for completed same-origin resources.'},
                'conditions':{'cpuThrottling':4,'latencyMs':80,'downloadBytesS':200000,'uploadBytesS':93750,
                              'cache':'disabled; fresh context per sample','repetitions':args.repeats,'phaseInstrumentation':args.phases},
                'samples':[],'comparison':{}}
        roots={name:str(root.resolve()) for name,root in [('baseline',args.baseline),('current',args.current)]}
        report['sourceRoots']=roots
        report['sameSourceDirectory']=roots['baseline']==roots['current']
        for i in range(args.repeats):
            for profile,settings in profiles.items():
                order=['baseline','current'] if (i+(profile=='Pixel 7'))%2==0 else ['current','baseline']
                for label in order:
                    result=measure_sample(browser,hosts[label],profile,settings,i+1,detailed=True,phases=args.phases)
                    report['samples'].append({'snapshot':label,**result})
                    args.output.write_text(json.dumps(report,indent=2)+'\n')
        for name in profiles:
            metrics={}
            for key in KEYS:
                items={label:median(s[key] for s in report['samples'] if s['profile']==name and s['snapshot']==label)
                       for label in hosts}
                ratio=items['current']/items['baseline']
                metrics[key]={**items,'ratio':round(ratio,3),'within1_25':ratio<=1.25}
            report['comparison'][name]=metrics
        args.output.write_text(json.dumps(report,indent=2)+'\n')
        browser.close()


if __name__=='__main__':main()
