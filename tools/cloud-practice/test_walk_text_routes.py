"""Development browser checks for all eleven route-note entries and named-stop returns."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
IDS=['DG-52','DG-23','DG-61','DG-71','DG-01','DG-57','DG-59','DG-24','DG-30','DG-25','DG-28']
WALKS={'DG-01','DG-23','DG-24','DG-25','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71','DG-28'}


class TextRouteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,
            stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
        cls.addClassCleanup(server.wait);cls.addClassCleanup(server.terminate);cls.addClassCleanup(server.stdout.close)
        url=urlsplit(json.loads(server.stdout.readline())['preview'])
        cls.base=f'{url.scheme}://{url.netloc}'
        driver=sync_playwright().start();cls.addClassCleanup(driver.stop)
        cls.browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        cls.addClassCleanup(cls.browser.close)

    def test_nalanda_component_evidence_and_named_source_returns_without_scripts(self):
        parts=['plan','platform','threshold','facade','height','roof','furniture']
        for lang in ['zh','en']:
            context=self.browser.new_context(java_script_enabled=False,viewport={'width':390,'height':844})
            try:
                page=context.new_page()
                remote=[]
                page.on('request',lambda request:remote.append(request.url) if not request.url.startswith(self.base) else None)
                page.goto(self.base+'/monastery/earth?lang='+lang+'&q=DG-28&region=asia&view=text')
                page.locator('#DG-28 [data-site-archive]').click()
                page.locator('a[href$="/campus?lang='+lang+'&view=text&q=DG-28&region=asia#components"]').click()
                expect(page.locator('#components h2')).to_be_in_viewport()
                for group in ['temple-3','m9']:
                    rows=page.locator('#components-'+group+' article')
                    self.assertEqual([row.get_attribute('data-component') for row in rows.all()],parts)
                    for row in rows.all():
                        expect(row.locator('strong')).to_be_visible()
                        for p in row.locator('p').all():
                            self.assertTrue(p.inner_text().strip())
                expect(page.locator('#component-temple-3-facade')).to_contain_text('第五次重建' if lang=='zh' else 'fifth rebuilding')
                expect(page.locator('#component-m9-platform')).to_contain_text('M8')
                cited=page.locator('#components article:has(a[data-component-source=unesco-nalanda-nomination])')
                self.assertEqual([row.get_attribute('id') for row in cited.all()],[
                    'component-temple-3-plan','component-temple-3-platform','component-m9-plan',
                    'component-m9-threshold','component-m9-facade','component-m9-furniture'])
                expect(page.locator('#component-temple-3-platform')).to_contain_text('04vi')
                expect(page.locator('#component-m9-plan')).to_contain_text('九世纪' if lang=='zh' else 'ninth century')
                expect(page.locator('#components')).to_contain_text('CC BY-SA 3.0 IGO')
                expect(page.locator('#components img')).to_have_count(0)
                expect(page.locator('#components article[data-component=plan] a[data-component-source=vmis-nalanda-labelled-plan]')).to_have_count(3)
                for index,group in [(1,'temple-3'),(2,'m9'),(3,'m9'),(4,'m9'),(5,'temple-14')]:
                    page.goto(self.base+'/monastery/earth/sites/DG-28/route-notes?lang='+lang+'&area=campus&region=asia&stop='+str(index))
                    title=page.locator('#route-observation').inner_text()
                    page.locator('[data-component-notes]').click()
                    self.assertEqual(urlsplit(page.url).fragment,'components-'+group)
                    page.locator('#components-'+group+' [data-component-return]').click()
                    expect(page.locator('#route-observation')).to_have_text(title)
                    self.assertIn('region=asia',page.url)
                self.assertEqual(remote,[])
            finally:context.close()

    def test_each_public_entry_without_scripts_or_webgl(self):
        for broken_gl in [False,True]:
            context=self.browser.new_context(java_script_enabled=broken_gl,viewport={'width':390,'height':800})
            try:
                if broken_gl:
                    context.add_init_script("""const native=HTMLCanvasElement.prototype.getContext;
                      HTMLCanvasElement.prototype.getContext=function(name,...args){
                        return name.includes('webgl') ? null : native.call(this,name,...args);
                      };""")
                page=context.new_page()
                for id_ in IDS:
                    with self.subTest(site=id_,broken_gl=broken_gl):
                        page.goto(self.base+'/monastery/earth?lang=en&q='+id_)
                        page.locator('#'+id_+' a[data-site-primary]').click()
                        if id_ == 'DG-28':
                            self.assertEqual(urlsplit(page.url).path, '/monastery/earth/sites/DG-28/campus')
                        if id_ in WALKS and broken_gl:
                            page.locator('#campus-start').click()
                            expect(page.locator('#campus-status')).to_contain_text('3D is unavailable')
                        elif id_ in WALKS:
                            expect(page.locator('#campus-start')).to_be_hidden()
                        page.locator('#route-text-link').click()
                        self.assertIn('/'+id_+'/route-notes',page.url)
                        expect(page.get_by_role('heading',level=1)).to_be_visible()
                        target=page.locator('ol a').last
                        title=target.inner_text()
                        target.click()
                        expect(page.locator('#route-observation')).to_have_text(title)
                        expect(page.locator('#route-sources a').first).to_be_visible()
                        page.locator('a[data-return-stop]').click()
                        anchor=urlsplit(page.url).fragment
                        self.assertTrue(anchor.startswith(('route-','stop-')),page.url)
                        expect(page.locator('#'+anchor)).to_contain_text(title)
            finally:
                context.close()

    def test_delayed_walk_geometry_retry_and_text_at_each_original_stop(self):
        paths=[('DG-01','foothill'),('DG-01','mid-slope'),('DG-01','summit'),
               ('DG-23','intro-walk'),('DG-61','walk'),('DG-28','campus')]
        for id_,area in paths:
            for lang in ['en','zh']:
                with self.subTest(site=id_,area=area,lang=lang):
                    page=self.browser.new_page(viewport={'width':700,'height':600})
                    try:
                        path='/monastery/earth/sites/'+id_
                        page.goto(self.base+path+'/route-notes?area='+area+'&stop=2&lang='+lang+'&region=asia')
                        stop_title=page.locator('#route-observation').inner_text()
                        walk=page.locator('[data-return-stop]').get_attribute('href')
                        pending=[]
                        def request():
                            for _ in range(100):
                                if pending:return pending.pop(0)
                                page.wait_for_timeout(20)
                            self.fail('Geometry request did not arrive')
                        page.route('**/walk.js*' if id_=='DG-28' else '**/first-walk.js*',
                                   lambda route:pending.append(route))
                        page.goto(self.base+walk,wait_until='commit')
                        state=page.locator('[data-resource=walk-geometry]')
                        expect(state).to_contain_text('ground model' if lang=='en' else '地面模型')
                        expect(page.locator('#campus-start')).to_be_hidden()
                        request().abort()
                        expect(state.get_by_role('button')).to_be_visible()
                        state.get_by_role('button').click()
                        request().continue_()
                        page.locator('#campus-start').click()
                        expect(page.locator('#campus-canvas')).to_have_attribute('data-stop',urlsplit(walk).fragment.removeprefix('stop-'))
                        expect(state).to_have_count(0)
                        expect(page.locator('script[src*="walkAttempt"]')).to_have_count(0)
                        # Timeout without abandoning the held transfer; finish it after the retry.
                        page.reload(wait_until='commit')
                        expect(state).to_contain_text('ground model' if lang=='en' else '地面模型')
                        delayed=request()
                        page.clock.install()
                        # Native timer was installed before the clock. Only the following retry uses virtual time.
                        delayed.abort()
                        state.get_by_role('button').click()
                        delayed=request()
                        page.evaluate('''document.querySelector('script[src*="walkAttempt"]').addEventListener(
                          'load',()=>{document.body.dataset.staleWalkArrived='true';},{once:true})''')
                        page.clock.fast_forward(15001)
                        expect(state).to_contain_text('still unavailable' if lang=='en' else '仍不可用')
                        expect(page.locator('script[src*="walkAttempt"]')).to_have_count(0)
                        delayed.continue_()
                        expect(page.locator('body')).to_have_attribute('data-stale-walk-arrived','true')
                        expect(page.locator('#campus-start')).to_be_hidden()
                        state.get_by_role('link').click()
                        expect(page.locator('#route-observation')).to_have_text(stop_title)
                        self.assertIn('region=asia',page.url)
                        page.locator('[data-return-stop]').click(no_wait_after=True)
                        expect(page.locator('#'+urlsplit(walk).fragment)).to_be_visible()
                        request().continue_()
                    finally:
                        page.close()

    def test_first_stop_remains_available_during_failure_and_after_recovery(self):
        routes = [
            ('/monastery/earth/sites/DG-28/campus', 'walk.js', 'temple-3'),
            ('/monastery/earth/sites/DG-01', 'first-walk.js', 'visit-0'),
        ]
        for path, asset, first in routes:
            for lang in ['zh', 'en']:
                for failure in ['no-context', 'slow-geometry', 'context-lost']:
                    with self.subTest(path=path, lang=lang, failure=failure):
                        page = self.browser.new_page(viewport={'width':390, 'height':844})
                        try:
                            held = []
                            pattern = '**/' + asset + '*'
                            if failure == 'slow-geometry':
                                page.route(pattern, lambda route: held.append(route))
                            if failure == 'no-context':
                                page.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
                                  HTMLCanvasElement.prototype.getContext = function(type, ...options) {
                                    if (type === 'webgl' && !location.hash) return null;
                                    return get.call(this, type, ...options);
                                  };""")
                            page.goto(self.base + path + '?lang=' + lang, wait_until='commit')
                            start = page.locator('#campus-start')
                            notes = page.locator('#route-text-link')
                            canvas = page.locator('#campus-canvas')
                            if failure == 'slow-geometry':
                                panel = page.locator('[data-resource=walk-geometry]')
                                expect(panel).to_be_visible()
                                expect(start).to_be_hidden()
                                notes = panel.get_by_role('link')
                            else:
                                start.click()
                                if failure == 'context-lost':
                                    expect(canvas).to_be_focused()
                                    canvas.evaluate("""c => {
                                      window.loseGL = c.getContext('webgl').getExtension('WEBGL_lose_context');
                                      window.loseGL.loseContext();
                                    }""")
                                expect(notes).to_be_focused()
                                expect(start).to_have_text('Retry 3D walk' if lang == 'en' else '重试三维步行')
                            notes.click()
                            expect(page.locator('html')).to_have_attribute('lang', 'en' if lang == 'en' else 'zh-CN')
                            expect(page.locator('ol a').first).to_have_attribute('aria-current','step')
                            self.assertEqual(page.locator('#route-observation').inner_text(),
                                             page.locator('ol a').first.inner_text())
                            if failure == 'slow-geometry':
                                self.assertTrue(held)
                                for request in held:
                                    request.abort()
                                page.unroute(pattern)
                            page.locator('[data-return-stop]').click()
                            start.click()
                            expect(canvas).to_have_attribute('data-stop', first)
                            self.assertIn('lang=' + lang, page.url)
                            if failure == 'context-lost':
                                # Recover a live context at the first stop without a page navigation.
                                canvas.evaluate("""c => {
                                  window.loseGL = c.getContext('webgl').getExtension('WEBGL_lose_context');
                                  window.loseGL.loseContext();
                                }""")
                                expect(notes).to_be_focused()
                                page.evaluate('window.loseGL.restoreContext()')
                                expect(start).to_have_text('Resume 3D walk' if lang == 'en' else '继续三维步行')
                                start.click()
                                expect(canvas).to_have_attribute('data-stop', first)
                                expect(canvas).to_be_visible()
                                expect(page.locator('#campus-status')).not_to_contain_text(
                                    '3D is unavailable' if lang == 'en' else '三维暂不可用')
                        finally:
                            page.close()

    def test_read_after_context_loss_restores_walked_pose(self):
        uniforms = """c=>{
          const gl=c.getContext('webgl'),program=gl.getParameter(gl.CURRENT_PROGRAM);
          const read=name=>gl.getUniform(program,gl.getUniformLocation(program,name));
          return [...read('camera'),read('pitch'),read('eye')];
        }"""
        for site in ['DG-01','DG-28/campus']:
            with self.subTest(site=site):
                page=self.browser.new_page()
                try:
                    page.goto(self.base+'/monastery/earth/sites/'+site+'?lang=en')
                    page.locator('#campus-start').click()
                    canvas=page.locator('#campus-canvas')
                    page.keyboard.down('w')
                    try:
                        expect(canvas).not_to_have_attribute('data-z','12.00')
                    finally:
                        page.keyboard.up('w')
                    before=canvas.evaluate("c=>{const pose=("+uniforms+")(c);"+
                        "c.getContext('webgl').getExtension('WEBGL_lose_context').loseContext();return pose}")
                    notes=page.locator('#route-text-link')
                    expect(notes).to_be_focused()
                    notes.click()
                    page.locator('[data-return-stop]').click()
                    expect(canvas).to_be_focused()
                    self.assertEqual(canvas.evaluate(uniforms),before)
                finally:
                    page.close()

    def test_four_walks_resume_at_the_authored_stop_after_text(self):
        page=self.browser.new_page()
        self.addCleanup(page.close)
        for id_ in WALKS:
            with self.subTest(site=id_):
                page.goto(self.base+'/monastery/earth/sites/'+id_+'?lang=en')
                if id_=='DG-28':page.get_by_role('link',name='Enter the ancient Nalanda campus').click()
                page.locator('#route-text-link').click()
                target=page.locator('ol a').last
                target.click()
                page.locator('a[data-return-stop]').click()
                anchor=urlsplit(page.url).fragment
                page.locator('#campus-start').click()
                expect(page.locator('#campus-canvas')).to_have_attribute('data-stop',anchor.removeprefix('stop-'))
                expect(page.locator('#'+anchor)).to_have_attribute('aria-current','location')
                page.locator('#route-text-link').click()
                expect(page.locator('ol a').last).to_have_attribute('aria-current','step')


    def test_emei_schematic_gate_allows_a_continuous_walk_through_its_opening(self):
        page=self.browser.new_page(viewport={'width':600,'height':480})
        self.addCleanup(page.close)
        page.goto(self.base+'/monastery/earth/sites/DG-01/route-notes?lang=en&area=summit&stop=2')
        page.locator('a[data-return-stop]').click()
        self.assertIn('point=huazang',page.url)
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_have_attribute('data-stop','visit-1')
        page.keyboard.down('ArrowUp')
        try:
            deadline=time.monotonic()+9
            while time.monotonic()<deadline and float(canvas.get_attribute('data-z'))> -8.7:
                page.wait_for_timeout(50)
            self.assertLess(float(canvas.get_attribute('data-z')),-8.6)
        finally:
            page.keyboard.up('ArrowUp')


if __name__=='__main__':unittest.main()
