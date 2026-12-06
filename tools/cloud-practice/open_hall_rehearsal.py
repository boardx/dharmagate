"""Open the local handbook in a browser with a host identity. Never prints the host ticket."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--ws',default=os.getenv('DG_FIXED_ROOM_WS'),help='path to local Node ws/wrapper.mjs')
    parser.add_argument('--check',action='store_true',help='verify both local windows headlessly and exit')
    parser.add_argument('--shell',type=Path,help='optional custom local globe HTML')
    parser.add_argument('--sdk',type=Path,help='optional local Cesium Build/Cesium directory for 3D')
    parser.add_argument('--main-site',action='store_true',help='use the local main-site development login')
    parser.add_argument('--private-dir',type=Path,help='private owner-only directory for reported excerpts')
    args=parser.parse_args()
    if not args.ws:parser.error('set DG_FIXED_ROOM_WS or pass --ws')
    root=Path(__file__).resolve().parents[2]
    command=['node','tools/cloud-practice/fixed-room-preview.mjs',str(Path(args.ws).resolve()),
             str(args.shell.resolve()) if args.shell else '-']
    if args.sdk:command.append(str(args.sdk.resolve()))
    env=os.environ.copy()
    if args.main_site:env['DG_FIXED_ROOM_ADMISSION']='main-site'
    if args.private_dir:env['DG_FIXED_ROOM_PRIVATE_DIR']=str(args.private_dir.resolve())
    proc=subprocess.Popen(command,cwd=root,env=env,stdout=subprocess.PIPE,text=True)
    try:
        cfg=json.loads(proc.stdout.readline())
        with sync_playwright() as driver:
            browser=driver.chromium.launch(headless=args.check,executable_path=shutil.which('chromium'));page=browser.new_page()
            admission=env.get('DG_FIXED_ROOM_ADMISSION')
            if admission in ('main-site','sign-in'):
                page.goto(cfg['origin']+'/en/login')
                name='Sign in as local reviewer' if admission=='main-site' else 'Start a new local development session'
                page.get_by_role('button',name=name,exact=True).click()
            page.goto(cfg['rehearsal'])
            entry=urljoin(cfg['origin'],page.locator('#rehearsal-entry').get_attribute('href'))
            if not page.request.get(entry).ok:raise RuntimeError('Local activity unavailable')
            result=page.request.post(cfg['origin']+'/development/host',headers={'origin':cfg['origin'],'authorization':'Bearer '+cfg['hostTicket']})
            if result.status!=204:raise RuntimeError('Local host session unavailable')
            guest=browser.new_page();guest.goto(entry)
            print('主持手册 '+cfg['rehearsal']+'\n本机参与者入口 '+entry,flush=True)
            if args.check:
                print('已核对主持手册及独立访客入口。',flush=True);return
            print('关闭主持标签页或按 Ctrl+C 结束本机服务。',flush=True)
            page.wait_for_event('close',timeout=0)
    except KeyboardInterrupt:pass
    finally:
        proc.terminate();proc.wait();proc.stdout.close()
if __name__=='__main__':main()
