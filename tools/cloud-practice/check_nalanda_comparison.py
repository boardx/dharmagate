"""Compare the plan and live model for all five observation stops on the public campus route."""
import json
import math
import os
import shutil
import subprocess
from urllib.parse import parse_qs,urlsplit

from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT


def exercise(browser,base,lang):
    mobile=lang=='zh'
    page=browser.new_page(viewport={'width':390 if mobile else 950,'height':844},is_mobile=mobile,has_touch=mobile)
    remote=[]
    def local_only(route):
        if urlsplit(route.request.url).hostname=='127.0.0.1':route.continue_()
        else:remote.append(route.request.url);route.abort()
    page.route('**/*',local_only)
    page.goto(base+'/monastery/earth?lang='+lang+'&q=DG-28')
    page.locator('#DG-28 [data-site-primary]').click()
    page.locator('#campus-start').click()
    canvas=page.locator('#campus-canvas')
    button=page.locator('#campus-compare')
    panel=page.locator('#campus-compare-panel')
    expect(button).to_be_disabled()
    def rendered():
        return canvas.evaluate('''c=>{
          const gl=c.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);
          const u=name=>gl.getUniform(p,gl.getUniformLocation(p,name));
          return {camera:[...u('camera')],pitch:u('pitch'),eye:u('eye'),stop:c.dataset.stop,mode:c.dataset.walkMode,
            visited:[...document.querySelectorAll('#campus-stops [data-visited=true]')].map(el=>el.id)};
        }''')
    records=[]
    for i,stop in enumerate(['temple-3','m9-court','gallery','cell','temple-14']):
        page.locator('#visit-next').click()
        expect(canvas).to_have_attribute('data-stop',stop)
        canvas.scroll_into_view_if_needed()
        box=canvas.bounding_box()
        x=box['x']+box['width']/2;y=box['y']+box['height']/2
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+22+3*i,y-12-i);page.mouse.up()
        expect(canvas).to_have_attribute('data-walk-mode','free')
        # Settle a genuine oblique view rather than testing only the default station camera.
        r=rendered()
        for _ in range(15):
            if abs(r['pitch'])>.04:break
            page.wait_for_timeout(16);r=rendered()
        assert abs(r['pitch'])>.04,r
        canvas.focus()
        page.keyboard.down('w')
        try:
            for _ in range(80):
                if math.dist(rendered()['camera'][:2],r['camera'][:2])>.025:break
                page.wait_for_timeout(20)
        finally:page.keyboard.up('w')
        canvas.blur()  # Release the walk controls before reading its last submitted camera.
        before=rendered()
        assert before['stop']==stop and math.dist(before['camera'][:2],r['camera'][:2])>.015,(stop,before,r)

        if mobile:button.tap()
        else:button.focus();page.keyboard.press('Enter')
        expect(panel).to_be_visible()
        expect(panel.locator('#campus-compare-close')).to_be_focused()
        note=panel.locator('[data-compare-stop]:visible')
        expect(note).to_have_attribute('data-compare-stop',stop)
        key=next(k for k,ids in {'fifth':['temple-3'],'ninth':['m9-court','gallery','cell'],'unknown':['temple-14']}.items() if stop in ids)
        phase=note.locator('[data-phase-evidence="'+key+'"]')
        expect(phase).to_be_visible()
        legend=panel.locator('[data-phase-legend] [data-phase-key="'+key+'"]').inner_text()
        assert phase.locator('p [data-phase-key]').inner_text()==legend
        assert panel.locator('polygon[data-phase-outline="'+key+'"]').count()>0
        phase.locator('summary').click()
        sourceIds=phase.locator('[data-phase-source]:visible').evaluate_all('es=>es.map(e=>[e.dataset.phaseSource,e.href])')
        assert {'india-gupta-site-3','asi-guide-nalanda','unesco-nalanda-nomination'}.issubset({k for k,u in sourceIds})
        assert '22' in phase.inner_text() and '50 × 50 × 20' in phase.inner_text()
        # The same static route note is usable with JavaScript disabled.
        paper=browser.new_page(java_script_enabled=False,viewport={'width':320,'height':780})
        paper.goto(page.locator('#route-text-link').evaluate('a=>a.href'))
        text_phase=paper.locator('[data-phase-evidence="'+key+'"]')
        text_phase.locator('summary').click()
        assert text_phase.inner_text()==phase.inner_text()
        assert text_phase.locator('[data-phase-source]').evaluate_all('es=>es.map(e=>[e.dataset.phaseSource,e.href])')==sourceIds
        assert paper.evaluate('document.documentElement.scrollWidth<=innerWidth')
        note_url=paper.url
        paper.locator('[data-component-notes]').click()
        group='m9' if stop in ['m9-court','gallery','cell'] else stop
        component=paper.locator('#components-'+group+':target')
        outline=component.locator('[data-component="plan"]')
        expect(outline).to_be_visible()
        plan_sources=outline.locator('[data-component-source]').evaluate_all('nodes=>nodes.map(a=>[a.dataset.componentSource,a.href])')
        assert any(source_id=='vmis-nalanda-labelled-plan' for source_id,_ in plan_sources)
        component.locator('[data-component-return]').click()
        assert urlsplit(paper.url).path==urlsplit(note_url).path
        assert parse_qs(urlsplit(paper.url).query)['stop']==[str(i+1)]
        paper.close()
        urls=panel.locator('a:visible').evaluate_all('els=>els.map(e=>e.href)')
        assert any('IMG_1629' in u for u in urls) and any('1502.pdf' in u for u in urls)
        assert len(note.locator('dd').all_text_contents())==2
        assert panel.evaluate('d=>d.scrollWidth<=d.clientWidth')
        arrow=panel.locator('#campus-compare-pose').evaluate('''g=>{
          const m=g.transform.baseVal.consolidate().matrix;return [m.e,m.f,Math.atan2(m.b,m.a)];
        }''')
        # Independent scene->plate check from the three published ties, valid across all five stations.
        cx,cz,yaw=before['camera']
        a=(cx+4.5)/12.15;b=(7-cz-6.1*a)/15
        assert abs(arrow[0]-(529-118*a-366*b))<.05 and abs(arrow[1]-(369-176*a-92*b))<.05
        da=math.sin(yaw)/12.15;db=(math.cos(yaw)-6.1*da)/15
        expected=math.atan2(-176*da-92*db,-118*da-366*db)
        assert abs(math.remainder(arrow[2]-expected,2*math.pi))<.001
        page.keyboard.down('w');page.keyboard.down('e');page.wait_for_timeout(110)
        page.keyboard.up('w');page.keyboard.up('e')
        assert rendered()==before
        if i%2:page.keyboard.press('Escape')
        elif mobile:panel.locator('#campus-compare-close').tap()
        else:panel.locator('#campus-compare-close').click()
        expect(panel).not_to_be_visible()
        expect(canvas).to_be_focused()
        after=rendered()
        assert after==before,(before,after)
        records.append({'station':stop,'before':before,'after':after,'platePixelAndHeadingRadians':arrow,
            'componentGroup':group,'outlineSources':plan_sources,'phaseKey':key,'phaseLegend':legend,'sharedTextAndModelSources':sourceIds,'sources':urls,'phaseAndScope':note_text(page,stop)})
    assert not remote,remote
    page.close()
    return records


def note_text(page,stop):
    return page.locator('[data-compare-stop="'+stop+'"] dd').all_text_contents()


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
            env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            base='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps({'item':'EARTH-23.08','additionalItem':'EARTH-24.07','route':'public local directory → DG-28 campus',
                    'runtime':'Chromium / SwiftShader; English desktop and Chinese simulated touch',
                    'observations':{lang:exercise(browser,base,lang) for lang in ['en','zh']}},ensure_ascii=False,indent=2))
                browser.close()
        finally:server.terminate()
