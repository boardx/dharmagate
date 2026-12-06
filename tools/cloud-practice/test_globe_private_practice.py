"""Exercise private practice through the recovered map, real Cesium and two room members."""
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from urllib.parse import unquote,urlsplit
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory


class PrivatePracticeTest(unittest.TestCase):
    def test_timer_note_and_mode_switch(self):
        sdk=os.environ.get('DG_SOCIAL02_CESIUM')
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not sdk or not ws:self.skipTest('local Cesium Build/Cesium and ws module required')
        build=Path(sdk).resolve()
        sample=directory.DirectoryHistoryTest().gate_shell()
        sample=sample.replace('"samples":','"cesiumScript":"/sdk/Cesium.js","cesiumBase":"/sdk/","samples":')
        vector='<svg id="flat-map-svg" viewBox="0 0 720 360"></svg>'
        sample=sample.replace(vector,'').replace('<div id="flat-map"></div>','<div id="flat-map">'+vector+'</div>')
        for control,label in [('enable','三维地图'),('flat','二维地图'),('single-player','单人静坐')]:
            sample=sample.replace('<div id="'+control+'"></div>','<button id="'+control+'">'+label+'</button>')
        sample=sample.replace('<p id="count">','<style>#globe{width:100%;height:360px}label{display:block}</style><p id="count">')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'globe.html';shell.write_text(sample)
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin'];url=origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=zh'
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                pages=[];messages=[];network=[]
                def sdk_asset(route):
                    name=unquote(urlsplit(route.request.url).path)[5:]
                    file=(build/name).resolve()
                    if not file.is_relative_to(build) or not file.is_file():return route.fulfill(status=404)
                    return route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
                for i in range(2):
                    p=browser.new_page(viewport={'width':690,'height':850});pages.append(p)
                    p.route('**/sdk/**',sdk_asset)
                    p.on('websocket',lambda s:s.on('framesent',lambda payload:messages.append(str(payload))))
                    p.on('request',lambda req:network.append((req.url,req.post_data or '')))
                    p.goto(url)
                    p.locator('#room-name').fill('甲' if i==0 else '乙');p.locator('#room-join').click()
                    expect(p.get_by_role('heading',name='个人静坐')).to_be_visible(timeout=20000)
                a,b=pages
                expect(b.locator('#room-peers li')).to_have_count(2)
                box=a.get_by_role('heading',name='个人静坐').locator('..')
                sentinel='private-development-note-72'
                note=box.get_by_role('textbox');note.fill(sentinel)
                expect(b.get_by_role('heading',name='个人静坐').locator('..').get_by_role('textbox')).to_have_value('')
                self.assertIsNone(a.evaluate('sessionStorage.getItem("dg-globe-private-note-v1")'))
                self.assertIsNone(a.evaluate('localStorage.getItem("dg-globe-private-note-v1")'))
                box.get_by_role('spinbutton').fill('2');box.get_by_role('checkbox').check()
                box.get_by_role('button',name='开始个人静坐').click()
                expect(box).to_contain_text('让呼吸保持自然')
                expect(box.locator('output')).not_to_have_text('2:00')
                a.evaluate('window.privatePanel=document.querySelector("#shared-practice section")')
                a.locator('#enable').click()
                expect(a.locator('#globe canvas').first).to_be_visible(timeout=25000)
                expect(a.locator('#flat-map')).to_be_hidden()
                sdk_version=a.evaluate('Cesium.VERSION')
                expect(note).to_have_value(sentinel)
                self.assertTrue(a.evaluate('privatePanel===document.querySelector("#shared-practice section")'))
                box.get_by_role('button',name='暂停个人静坐').click()
                paused=box.locator('output').inner_text()
                a.locator('#flat').click();expect(a.locator('#flat-map')).to_be_visible()
                expect(box.locator('output')).to_have_text(paused);expect(note).to_have_value(sentinel)
                box.get_by_role('button',name='继续个人静坐').click()
                expect(box.locator('output')).not_to_have_text(paused)
                box.get_by_role('button',name='结束本次静坐').click();expect(box).to_contain_text('准备静坐')
                self.assertNotIn(sentinel,str(network)+str(messages))
                self.assertNotIn(sentinel,a.evaluate('JSON.stringify([Object.entries(sessionStorage),Object.entries(localStorage)])'))
                modes=[json.loads(s).get('mode') for s in messages if json.loads(s).get('type')=='mode']
                self.assertIn('3d',modes);self.assertIn('2d',modes)
                box.get_by_role('button',name='清除笔记').click();expect(note).to_have_value('')
                note.fill(sentinel);a.evaluate("window.dispatchEvent(new Event('dg:session-changed'))");expect(note).to_have_value('')
                a.reload();a.locator('#single-player').click();expect(a.get_by_role('heading',name='个人静坐').locator('..').get_by_role('textbox')).to_have_value('')
                evidence={'actualCesiumWebGL':True,'modesSent':modes,'timerPreserved':True,'pausedDisplay':paused,'writtenGuidance':True,
                    'independentRoomVisitors':2,'noteTransmitted':False,'noteClearedOnIdentityChange':True,'noteSurvivedReload':False,
                    'chromium':browser.version,'sdk':sdk_version}
                dest=os.environ.get('DG_SOCIAL02_EVIDENCE')
                if dest:
                    path=Path(dest);path.mkdir(parents=True,exist_ok=True);a.locator('#shared-practice').screenshot(path=str(path/'private-practice.png'))
                    (path/'result.json').write_text(json.dumps(evidence,indent=2)+'\n')
                print(json.dumps(evidence),flush=True);browser.close()


if __name__=='__main__':unittest.main()
