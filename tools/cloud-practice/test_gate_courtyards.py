"""Five consecutive gate crossings and zone jumps on two Chromium viewport profiles."""
import json
import os
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit,unquote
import shutil
import subprocess
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class CourtyardWalkTest(unittest.TestCase):
    def test_repeated_crossings(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],env={**os.environ,'PORT':'0','HOST':'127.0.0.1'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        origin=json.loads(proc.stdout.readline())['preview'].rstrip('/')
        fixture=directory.DirectoryHistoryTest().gate_shell()
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            evidence=[]
            for touch,lang,size in [(False,'en',{'width':1280,'height':800}),(True,'zh',{'width':390,'height':844})]:
                page=browser.new_page(viewport=size,has_touch=touch)
                page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=fixture))
                page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang='+lang)
                route=page.locator('[data-courtyards]');canvas=route.locator('canvas')
                act=lambda control:control.tap() if touch else control.press('Enter')
                def select(zone):
                    button=route.locator('button[data-zone='+zone+']');act(button)
                    expect(route).to_have_attribute('data-zone',zone);expect(button).to_have_attribute('aria-pressed','true')
                expect(route).to_have_attribute('data-zone','gate')
                for i in range(5):
                    act(page.locator('#sample-enter'));expect(route).to_have_attribute('data-zone','court')
                    select('hall');select('tea');select('court');select('gate')
                    expect(page.locator('#sample-exit')).to_be_disabled()
                    self.assertIn('stop=outside',page.url)
                select('tea');self.assertIn('stop=inside',page.url)
                evidence_dir=os.environ.get('DG_COURTYARD_EVIDENCE')
                if evidence_dir:
                    dest=Path(evidence_dir);dest.mkdir(parents=True,exist_ok=True)
                    route.screenshot(path=str(dest/('touch.png' if touch else 'desktop.png')))
                if touch:act(route.get_by_role('button',name='低画质 · 文字步道'))
                else:act(route.get_by_role('button',name='Low quality · text route'))
                expect(canvas).to_be_hidden();expect(page.locator('[data-particle-gate] canvas')).to_be_hidden()
                select('hall');select('gate');expect(route.get_by_role('status')).to_contain_text('山门' if touch else 'Gate')
                evidence.append(dict(viewport=size,input='touch' if touch else 'keyboard',rounds=5,jumpAcrossGate=True,lowQualityAllZones=True))
                page.close()
            sdk=os.environ.get('DG_PARTICLE_CESIUM');rendered=False
            if sdk:
                build=Path(sdk).resolve();page=browser.new_page(viewport={'width':1000,'height':800})
                shell=fixture.replace('"samples":','"cesiumScript":"/sdk/Cesium.js","cesiumBase":"/sdk/","samples":')
                shell=shell.replace('<p id="count">','<style>#globe{width:200px;height:140px}</style><p id="count">').replace('<div id="enable"></div>','<button id="enable">3D</button>')
                page.route('**/preview/globe?*',lambda route:route.fulfill(content_type='text/html',body=shell))
                def serve(route):
                    file=(build/unquote(urlsplit(route.request.url).path)[5:]).resolve()
                    if not file.is_relative_to(build) or not file.is_file():return route.fulfill(status=404)
                    if file.name=='Cesium.js':
                        probe=";const realAdd=Cesium.EntityCollection.prototype.add;Cesium.EntityCollection.prototype.add=function(...args){const row=realAdd.apply(this,args);if(String(row.id).startsWith('sample-walk-'))window.walkEntities=this;return row};"
                        return route.fulfill(content_type='text/javascript',body=file.read_text()+probe)
                    route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
                page.route('**/sdk/**',serve)
                page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang=en')
                page.locator('#enable').click();route=page.locator('[data-courtyards]')
                expect(page.locator('#globe canvas').first).to_be_visible(timeout=25000)
                route.locator('[data-zone=hall]').click();expect(route).to_have_attribute('data-zone','hall')
                self.assertEqual(page.evaluate("walkEntities.values.filter(e=>e.id.startsWith('sample-walk-')&&e.box).length"),4)
                position="JSON.stringify(walkEntities.getById('sample-walk-visitor').position.getValue(Cesium.JulianDate.now()))"
                before=page.evaluate(position);route.locator('[data-zone=tea]').click();self.assertNotEqual(page.evaluate(position),before)
                route.get_by_role('button',name='View this zone in 3D').click()
                page.locator('#sample-return').click()
                page.wait_for_function("!walkEntities.values.some(e=>e.id.startsWith('sample-walk-'))")
                page.locator('#selection [data-gate]').click();route.locator('[data-zone=tea]').click()
                route.get_by_role('button',name='Low quality · text route').click();expect(page.locator('#globe')).to_be_hidden()
                expect(route).to_have_attribute('data-zone','tea');rendered=True;page.close()
            print(json.dumps(dict(cesiumFourBlocksAndMovingMarker=rendered,chromium=browser.version,fixture='owned globe client with four-zone blockout, synthetic gate shell',profiles=evidence)))
            browser.close()
if __name__=='__main__':unittest.main()
