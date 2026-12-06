"""Walk the public entry using the recovered map client and a synthetic map host."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory

ROOT=Path(__file__).resolve().parents[2]


class FirstVisitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,
            stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
        cls.addClassCleanup(server.wait)
        cls.addClassCleanup(server.terminate)
        cls.addClassCleanup(server.stdout.close)
        url=urlsplit(json.loads(server.stdout.readline())['preview'])
        cls.base=f'{url.scheme}://{url.netloc}'
        driver=sync_playwright().start();cls.addClassCleanup(driver.stop)
        cls.browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        cls.addClassCleanup(cls.browser.close)

    def test_first_camera_and_actual_movement_tutorial(self):
        for site,fragment,width,heading,landmark in [
                ('DG-28/campus','',900,-1,'Temple 3'),
                ('DG-28/campus','',390,-1,'Temple 3'),
                ('DG-01','&point=baoguo#first-walk',900,1,'gold sign'),
                ('DG-01','&point=baoguo#first-walk',390,1,'gold sign')]:
            with self.subTest(site=site,width=width):
                touch=width<500
                context=self.browser.new_context(viewport={'width':width,'height':850},is_mobile=touch,has_touch=touch)
                try:
                    page=context.new_page()
                    page.goto(self.base+'/monastery/earth/sites/'+site+'?lang=en'+fragment)
                    start=page.locator('#campus-start')
                    if touch:start.tap()
                    else:start.press('Enter')
                    canvas=page.locator('#campus-canvas')
                    cue=page.locator('#walk-landmark');step=page.locator('#walk-step')
                    tutorial=page.locator('#walk-tutorial')
                    expect(cue).to_contain_text(landmark)
                    expect(cue).to_be_in_viewport()
                    self.assertGreater(float(canvas.get_attribute('data-yaw'))*heading,.02)
                    capture=os.environ.get('FIRST_CAMERA_CAPTURE')
                    if capture:
                        target=Path(capture);target.mkdir(exist_ok=True,parents=True)
                        place='emei' if site=='DG-01' else 'nalanda'
                        device='mobile' if touch else 'desktop'
                        page.screenshot(path=str(target/(place+'-'+device+'.png')))
                    page.locator('#walk-skip').click()
                    expect(tutorial).to_be_hidden()
                    page.locator('#walk-help').click()
                    expect(step).to_contain_text('Move forward')
                    # A turn alone or DOM click on a direction does not teach forward movement.
                    page.locator('[data-action=forward]').evaluate('b=>b.click()')
                    page.keyboard.press('e')
                    expect(step).to_contain_text('Move forward')
                    session=context.new_cdp_session(page) if touch else None
                    def press(action,key):
                        if not touch:
                            canvas.focus();page.keyboard.down(key);return
                        button=page.locator('[data-action='+action+']');button.scroll_into_view_if_needed()
                        r=button.bounding_box()
                        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}]})
                    def release(key):
                        if touch:session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                        else:page.keyboard.up(key)
                    z=float(canvas.get_attribute('data-z'))
                    press('forward','w')
                    try:expect(step).to_contain_text('Turn:')
                    finally:release('w')
                    self.assertLess(float(canvas.get_attribute('data-z')),z-.1)
                    yaw=float(canvas.get_attribute('data-yaw'))
                    press('turn-right','e')
                    try:
                        expect(step).to_contain_text('Stop:')
                        self.assertGreater(float(canvas.get_attribute('data-yaw')),yaw+.05)
                        expect(tutorial).to_be_visible()
                    finally:release('e')
                    expect(tutorial).to_be_hidden()
                    expect(page.locator('#walk-help')).to_have_attribute('aria-expanded','false')
                    page.locator('#walk-help').click()
                    expect(step).to_contain_text('Move forward')
                finally:context.close()

    def test_camera_motion_choice_follows_cached_history(self):
        browser=self.browser.browser_type.launch(executable_path=shutil.which('chromium'),
            ignore_default_args=['--disable-back-forward-cache'],
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        self.addCleanup(browser.close)
        page=browser.new_page(reduced_motion='no-preference')
        choice=page.locator('#walk-camera-motion')
        page.goto(self.base+'/monastery/earth/sites/DG-28/campus?lang=en')
        page.locator('#campus-start').click()
        choice.check()
        page.evaluate('window.originalCampusDocument=true')
        page.goto(self.base+'/monastery/earth/sites/DG-01?lang=en')
        page.locator('#campus-start').click()
        expect(choice).to_be_checked()
        choice.uncheck()
        page.go_back(wait_until='commit')
        expect(choice).to_be_visible()
        self.assertTrue(page.evaluate('window.originalCampusDocument===true'))
        expect(choice).not_to_be_checked()

    def test_hidden_and_idle_campus_and_first_visit_draws(self):
        for path in ['DG-28/campus','DG-23']:
            with self.subTest(path=path):
                page=self.browser.new_page()
                try:
                    page.add_init_script(path=ROOT/'tools/cloud-practice/scene_lifecycle.js')
                    page.goto(self.base+'/monastery/earth/sites/'+path)
                    page.locator('#campus-start').click()
                    page.wait_for_timeout(130)
                    draws=page.evaluate('sceneProbe.draws')
                    self.assertGreater(draws,0)
                    page.wait_for_timeout(160)
                    self.assertEqual(draws,page.evaluate('sceneProbe.draws'))
                    page.keyboard.down('w')
                    page.wait_for_timeout(100)
                    page.evaluate('sceneProbe.visibility(true)')
                    old=page.locator('canvas').get_attribute('data-z')
                    draws=page.evaluate('sceneProbe.draws')
                    page.evaluate("dispatchEvent(new Event('resize'))")
                    page.wait_for_timeout(200)
                    self.assertEqual(draws,page.evaluate('sceneProbe.draws'))
                    page.keyboard.up('w')
                    page.evaluate('sceneProbe.visibility(false)')
                    page.wait_for_function('old => sceneProbe.draws > old',arg=draws)
                    self.assertEqual(old,page.locator('canvas').get_attribute('data-z'))
                    page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));dispatchEvent(new Event('resize'))")
                    draws=page.evaluate('sceneProbe.draws')
                    page.wait_for_timeout(170)
                    self.assertEqual(draws,page.evaluate('sceneProbe.draws'))
                    page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
                    page.wait_for_function('old => sceneProbe.draws > old',arg=draws)
                finally:page.close()

    def test_emei_observations_match_the_selected_map_area(self):
        page=self.browser.new_page()
        self.addCleanup(page.close)
        for point,title in [('baoguo','林缘望山'),('wannian','林道转弯处'),('huazang','山脊眺望处')]:
            page.goto(self.base+'/monastery/earth/sites/DG-01?lang=zh&point='+point+'#first-walk')
            page.locator('#campus-start').click()
            expect(page.locator('#campus-status')).to_contain_text(title)
            page.locator('#visit-note').click()
            expect(page.locator('#observation-title')).to_have_text(title)
            self.assertIn('point='+point,page.url)

    def test_map_to_walk_and_back(self):
        ids=['DG-23','DG-01','DG-61']
        shell=directory.DirectoryHistoryTest.map_shell({'sites':[
            {'id':id,'name':id,'position':{'longitude':41*i,'latitude':10*i}} for i,id in enumerate(ids)],'samples':[]})
        for id,width,first in zip(ids,[320,390,950],['Hillside path','Mountain view from the forest edge','Field pause']):
            with self.subTest(id=id,width=width):
                touch=width<500
                context=self.browser.new_context(viewport={'width':width,'height':820},has_touch=touch,is_mobile=touch)
                try:
                    page=context.new_page()
                    page.set_default_timeout(7000)
                    page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
                    page.goto(self.base+'/preview/globe?site='+id+'&lang=en')
                    def activate(locator):
                        if touch:locator.tap()
                        else:locator.press('Enter')
                    activate(page.locator('#selection [data-site-primary]'))
                    if id=='DG-01':
                        activate(page.locator('[data-area-entry=baoguo]'))
                    page.wait_for_url('**#first-walk')
                    activate(page.locator('#campus-start'))
                    canvas=page.locator('#campus-canvas')
                    expect(canvas).to_be_focused()
                    expect(page.locator('#campus-status')).to_contain_text(first)
                    self.assertIn('SwiftShader',canvas.evaluate("""c=>{const g=c.getContext('webgl');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"""))
                    expect(page.locator('#visit-distance')).to_have_text('0.0 / 207 model m' if id=='DG-23' else '0.0 / 16 scene units')
                    if os.environ.get('FIRST_VISIT_CAPTURE'):
                        capture=Path(os.environ['FIRST_VISIT_CAPTURE']);capture.mkdir(exist_ok=True,parents=True)
                        canvas.screenshot(path=str(capture/(id+'-'+str(width)+'.png')))
                    for control in page.locator('#campus-controls button:visible').all():
                        box=control.bounding_box();self.assertGreaterEqual(box['x'],0);self.assertLessEqual(box['x']+box['width'],width+.5)
                    def hold(action,key,axis,condition):
                        def wait_position():
                            deadline=time.monotonic()+10
                            while time.monotonic()<deadline:
                                if condition(float(canvas.get_attribute('data-'+axis))):return
                                page.wait_for_timeout(40)
                            self.fail('Movement stalled at '+str(canvas.get_attribute('data-'+axis)))
                        if touch:
                            btn=page.locator('[data-action='+action+']')
                            btn.scroll_into_view_if_needed()
                            rect=btn.bounding_box()
                            session=context.new_cdp_session(page)
                            session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':rect['x']+20,'y':rect['y']+20}]})
                            try:wait_position()
                            finally: session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});session.detach()
                        else:
                            canvas.focus();page.keyboard.down(key)
                            try:wait_position()
                            finally:page.keyboard.up(key)
                    if not touch:
                        canvas.focus();page.keyboard.down('s')
                        try:expect(page.locator('#campus-status')).to_contain_text('Scene boundary')
                        finally:page.keyboard.up('s')
                    hold('forward','w','z',lambda v:v<10.5)
                    hold('right','d','x',lambda v:v>2.15)
                    expect(page.locator('#campus-status')).to_contain_text('Off the path')
                    activate(page.locator('#visit-face'))
                    self.assertGreater(abs(float(canvas.get_attribute('data-yaw'))),.3)
                    activate(page.locator('#visit-return'))
                    expect(canvas).to_have_attribute('data-x','0.00')
                    expect(canvas).to_have_attribute('data-z','6.00')
                    expect(page.locator('#campus-status')).to_contain_text('Next')
                    activate(page.locator('#visit-pause'))
                    expect(page.locator('#campus-status')).to_contain_text('Paused')
                    canvas.focus();page.keyboard.down('w');page.wait_for_timeout(180);page.keyboard.up('w')
                    expect(canvas).to_have_attribute('data-z','6.00')
                    activate(page.locator('#visit-next'))
                    expect(page.locator('#visit-distance')).to_have_text('207.0 / 207 model m' if id=='DG-23' else '16.0 / 16 scene units')
                    activate(page.locator('#visit-face'))
                    self.assertAlmostEqual(abs(float(canvas.get_attribute('data-yaw'))),3.14,places=2)
                    activate(page.locator('#visit-prev'))
                    expect(page.locator('#visit-distance')).to_have_text('6.0 / 207 model m' if id=='DG-23' else '6.0 / 16 scene units')
                    activate(page.locator('#visit-pause'))
                    hold('back','s','z',lambda v:v>7.5)
                    activate(page.locator('#visit-note'))
                    expect(page.locator('#observation-title')).to_have_text(first)
                    activate(page.locator('[data-map-return]'))
                    expect(page.locator('#sites [aria-current]')).to_have_attribute('data-site',id)
                finally:context.close()


if __name__=='__main__':
    unittest.main()
