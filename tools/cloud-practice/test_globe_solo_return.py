"""Anonymous map/share quiet return, without account, room join, microphone or autoplay."""
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import unquote,urlsplit
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

PROBE="""(() => {
 window.soloProbe={sockets:0,capture:0,play:0,contexts:0};
 const WS=window.WebSocket;window.WebSocket=class extends WS{constructor(...a){super(...a);soloProbe.sockets++}};
 navigator.mediaDevices.getUserMedia=async()=>{soloProbe.capture++;throw Error('no device requested by this test')};
 const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){soloProbe.play++;return play.call(this)};
 const AC=window.AudioContext;window.AudioContext=class extends AC{constructor(...a){super(...a);soloProbe.contexts++}};
})()"""


class SoloReturnTest(unittest.TestCase):
    def test_map_and_shared_gate_quiet_return(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],env={**os.environ,'PORT':'0','HOST':'127.0.0.1'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        address=urlsplit(json.loads(proc.stdout.readline())['preview'])
        origin=address.scheme+'://'+address.netloc
        sdk=os.environ.get('DG_SOCIAL02_CESIUM')
        html=directory.DirectoryHistoryTest().gate_shell().replace('"samples":','"cesiumScript":"/sdk/Cesium.js","cesiumBase":"/sdk/","samples":')
        html=html.replace('<p id="count">','<style>#globe{width:180px;height:140px}</style><p id="count">')
        for control,label in [('enable','3D'),('flat','2D')]:
            html=html.replace('<div id="'+control+'"></div>','<button id="'+control+'">'+label+'</button>')
        for field,label in [('sample-practice','个人静坐'),('single-player','单人体验')]:
            tag='a' if field=='sample-practice' else 'button'
            html=html.replace('<div id="'+field+'"></div>','<'+tag+' id="'+field+'">'+label+'</'+tag+'>')
        evidence=[]
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            entries=[('map','zh','#sample-practice'),('marker','zh','#sample-practice'),('share','en','#single-player')]
            if sdk:entries.append(('share-3d','zh','#single-player'))
            for entry,language,button in entries:
                ctx=browser.new_context(locale='zh-CN' if language=='zh' else 'en-US',has_touch=entry=='share',reduced_motion='reduce',viewport={'width':450,'height':820})
                page=ctx.new_page();page.add_init_script(PROBE)
                requests=[]
                page.on('request',lambda req:requests.append(req.url))
                page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=html))
                if entry=='share-3d':
                    build=Path(sdk).resolve()
                    def local_sdk(route):
                        name=unquote(urlsplit(route.request.url).path)[5:]
                        file=(build/name).resolve()
                        if not file.is_relative_to(build) or not file.is_file():return route.fulfill(status=404)
                        route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
                    page.route('**/sdk/**',local_sdk)
                if entry in ('map','marker'):
                    page.goto(origin+'/preview/globe?lang=zh&view=text')
                    map_origin=page.url
                    map_trigger=page.locator('[data-origin-site=DG-01]' if entry=='marker' else '#sites button[data-site=DG-01]')
                    map_trigger.click()
                    page.locator('#selection [data-gate]').click();page.locator('#sample-enter').click()
                else:
                    # An invitation does not join a room when the visitor chooses solo.
                    page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang='+language+'&room=huazang-preview')
                if entry=='share-3d':
                    page.locator('#enable').click()
                    expect(page.locator('#globe canvas').first).to_be_visible(timeout=25000)
                before=page.url
                trigger=page.locator(button)
                if entry=='share-3d':trigger.press('Enter')
                else:trigger.click()
                heading=page.locator('#shared-practice h3')
                expect(heading).to_be_focused()
                controls=page.locator('#shared-practice')
                controls.get_by_role('textbox').fill('local development only')
                controls.get_by_role('button',name='开始个人静坐' if language=='zh' else 'Start private practice').click()
                if entry=='share-3d':
                    page.locator('#flat').click();expect(controls.get_by_role('textbox')).to_have_value('local development only')
                    expect(controls.get_by_role('button',name='暂停个人静坐')).to_be_enabled()
                quiet=controls.get_by_role('button',name='安静退出并返回入口' if language=='zh' else 'Leave quietly and return')
                out=os.environ.get('DG_SOCIAL01_EVIDENCE')
                if out:
                    dest=Path(out);dest.mkdir(exist_ok=True,parents=True)
                    controls.screenshot(path=str(dest/(entry+'.png')))
                quiet.click();expect(controls).to_be_hidden()
                if entry in ('map','marker'):
                    expect(map_trigger).to_be_focused()
                    self.assertEqual(map_origin,page.url)
                    map_trigger.click()
                    page.locator('#selection [data-gate]').click();page.locator('#sample-enter').click()
                else:
                    expect(trigger).to_be_focused(timeout=25000);self.assertEqual(before,page.url)
                    if entry=='share-3d':expect(page.locator('#globe canvas').first).to_be_visible()
                if entry=='share-3d':trigger.press('Enter')
                else:trigger.click()
                expect(controls.get_by_role('textbox')).to_have_value('')
                expect(controls.get_by_role('button',name='开始个人静坐' if language=='zh' else 'Start private practice')).to_be_enabled()
                quiet.click()
                forbidden=[urlsplit(r).path for r in requests if '/room' in urlsplit(r).path or '/account' in urlsplit(r).path or 'globe-dashboard' in r]
                self.assertEqual(forbidden,[])
                media=page.evaluate('soloProbe')
                self.assertEqual(set(media.values()),{0})
                self.assertEqual(ctx.cookies(),[])
                evidence.append(dict(entry=entry,language=language,restoredOriginalUrl=page.url==(map_origin if entry in ('map','marker') else before),focusReturned=True,
                                     freshPrivatePanel=True,roomAndAccountRequests=len(forbidden),media=media))
                ctx.close()
            result={'chromium':browser.version,'presence':'anonymous local map HTML fixture with recovered client','entries':evidence}
            if out:(Path(out)/'result.json').write_text(json.dumps(result,indent=2)+'\n')
            print(json.dumps(result),flush=True);browser.close()


if __name__=='__main__':unittest.main()
