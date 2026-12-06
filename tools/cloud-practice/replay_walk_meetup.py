"""Three local browser sessions and accepted partners navigating the public schematic path."""
import json
import os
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
                # Observe the original viewer in the local fixture without replacing Cesium SDK methods.
                html=html.replace('let viewer=null,', "Object.defineProperty(window,'meetEntities',{get:()=>viewer?.entities});let viewer=null,",1)
            shell.write_text(html)
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)]+([sdk] if sdk else []),stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browsers=[];pages=[];pairs=[];maps=[];meet=[]
                def activate(control):
                    page=control.page
                    page.bring_to_front()
                    self.assertEqual(page.evaluate('document.visibilityState'),'visible')
                    expect(control).to_be_visible(timeout=15000)
                    expect(control).to_be_enabled(timeout=15000)
                    control.press('Enter')

                for i,name in enumerate(('Visitor A','Visitor B','Visitor C')):
                    browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                    browsers.append(browser)
                    page=browser.new_page(viewport={'width':390 if i else 1024,'height':844},has_touch=i==1,reduced_motion='reduce');pages.append(page)
                    page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang=en')
                    page.locator('#room-name').fill(name);activate(page.locator('#room-join'))
                    pairs.append(page.locator('[data-walk-pair]'));maps.append(page.locator('[data-courtyards]'));meet.append(page.locator('[data-walk-meetup]'))
                    expect(pairs[-1]).to_be_visible(timeout=18000);expect(meet[-1]).to_be_hidden()
                a,b,c=pages;pa,pb,_=pairs;ra,rb,_=maps;ma,mb,mc=meet
                if sdk:
                    activate(a.locator('#enable'))
                    expect(a.locator('#globe canvas').first).to_be_visible(timeout=30000)
                    a.wait_for_function("window.meetEntities && !meetEntities.getById('sample-walk-companion')")
                activate(ra.locator('[data-zone=hall]'));activate(rb.locator('[data-zone=tea]'))
                a.bring_to_front();pa.get_by_role('combobox').select_option(label='Visitor B');activate(pa.get_by_role('button',name='Invite to pair'))
                expect(ma).to_be_hidden();expect(mb).to_be_hidden();activate(pb.get_by_role('button',name='Accept invitation'))
                self.assertEqual([page.evaluate('document.visibilityState') for page in pages],['visible']*3)
                expect(pa.get_by_role('status')).to_contain_text('pairing accepted',timeout=30000)
                expect(ma).to_have_attribute('data-partner-zone','tea',timeout=30000);expect(mb).to_have_attribute('data-partner-zone','hall');expect(mc).to_be_hidden()
                if sdk:a.wait_for_function("!!meetEntities.getById('sample-walk-companion')")
                activate(ma.get_by_role('button',name='Follow the public path to Forecourt'));expect(ra).to_have_attribute('data-zone','court')
                activate(ma.get_by_role('button',name='Follow the public path to Tea garden'));expect(ra).to_have_attribute('data-zone','tea')
                activate(rb.locator('[data-zone=hall]'));expect(ma).to_have_attribute('data-partner-zone','hall')
                activate(rb.get_by_role('button',name='Low quality · text route'))
                activate(mb.get_by_role('button',name='Meet at the public forecourt'));activate(ma.get_by_role('button',name='Meet at the public forecourt'))
                for route in (ra,rb):expect(route).to_have_attribute('data-zone','court')
                # No heartbeat renews consent implicitly. Wait for actual server expiry and explicitly refresh.
                expect(ma).to_have_attribute('data-partner-zone','',timeout=70000);expect(mb).to_have_attribute('data-partner-zone','',timeout=70000)
                if sdk:a.wait_for_function("!meetEntities.getById('sample-walk-companion')")
                activate(mb.get_by_role('button',name='Refresh my zone for one minute'));expect(ma).to_have_attribute('data-partner-zone','court')
                activate(b.locator('#room-leave'));expect(ma).to_be_hidden();expect(mc).to_be_hidden()
                self.assertIsNone(ma.get_attribute('data-partner-zone'))
                if sdk:a.wait_for_function("!meetEntities.getById('sample-walk-companion')")
                print(json.dumps(dict(chromium=browser.version,foregroundBrowserProcesses=3,privateBeforeConsent=True,thirdPartyNoMarkers=True,locatingRoute=['hall','court','tea'],replacementOnZoneChange=True,meetingPoint='schematic public forecourt',serverMarkerExpirySeconds=60,manualRefresh=True,clearedOnLeave=True,textMode=True,cesiumMarkerLifecycle=bool(sdk))))
                for client in browsers:client.close()
if __name__=='__main__':unittest.main()
