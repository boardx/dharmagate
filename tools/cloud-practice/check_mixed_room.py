"""Three independent browsers exercise the recovered globe client and fixed room over WebSocket."""
import argparse
import base64
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
from test_directory_history import DirectoryHistoryTest


class MixedRoom(unittest.TestCase):
    def test_browser_modes(self):
        shell=DirectoryHistoryTest().gate_shell().replace('"samples":','"cesiumScript":"/sdk/Cesium.js","cesiumBase":"/sdk/","samples":')
        shell=shell.replace('<div id="globe">','<div style="height:260px;width:100%" id="globe">')
        shell=shell.replace('<div id="enable"></div>','<button id="enable">三维地图</button>')
        shell=shell.replace('<div id="room-space"></div>','<svg id="room-space" tabindex="0" width="220" height="220"></svg><button data-move="east">向东</button>')
        # Observe Cesium's real entity collection; navigation and socket traffic still use the UI.
        shell=shell.replace('viewer.resize?.();', '''viewer.resize?.();
          window.avatarPoint=id=>{const p=viewer.entities.getById('avatar-'+id+'-body')?.position?.getValue(Cesium.JulianDate.now());
            return p?[p.x,p.y,p.z]:null};''')
        self.out.mkdir(exist_ok=True,parents=True)
        with tempfile.TemporaryDirectory() as tmp,sync_playwright() as driver:
            file=Path(tmp)/'globe.html';file.write_text(shell)
            server=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',str(self.ws),str(file),str(self.sdk)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(server.stdout.close);self.addCleanup(server.wait);self.addCleanup(server.terminate)
            origin=json.loads(server.stdout.readline())['origin']
            url=origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=huazang-preview&lang=zh'
            def browser(args):
                return driver.chromium.launch(executable_path=shutil.which('chromium'),args=args)
            three=browser(['--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream'])
            mobile=browser(['--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream'])
            flat=browser(['--disable-webgl'])
            pages=[];frames=[]
            for i,name in enumerate(['桌面','触屏','平面']):
                ctx=(three,mobile,flat)[i].new_context(viewport={'width':480,'height':690},has_touch=i==1,is_mobile=i==1,reduced_motion='reduce')
                p=ctx.new_page();pages.append(p);frames.append([])
                index=i
                def observe(socket,index=index):
                    socket.on('framereceived',lambda payload:frames[index].append(json.loads(payload)))
                p.on('websocket',observe)
                p.on('pageerror',lambda error:print('Page error:',error,flush=True))
                print("opening",name,flush=True)
                p.goto(url)
                if i==1:
                    cdp=ctx.new_cdp_session(p)
                    cdp.send('Browser.setPermission',{'permission':{'name':'microphone'},'setting':'denied','origin':origin,'browserContextId':cdp.send('Target.getTargetInfo')['targetInfo']['browserContextId']})
                p.locator('#enable').click()
                if i<2:
                    expect(p.locator('#status')).to_contain_text('三维椭球示意',timeout=65000)
                    expect(p.locator('#globe canvas').first).to_be_visible()
                else:
                    expect(p.locator('#status')).to_contain_text('加载失败',timeout=30000)
                    self.assertFalse(p.evaluate("!!document.createElement('canvas').getContext('webgl2')"))
                print('map mode ready',name,flush=True)
                p.locator('#room-name').fill(name)
                p.locator('#room-join').click()
                expect(p.locator('#room-peers li')).to_have_count(i+1)
            print('three joined',flush=True)
            a,b,c=pages
            for p in pages:
                p.bring_to_front()
                expect(p.locator('#room-peers li')).to_have_count(3,timeout=45000)
            modes=next(m['peers'] for m in reversed(frames[0]) if m['type']=='state' and len(m['peers'])==3)
            self.assertEqual({p['name']:p['mode'] for p in modes},{'桌面':'3d','触屏':'3d','平面':'2d'})
            who=next(p['id'] for p in modes if p['name']=='触屏')
            b.get_by_role('button',name='启用麦克风').tap()
            expect(b.locator('#room-voice')).to_contain_text('无法启用麦克风')
            base_x=next(p['position']['x'] for p in modes if p['id']==who)
            label_x=lambda steps:format(120+(base_x+.8*steps)*2,'.12g')
            def east():b.locator('[data-move=east]').tap()
            points=[p.evaluate('id=>avatarPoint(id)',who) for p in (a,b)]
            print('mic denied',flush=True)
            east()
            def pos(page):
                page.bring_to_front()
                return page.locator('#room-space text[data-member="'+who+'"]')
            for p in pages:expect(pos(p)).to_have_attribute('x',label_x(1))
            import math
            distances=[]
            for i,p in enumerate((a,b)):
                post=p.evaluate('id=>avatarPoint(id)',who)
                distances.append(math.dist(points[i],post))
                self.assertAlmostEqual(distances[-1],.8,places=4)
            for i,p in enumerate(pages):
                target=p.locator('#globe canvas' if i<2 else '#room-space')
                target.first.evaluate("e=>e.scrollIntoView({block:'center'})")
                print('capturing',i,flush=True)
                cdp=p.context.new_cdp_session(p)
                image=cdp.send('Page.captureScreenshot',{'format':'png'})
                (self.out/('view-'+str(i)+'.png')).write_bytes(base64.b64decode(image['data']))
            # Wrong-room join on a separate transport with the same signed local cookie.
            wrong=c.evaluate("""async()=>{const ws=new WebSocket(location.origin.replace('http','ws')+'/preview/globe/room');
              return new Promise((ok,fail)=>{ws.onopen=()=>ws.send(JSON.stringify({type:'join',room:'other',name:'旁房'}));
                ws.onerror=fail;ws.onmessage=e=>{const msg=JSON.parse(e.data);ws.close();ok(msg)}})}""")
            self.assertEqual((wrong['type'],wrong['code']),('error','wrong_room'))
            b.locator('#room-leave').tap()
            for p in (a,c):expect(pos(p)).to_have_count(0)
            b.locator('#room-join').tap()
            for p in pages:
                expect(pos(p)).to_have_count(1)
                expect(pos(p)).to_have_attribute('x',label_x(0))
            east()
            for p in pages:expect(pos(p)).to_have_attribute('x',label_x(1))
            result={'chromium':three.version,'Cesium':a.evaluate('Cesium.VERSION'),'peers':modes,'wrongRoom':wrong,
                    'cesiumBodyDeltaMeters':distances,'noWebGL':True,'touchMicrophonePermission':b.evaluate("(async()=>(await navigator.permissions.query({name:'microphone'})).state)()"),
                    'roomPlotPositionsAcrossAllThree':{'joined':base_x,'tappedEast':base_x+.8,'rejoined':base_x,'tappedAgain':base_x+.8}}
            (self.out/'mixed-room.json').write_text(json.dumps(result,indent=2,ensure_ascii=False))
            three.close();mobile.close();flat.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for name in ('sdk','ws','out'):parser.add_argument('--'+name,type=Path,required=True)
    opts=parser.parse_args()
    for key,value in vars(opts).items():setattr(MixedRoom,key,value.resolve())
    raise SystemExit(not unittest.TextTestRunner(verbosity=2).run(MixedRoom('test_browser_modes')).wasSuccessful())
