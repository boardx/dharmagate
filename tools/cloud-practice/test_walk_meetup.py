"""Three local browser sessions and accepted partners navigating the public schematic path."""
import json
import os
import mimetypes
from urllib.parse import unquote,urlsplit
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class Meetup(unittest.TestCase):
    def test_public_path(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        with tempfile.TemporaryDirectory() as folder:
            shell=Path(folder)/'map.html';html=directory.DirectoryHistoryTest().gate_shell()
            sdk=os.environ.get('DG_PARTICLE_CESIUM')
            if sdk:
                html=html.replace('"samples":','"cesiumScript":"/sdk/Cesium.js","cesiumBase":"/sdk/","samples":').replace('<p id="count">','<style>#globe{width:180px;height:140px}</style><p id="count">').replace('<div id="enable"></div>','<button id="enable">3D</button>')
            shell.write_text(html)
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader']);pages=[];pairs=[];maps=[];meet=[]
                for i,name in enumerate(('Visitor A','Visitor B','Visitor C')):
                    page=browser.new_page(viewport={'width':390 if i else 1024,'height':844},has_touch=i==1);pages.append(page)
                    page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    page.locator('#room-name').fill(name);page.locator('#room-join').click()
                    pairs.append(page.locator('[data-walk-pair]'));maps.append(page.locator('[data-courtyards]'));meet.append(page.locator('[data-walk-meetup]'))
                    expect(pairs[-1]).to_be_visible();expect(meet[-1]).to_be_hidden()
                a,b,c=pages;pa,pb,_=pairs;ra,rb,_=maps;ma,mb,mc=meet
                if sdk:
                    build=Path(sdk).resolve()
                    def serve(route):
                        file=(build/unquote(urlsplit(route.request.url).path)[5:]).resolve()
                        if not file.is_relative_to(build) or not file.is_file():return route.fulfill(status=404)
                        if file.name=='Cesium.js':
                            probe=";const oldAdd=Cesium.EntityCollection.prototype.add;Cesium.EntityCollection.prototype.add=function(...a){const item=oldAdd.apply(this,a);if(String(item.id).startsWith('sample-walk-'))window.meetEntities=this;return item};"
                            return route.fulfill(content_type='text/javascript',body=file.read_text()+probe)
                        route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
                    a.route('**/sdk/**',serve);a.locator('#enable').click();expect(a.locator('#globe canvas').first).to_be_visible(timeout=25000)
                    a.wait_for_function("window.meetEntities && !meetEntities.getById('sample-walk-companion')")
                pa.get_by_role('combobox').select_option(label='Visitor B');pa.get_by_role('button',name='Invite to pair').click()
                ra.locator('[data-zone=hall]').click();rb.locator('[data-zone=tea]').click()
                expect(ma).to_be_hidden();expect(mb).to_be_hidden();pb.get_by_role('button',name='Accept invitation').click()
                expect(ma).to_have_attribute('data-partner-zone','tea');expect(mb).to_have_attribute('data-partner-zone','hall');expect(mc).to_be_hidden()
                if sdk:a.wait_for_function("!!meetEntities.getById('sample-walk-companion')")
                ma.get_by_role('button',name='Follow the public path to Forecourt').click();expect(ra).to_have_attribute('data-zone','court')
                ma.get_by_role('button',name='Follow the public path to Tea garden').click();expect(ra).to_have_attribute('data-zone','tea')
                rb.locator('[data-zone=hall]').click();expect(ma).to_have_attribute('data-partner-zone','hall')
                rb.get_by_role('button',name='Low quality · text route').click()
                mb.get_by_role('button',name='Meet at the public forecourt').click();ma.get_by_role('button',name='Meet at the public forecourt').click()
                for route in (ra,rb):expect(route).to_have_attribute('data-zone','court')
                # No heartbeat renews consent implicitly. Wait for actual server expiry and explicitly refresh.
                expect(ma).to_have_attribute('data-partner-zone','',timeout=70000);expect(mb).to_have_attribute('data-partner-zone','',timeout=70000)
                if sdk:a.wait_for_function("!meetEntities.getById('sample-walk-companion')")
                mb.get_by_role('button',name='Refresh my zone for one minute').click();expect(ma).to_have_attribute('data-partner-zone','court')
                b.locator('#room-leave').click();expect(ma).to_be_hidden();expect(mc).to_be_hidden()
                self.assertIsNone(ma.get_attribute('data-partner-zone'))
                if sdk:a.wait_for_function("!meetEntities.getById('sample-walk-companion')")
                print(json.dumps(dict(chromium=browser.version,authenticatedLocalBrowsers=3,privateBeforeConsent=True,thirdPartyNoMarkers=True,locatingRoute=['hall','court','tea'],replacementOnZoneChange=True,meetingPoint='schematic public forecourt',serverMarkerExpirySeconds=60,manualRefresh=True,clearedOnLeave=True,textMode=True,cesiumMarkerLifecycle=bool(sdk))))
                browser.close()
if __name__=='__main__':unittest.main()
