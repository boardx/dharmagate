"""Exercise real walking/notes entry points and the recovered map client on a loopback host."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

ROOT=Path(__file__).resolve().parents[2]
POSE="c=>['x','z','yaw','pitch'].map(k=>Number(c.dataset[k]))"


class WalkReturnTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
            env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
        cls.addClassCleanup(server.wait);cls.addClassCleanup(server.terminate);cls.addClassCleanup(server.stdout.close)
        url=urlsplit(json.loads(server.stdout.readline())['preview']);cls.base='http://'+url.netloc
        driver=sync_playwright().start();cls.addClassCleanup(driver.stop)
        cls.browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        cls.addClassCleanup(cls.browser.close)

    def prepare(self,id_,api=True):
        page=self.browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
        self.addCleanup(page.close)
        page.set_default_timeout(6000)
        if not api:page.add_init_script("Object.defineProperty(window,'navigation',{value:undefined})")
        shell=directory.DirectoryHistoryTest.map_shell({'sites':[{'id':id_,'name':id_,'position':{'longitude':5,'latitude':20}}],'samples':[]})
        page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
        path='/monastery/earth/sites/'+id_+('/campus' if id_=='DG-28' else '')
        page.goto(self.base+path+'?lang=en&from=map'+('&point=baoguo' if id_=='DG-01' else ''))
        page.locator('#campus-start').tap()
        canvas=page.locator('#campus-canvas')
        page.keyboard.down('w');page.keyboard.down('e');page.wait_for_timeout(320);page.keyboard.up('e')
        return page,canvas

    def restored(self,page,canvas,saved):
        expect(canvas).to_be_visible()
        expect(canvas).to_be_focused()
        self.assertEqual(canvas.evaluate(POSE),saved)
        self.assertFalse(page.evaluate("Boolean(history.state?.walkReading||window.navigation?.currentEntry?.getState()?.walkReading)"))
        page.keyboard.down('w');page.wait_for_timeout(180);page.keyboard.up('w')
        self.assertEqual(canvas.evaluate(POSE),saved)
        page.keyboard.down('w');page.wait_for_timeout(210);page.keyboard.up('w')
        self.assertNotEqual(canvas.evaluate(POSE)[:2],saved[:2])

    def test_notes_return_named_and_browser_back(self):
        for site,api,other in [('DG-28',True,False),('DG-01',True,False),('DG-01',False,False),('DG-28',True,True)]:
            with self.subTest(site=site,api=api,other=other):
                page,canvas=self.prepare(site,api)
                # Read the pose in the same task as following the real link, with W still held.
                with page.expect_navigation():
                    saved=page.locator('#route-text-link').evaluate("a=>{const c=document.querySelector('canvas');const p=("+POSE+")(c);a.click();return p}")
                expect(page.locator('#route-observation')).to_be_visible()
                self.assertEqual(page.locator('script').count(),0)
                if other:
                    page.locator('ol a').last.click();page.locator('[data-return-stop]').click()
                    expect(canvas).to_be_hidden()
                    page.locator('#campus-start').click()
                    expect(canvas).to_have_attribute('data-stop','temple-14')
                    self.assertNotEqual(canvas.evaluate(POSE),saved)
                else:
                    if api:
                        page.locator('[data-return-stop]').click()
                    else:page.go_back()
                    self.restored(page,canvas,saved)
                    print(json.dumps({'reference':'notes','site':site,'navigation_api':api,'pose_before_and_after':saved}),flush=True)

    def test_map_edits_and_observation_return(self):
        for site in ['DG-28','DG-01']:
            with self.subTest(site=site):
                page,canvas=self.prepare(site)
                with page.expect_navigation():
                    saved=page.locator('[data-map-return]').evaluate("a=>{const p=("+POSE+")(document.querySelector('canvas'));a.click();return p}")
                search=page.locator('#search')
                search.tap();page.keyboard.insert_text('walk W');page.keyboard.press('ArrowUp')
                session=page.context.new_cdp_session(page)
                session.send('Input.imeSetComposition',{'text':'峨眉','selectionStart':2,'selectionEnd':2})
                session.send('Input.insertText',{'text':'峨眉'})
                session.detach()
                expect(search).to_have_value('峨眉walk W')
                page.locator('[data-previous-walk]').click()
                self.restored(page,canvas,saved)
                print(json.dumps({'reference':'map','site':site,'pose_before_and_after':saved}),flush=True)
                if site=='DG-01':
                    with page.expect_navigation():
                        saved=page.locator('#visit-note').evaluate("a=>{const p=("+POSE+")(document.querySelector('canvas'));a.click();return p}")
                    expect(page.locator('#observation-title')).to_be_visible()
                    page.locator('[data-previous-walk]').click()
                    self.assertEqual(canvas.evaluate(POSE),saved)
                    expect(canvas).to_be_focused()

    def test_direct_stop_free_guided_and_map_return(self):
        records=[]
        for site,point,selected,previous in [('DG-01','baoguo','visit-1','visit-0'),
            ('DG-01','wannian','visit-1','visit-0'),('DG-01','huazang','visit-1','visit-0'),
            ('DG-52',None,'visit-1','visit-0'),('DG-23',None,'visit-1','visit-0'),
            ('DG-61',None,'visit-1','visit-0'),('DG-71',None,'visit-1','visit-0'),
            ('DG-28',None,'cell','gallery')]:
            with self.subTest(site=site,point=point):
                context=self.browser.new_context(viewport={'width':390,'height':844},has_touch=True)
                self.addCleanup(context.close)
                context.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).hostname=='127.0.0.1' else r.abort())
                page=context.new_page()
                sample={'id':'DG-01','name':'峨眉','label':'峨眉','sources':[],'gate':{},
                    'anchor':{'latitude':0,'longitude':0},'defaultPoint':'huazang',
                    'childPoints':[{'id':p,'label':p,'description':p,'anchor':{'longitude':i,'latitude':i}}
                        for i,p in enumerate(['baoguo','wannian','huazang'])]}
                shell=directory.DirectoryHistoryTest.map_shell({'sites':[{'id':site,'name':site,
                    'position':{'longitude':5,'latitude':20}}],'samples':[sample] if point else []})
                page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
                page.goto(self.base+'/preview/globe?lang=en&site='+site)
                if point:page.locator('[data-point="'+point+'"]').click()
                group=page.locator('[data-direct-stops]')
                group.locator('summary').click()
                direct=group.locator('a[href$="#stop-'+selected+'"]')
                name=direct.inner_text()
                direct.click()
                canvas=page.locator('#campus-canvas')
                states=[]
                def check(step,mode,stop):
                    expect(canvas).to_have_attribute('data-walk-mode',mode)
                    expect(canvas).to_have_attribute('data-stop',stop)
                    row=page.locator('#stop-'+stop+'[aria-current="location"]')
                    expect(row).to_have_count(1)
                    states.append({'step':step,'mode':mode,'stop':stop,'name':row.locator('strong,a').first.inner_text(),
                        'pose':canvas.evaluate(POSE)})
                check('direct','map',selected)
                self.assertEqual(states[-1]['name'],name)
                page.locator('#walk-guide').tap()
                check('guide-at-arrival','guide',selected)
                self.assertEqual(states[-1]['pose'],states[0]['pose'])
                page.locator('#visit-prev').tap()
                check('previous','guide',previous)
                page.locator('#walk-free').tap()
                check('free-at-stop','free',previous)
                page.locator('#visit-next').tap()
                check('next','guide',selected)
                canvas.focus();page.keyboard.down('KeyA')
                try:expect(canvas).to_have_attribute('data-walk-mode','free')
                finally:page.keyboard.up('KeyA')
                canvas.blur()
                check('manual-strafe','free',selected)
                page.locator('[data-map-return]').click()
                expect(page.locator('#sites [aria-current]')).to_have_attribute('data-site',site)
                if point:expect(page.locator('[data-point="'+point+'"]')).to_have_attribute('aria-pressed','true')
                page.go_back()
                check('browser-back','free',selected)
                self.assertEqual(states[-1]['pose'],states[-2]['pose'])
                page.locator('#visit-prev').click()
                check('guide-after-back','guide',previous)
                pad=page.locator('#touch-look')
                pad.scroll_into_view_if_needed()
                box=pad.bounding_box()
                finger={'id':1,'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
                cdp=context.new_cdp_session(page)
                cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[finger]})
                finger['x']+=18
                cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[finger]})
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                cdp.detach()
                check('touch-look','free',previous)
                self.assertGreater(abs(states[-1]['pose'][2]-states[-2]['pose'][2]),.05)
                if site=='DG-28':
                    # Leave Temple 14 to the south. This path coordinate has no named stop.
                    page.locator('#visit-next').click()
                    page.locator('#visit-next').click()
                    check('guide-to-last','guide','temple-14')
                    canvas.focus()
                    page.keyboard.down('s')
                    try:expect(canvas).to_have_attribute('data-stop','path')
                    finally:page.keyboard.up('s')
                    canvas.blur()
                    pose=canvas.evaluate(POSE)
                    expect(page.locator('#visit-next')).to_be_disabled()
                    page.locator('[data-map-return]').click()
                    expect(page.locator('#sites [aria-current]')).to_have_attribute('data-site',site)
                    page.locator('[data-previous-walk]').click()
                    expect(canvas).to_have_attribute('data-stop','path')
                    expect(canvas).to_have_attribute('data-walk-mode','free')
                    expect(page.locator('#visit-next')).to_be_disabled()
                    self.assertEqual(canvas.evaluate(POSE),pose)
                    states.append({'step':'continue-between-stops','mode':'free','stop':'path','pose':pose})
                    page.locator('#visit-prev').click()
                    check('previous-from-path','guide','temple-14')
                records.append({'site':site,'point':point,'states':states})
                context.close()
        print(json.dumps({'item':'EARTH-22.08','scope':'loopback Chromium / SwiftShader; recovered map client in a local host fixture; local application walk routes',
            'routes':records},ensure_ascii=False),flush=True)

    def test_emei_map_while_two_fingers_are_held(self):
        page,canvas=self.prepare('DG-01');page.keyboard.up('w')
        session=page.context.new_cdp_session(page)
        page.locator('#walk-touch').scroll_into_view_if_needed()
        pts=[]
        for i,name in enumerate(['walk','look'],1):
            box=page.locator('#touch-'+name).bounding_box()
            pts.append({'id':i,'x':box['x']+box['width']/2,'y':box['y']+box['height']/2})
        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts})
        pts[0]['y']-=30;pts[1]['x']+=22;pts[1]['y']-=12
        session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts})
        page.wait_for_timeout(220)
        with page.expect_navigation():
            saved=page.locator('[data-map-return]').evaluate("a=>{const p=("+POSE+")(document.querySelector('canvas'));a.click();return p}")
        session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});session.detach()
        page.locator('[data-previous-walk]').click()
        expect(canvas).to_be_focused()
        expect(page.locator('#walk-touch [data-held]')).to_have_count(0)
        page.wait_for_timeout(220)
        self.assertEqual(canvas.evaluate(POSE),saved)
        print(json.dumps({'reference':'map-two-fingers','pose_before_and_after':saved}),flush=True)

    def test_campus_plan_while_two_fingers_are_held(self):
        page,canvas=self.prepare('DG-28');page.keyboard.up('w')
        session=page.context.new_cdp_session(page)
        pads=page.locator('#walk-touch');pads.scroll_into_view_if_needed()
        pts=[]
        for id_,selector in enumerate(['#touch-walk','#touch-look'],1):
            b=page.locator(selector).bounding_box()
            pts.append({'id':id_,'x':b['x']+b['width']/2,'y':b['y']+b['height']/2})
        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts})
        pts[0]['y']-=30;pts[1]['x']+=20;pts[1]['y']-=10
        session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts})
        page.wait_for_timeout(220)
        saved=page.locator('[href="#plan"]').evaluate("a=>{const p=("+POSE+")(document.querySelector('canvas'));a.click();return p}")
        expect(page.locator('[data-walk-continue]')).to_be_focused()
        pts[0]['y']-=5;pts[1]['x']+=15
        session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts})
        expect(page.locator('[data-held]')).to_have_count(0)
        self.assertEqual(canvas.evaluate(POSE),saved)
        page.locator('[data-walk-continue]').press('Enter')
        expect(canvas).to_be_focused()
        session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts})
        session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});session.detach()
        self.assertEqual(canvas.evaluate(POSE),saved)


if __name__=='__main__':unittest.main()
