"""Exercise the summit gate's manual and system motion settings through both local entries."""
import argparse
import json
import shutil
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]


EARTH_HOST = """
import {createServer} from 'node:http';
import {createMonasteryEntry} from './apps/web/src/earth/monastery-entry.mjs';
const mapOrigin = process.argv[1];
const earth = createMonasteryEntry({fetch: req => fetch(mapOrigin + new URL(req.url).pathname + new URL(req.url).search)}, {enabled:true});
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:' + server.address().port);
  const reply = url.pathname.startsWith('/monastery/earth')
    ? await earth.fetch(new Request(url,{headers:{'accept-encoding':'identity'}}))
    : await fetch(mapOrigin + url.pathname + url.search);
  res.writeHead(reply.status,Object.fromEntries(reply.headers)).end(Buffer.from(await reply.arrayBuffer()));
});
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
"""


def run(ws,root):
    with subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',str(ws),'-'],cwd=root,
                          stdout=subprocess.PIPE,text=True) as host, sync_playwright() as pw:
        try:
            map_origin=json.loads(host.stdout.readline())['origin']
            earth=subprocess.Popen(['node','--input-type=module','-e',EARTH_HOST,map_origin],cwd=root,
                                  stdout=subprocess.PIPE,text=True)
            base=earth.stdout.readline().strip()
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            page=context.new_page()
            page.goto(base+'/monastery/earth?lang=en')
            page.locator('#DG-01 [data-site-primary]').tap()
            page.locator('[data-area-entry="huazang"]').tap()
            page.locator('#campus-start').tap()
            walk=page.locator('#summit-static-particles')
            expect(walk).not_to_be_checked()
            walk.check()
            expect(walk).to_be_checked()
            page.locator('#visit-note').tap()
            expect(page.locator('#observation-title')).to_be_visible()
            page.go_back();page.reload()
            page.locator('#campus-start').tap()
            expect(walk).to_be_checked()

            gate_url=base+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang=zh&view=text'
            page.goto(gate_url)
            gate=page.locator('[data-particle-gate]')
            expect(gate).to_have_attribute('data-motion','static')
            toggle=gate.get_by_role('button',name='静态模式')
            toggle.tap();expect(gate).to_have_attribute('data-motion','gentle')
            page.emulate_media(reduced_motion='reduce')
            expect(gate).to_have_attribute('data-motion','static')
            expect(gate.get_by_role('button',name='系统已减弱动效')).to_be_disabled()
            page.emulate_media(reduced_motion='no-preference')
            expect(gate).to_have_attribute('data-motion','gentle')
            page.go_back()
            if not walk.is_visible():page.locator('#campus-start').tap()
            expect(walk).not_to_be_checked()
            page.emulate_media(reduced_motion='reduce')
            expect(walk).to_be_checked();expect(walk).to_be_disabled()
            page.emulate_media(reduced_motion='no-preference')
            expect(walk).not_to_be_checked();expect(walk).to_be_enabled()
            result={'browser':browser.version,'entry':'390x844 touch emulation; directory to summit and original map gate',
                    'notesAndFullReloadRetainedStatic':True,'mapReadWalkChoice':True,'walkReadMapChoiceAfterBack':True,
                    'systemOverrideRestoredManualChoiceInBoth':True}
            # Storage-disabled browsers can still choose a static gate for the current page.
            limited=browser.new_context()
            limited.add_init_script("""Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Disabled','SecurityError')}})""")
            other=limited.new_page();other.goto(gate_url)
            local=other.locator('[data-particle-gate]');local.get_by_role('button',name='静态模式').click()
            expect(local).to_have_attribute('data-motion','static')
            other.emulate_media(reduced_motion='reduce');other.emulate_media(reduced_motion='no-preference')
            expect(local).to_have_attribute('data-motion','static')
            result['unavailableStorageKeptPageChoice']=True
            browser.close()
            return result
        finally:
            if 'earth' in locals():earth.terminate();earth.wait()
            host.terminate()


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('ws',type=Path);ap.add_argument('--root',type=Path,default=ROOT)
    args=ap.parse_args()
    print(json.dumps(run(args.ws.resolve(),args.root),ensure_ascii=False))
