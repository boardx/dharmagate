"""Keyboard and touch-sized particle gate development replay, plus real browser frames."""
import base64
import mimetypes
from urllib.parse import urlsplit,unquote
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from PIL import Image
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class ParticleGateTest(unittest.TestCase):
    def test_gate(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],env={**os.environ,'PORT':'0','HOST':'127.0.0.1'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        origin=json.loads(proc.stdout.readline())['preview'].rstrip('/')
        fixture=directory.DirectoryHistoryTest().gate_shell()
        with sync_playwright() as driver,tempfile.TemporaryDirectory() as tmp:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
            page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=fixture))
            evidence=os.environ.get('DG_PARTICLE_GATE_VIDEO');cast=[]
            if evidence:
                session=page.context.new_cdp_session(page)
                def frame(event):
                    session.send('Page.screencastFrameAck',{'sessionId':event['sessionId']})
                    file=Path(tmp)/('record-%06d.jpg'%len(cast))
                    file.write_bytes(base64.b64decode(event['data']))
                    cast.append((file,event['metadata']['timestamp']))
                session.on('Page.screencastFrame',frame)
                session.send('Page.startScreencast',{'format':'jpeg','quality':82,'maxWidth':390,'maxHeight':844})
            page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang=en')
            gate=page.locator('[data-particle-gate]');canvas=gate.locator('canvas')
            expect(gate).to_have_attribute('data-stage','far');canvas.scroll_into_view_if_needed()
            frames=Path(tmp);counter=0
            def capture(count):
                nonlocal counter
                for _ in range(count):
                    canvas.screenshot(path=frames/f'{counter:03}.png');counter+=1
            capture(5);gate.get_by_role('button',name='Approach the gate').press('Enter')
            expect(gate).to_have_attribute('data-stage','near');capture(5)
            gate.get_by_role('button',name='Static mode').press('Space');expect(gate).to_have_attribute('data-motion','static')
            first=canvas.screenshot();page.wait_for_timeout(230);self.assertEqual(first,canvas.screenshot())
            page.locator('#sample-enter').press('Enter');expect(gate).to_have_attribute('data-stage','crossed');capture(5)
            page.locator('#sample-exit').press('Enter');expect(gate).to_have_attribute('data-stage','far')
            gate.get_by_role('button',name='Static mode').press('Enter')
            page.emulate_media(reduced_motion='reduce');expect(gate).to_have_attribute('data-motion','static')
            expect(gate.get_by_role('button',name='System reduced motion')).to_be_disabled()
            page.set_viewport_size({'width':320,'height':568})
            self.assertLessEqual(canvas.bounding_box()['x']+canvas.bounding_box()['width'],320)
            image=lambda i:Image.open(frames/f'{i:03}.png').convert('RGB')
            self.assertNotEqual(image(0).tobytes(),image(4).tobytes())
            self.assertNotEqual(image(4).tobytes(),image(7).tobytes())
            self.assertNotEqual(image(7).tobytes(),image(12).tobytes())
            self.assertEqual(image(12).tobytes(),image(14).tobytes())
            if evidence:
                session.send('Page.stopScreencast')
                self.assertGreater(len(cast),5)
                self.assertGreater(cast[-1][1]-cast[0][1],1)
                timeline=Path(tmp)/'frames.txt'
                timeline.write_text(''.join("file '%s'\nduration %.6f\n"%(file.name,max(.01,after-timestamp)) for (file,timestamp),(_,after) in zip(cast,cast[1:]))+"file '%s'\n"%cast[-1][0].name)
                subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-safe','0','-i',str(timeline),'-vf','scale=390:844:force_original_aspect_ratio=decrease,pad=390:844:(ow-iw)/2:(oh-ih)/2','-pix_fmt','yuv420p',evidence],check=True)
            sdk=os.environ.get('DG_PARTICLE_CESIUM')
            flights=None
            if sdk:
                build=Path(sdk).resolve()
                sample=fixture.replace('"samples":','"cesiumScript":"/sdk/Cesium.js","cesiumBase":"/sdk/","samples":')
                sample=sample.replace('<p id="count">','<style>#globe{width:180px;height:140px}</style><p id="count">').replace('<div id="enable"></div>','<button id="enable">3D</button>')
                page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=sample))
                def serve(route):
                    name=unquote(urlsplit(route.request.url).path)[5:]
                    file=(build/name).resolve()
                    if not file.is_relative_to(build) or not file.is_file():return route.fulfill(status=404)
                    if name=='Cesium.js':
                        probe=";window.gateFlights=0;const originalFlight=Cesium.Camera.prototype.flyTo;Cesium.Camera.prototype.flyTo=function(...args){window.gateFlights++;return originalFlight.apply(this,args)};"
                        return route.fulfill(content_type='text/javascript',body=file.read_text()+probe)
                    route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
                page.route('**/sdk/**',serve)
                page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang=en')
                page.locator('#enable').click();expect(page.locator('#globe canvas').first).to_be_visible(timeout=25000)
                gate.get_by_role('button',name='Approach the gate').click();page.locator('#sample-enter').click()
                self.assertEqual(page.evaluate('gateFlights'),0)
                gate.get_by_role('button',name='Point the 3D camera at the gate').click()
                flights=page.evaluate('gateFlights');self.assertEqual(flights,1)
            print(json.dumps(dict(chromium=browser.version,stages=['far','near','crossed'],touchViewport='390x844',narrowViewport='320x568',manualStatic=True,systemReducedMotion=True,keyboard=True,canvasFrames=counter,screencastFrames=len(cast),explicit3DCameraFlights=flights)))
            browser.close()
if __name__=='__main__':unittest.main()
