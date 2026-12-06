"""Replay the mounted Nalanda walk with native WebGL disabled and on a lost network."""
import json
import shutil
import unittest
from playwright.sync_api import expect, sync_playwright
from compare_walk_startup import preview
from test_first_visit import ROOT


class WalkDegradation(unittest.TestCase):
    def test_offline_stop_and_keyboard_retry(self):
        with preview(ROOT) as origin, sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
            try:
                for name,width,touch,lang in [('desktop',1024,False,'en'),('touch',390,True,'zh')]:
                    with self.subTest(profile=name):
                        context=browser.new_context(viewport={'width':width,'height':850},
                            has_touch=touch,is_mobile=touch,reduced_motion='reduce')
                        try:
                            page=context.new_page()
                            url=origin+'/monastery/earth/sites/DG-28/campus?lang='+lang+'#stop-m9-court'
                            retryRequests=[]
                            def request(route):
                                retryRequests.append(route.request.url)
                                if len(retryRequests)==1:route.abort()
                                else:route.continue_()
                            page.route('**/walk.js*',request)
                            page.goto(url,wait_until='domcontentloaded')
                            panel=page.locator('[data-resource=walk-geometry]')
                            retry=panel.get_by_role('button')
                            expect(retry).to_be_visible()
                            context.set_offline(True)
                            panelLink=panel.get_by_role('link')
                            expect(panelLink).to_have_attribute('href','#stop-m9-court')
                            docRequests=[]
                            page.on('request',lambda r:docRequests.append(r.url) if r.is_navigation_request() else None)
                            panelLink.tap() if touch else panelLink.press('Enter')
                            expect(page.locator('#stop-m9-court')).to_be_focused()
                            self.assertEqual(docRequests,[])
                            context.set_offline(False)
                            expect(panelLink).not_to_have_attribute('href','#stop-m9-court')
                            retry.press('Enter')
                            start=page.locator('#campus-start')
                            expect(start).to_be_focused()
                            expect(panel).to_have_count(0)
                            self.assertEqual(len(retryRequests),2)
                            self.assertFalse(page.evaluate("Boolean(document.createElement('canvas').getContext('webgl'))"))
                            context.set_offline(True)
                            local=page.locator('#walk-offline-stop')
                            expect(local).to_be_visible()
                            start.tap() if touch else start.press('Enter')
                            expect(page.locator('#campus-canvas')).to_be_hidden()
                            expect(local).to_be_focused()
                            local.tap() if touch else local.press('Enter')
                            expect(page.locator('#stop-m9-court')).to_be_focused()
                            self.assertEqual(docRequests,[])
                            context.set_offline(False)
                            expect(local).to_be_hidden()
                            note=page.locator('#route-text-link')
                            note.press('Enter');expect(page.locator('#route-observation')).to_be_visible()
                            self.assertIn('stop=2',page.url)
                            page.locator('[data-return-stop]').press('Enter')
                            self.assertTrue(page.url.endswith('#stop-m9-court'))
                            print(json.dumps({'profile':name,'lang':lang,'nativeWebGL':False,'reducedMotion':True,
                                'offlineDocumentRequests':0,'stop':'m9-court','geometryAttempts':2,
                                'afterRetryFocus':'campus-start','readingStop':2}),flush=True)
                        finally:context.close()
            finally:browser.close()


if __name__=='__main__':unittest.main()
