"""Map selection, sourced approach, original gate, voluntary meditation and return."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory


class GoldenFlow(unittest.TestCase):
    def test_golden_summit(self):
        reference=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {huazangMapReference as r} from './apps/web/src/earth/huazang-guide.mjs';console.log(JSON.stringify(r))"],text=True))
        pin={k:reference[k] for k in ['latitude','longitude']}
        data={'sites':[{'id':'DG-01','name':'峨眉山','position':{'latitude':29.5705,'longitude':103.44044}}],
          'cesiumScript':'/sdk/Cesium.js','cesiumBase':'/sdk/','samples':[{'id':'DG-01','name':'峨眉山','sources':[],
            'label':'原创示意','anchor':pin,'gate':{},'defaultPoint':'huazang','childPoints':[{'id':'huazang',
             'label':'金顶华藏寺','description':'寺院片区参考点','anchor':pin,'sources':[{'url':reference['source']}]}]}]}
        shell=directory.DirectoryHistoryTest.map_shell(data).replace('<div id="globe">','<div style="height:230px;width:330px" id="globe">')
        shell=shell.replace('<div id="enable"></div>','<button id="enable">3D</button>').replace('<div id="sample-practice"></div>','<a id="sample-practice"></a>')
        # Read actual Cesium camera position on demand; no navigation goes through the probe.
        shell=shell.replace('viewer.resize?.();','viewer.resize?.();window.summitCamera=()=>viewer.camera.positionCartographic.clone();')
        out=Path(os.environ['DG_SUMMIT_OUT']);out.mkdir(exist_ok=True,parents=True)
        with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
            file=Path(tmp)/'map.html';file.write_text(shell)
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],str(file),os.environ['DG_SOCIAL02_CESIUM']],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            evidence=[]
            for lang,three in [('en',True),('zh',False)]:
                page=browser.new_page(has_touch=not three,viewport={'width':720 if three else 390,'height':750},reduced_motion='reduce')
                sockets=[];page.on('websocket',lambda socket:sockets.append(socket.url))
                page.goto(origin+'/preview/globe?lang='+lang)
                if three:
                    page.locator('#enable').click();expect(page.locator('#globe canvas').first).to_be_visible(timeout=45000)
                def enter_gate():
                    page.locator('#sites button[data-site=DG-01]').click()
                    page.locator('[data-point=huazang]').click()
                    page.locator('#selection [data-gate]').press('Enter')
                    expect(page.locator('#sample-title')).to_be_focused()
                enter_gate()
                if three:
                    import math
                    camera=page.evaluate('summitCamera()')
                    self.assertAlmostEqual(math.degrees(camera['latitude']),pin['latitude'],places=4)
                    self.assertAlmostEqual(math.degrees(camera['longitude']),pin['longitude'],places=4)
                # Skip immediately without entering a room or starting practice, then make a deliberate visit.
                page.locator('#sample-return').press('Enter')
                expect(page.locator('#sites button[data-site=DG-01]')).to_be_focused()
                enter_gate()
                gate=page.locator('[data-particle-gate]')
                expect(gate).to_have_attribute('data-stage','far')
                gate.get_by_role('button',name='Approach the gate' if three else '靠近看看').click()
                expect(gate).to_have_attribute('data-stage','near')
                page.locator('#sample-enter').press('Enter')
                expect(gate).to_have_attribute('data-stage','crossed')
                expect(page.locator('#sample-exit')).to_be_focused()
                page.locator('#sample-exit').press('Enter')
                expect(page.locator('#sample-enter')).to_be_focused()
                page.locator('#sample-enter').press('Enter')
                entry=page.locator('#sample-practice')
                expect(entry).to_have_text('Open optional private meditation' if three else '打开自愿个人静坐')
                entry.press('Enter') if three else entry.tap()
                practice=page.locator('#shared-practice')
                start=practice.get_by_role('button',name='Start private practice' if three else '开始个人静坐')
                expect(start).to_be_enabled();start.click()
                expect(practice.get_by_role('button',name='Pause private practice' if three else '暂停个人静坐')).to_be_enabled()
                practice.screenshot(path=out/(lang+'-meditation.png'))
                practice.get_by_role('button',name='Leave quietly and return' if three else '安静退出并返回入口').click()
                expect(practice).to_be_hidden()
                self.assertEqual(sockets,[])
                guide=page.goto(origin+'/monastery/earth/sites/DG-01/guide/huazang?lang='+lang)
                self.assertEqual(guide.status,200)
                expect(page.get_by_role('link',name='View the named map pin' if three else '查看具名地图点')).to_have_attribute('href',reference['marker'])
                evidence.append({'language':lang,'realCesium':three,'mapCameraRadians':camera if three else None,
                  'stages':['far','near','crossed','far','crossed'],'skippedAndReturned':True,'userStartedPrivatePractice':True,'roomSockets':len(sockets)})
                page.close()
            (out/'result.json').write_text(json.dumps({'pin':reference,'visits':evidence,'chromium':browser.version},indent=2));browser.close()

if __name__=='__main__':unittest.main()
