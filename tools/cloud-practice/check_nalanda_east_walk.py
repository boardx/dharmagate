"""Walk the continuous south/east branch through all three observations using real input."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_nalanda_four_destinations import CampusJourney
from check_walk_motion import ROOT


def check_reading(browser,ctx,href,stop,lang):
    opposite='en' if lang=='zh' else 'zh'
    static=browser.new_page(java_script_enabled=False)
    try:
        static.goto(href)
        title=static.locator('#route-observation').inner_text()
        static.locator('[data-component-notes]').click()
        assert urlsplit(static.url).fragment=='components-'+stop
        group=static.locator('#components-'+stop)
        sources=group.locator('[data-component-source]').evaluate_all("els=>els.map(a=>a.dataset.componentSource)")
        assert sources,stop
        evidence=group.locator('[data-component]').all_inner_texts()
        assert len(evidence)==2 and all(evidence)
        static.get_by_role('link',name='English' if opposite=='en' else '中文',exact=True).click()
        assert urlsplit(static.url).fragment=='components-'+stop
        static.locator('#components-'+stop+' [data-component-return]').click()
        assert static.locator('html').get_attribute('lang').startswith(opposite)
        restore=static.locator('[data-return-stop]').evaluate('a=>a.href')
        assert 'destination=east' in restore and urlsplit(restore).fragment=='stop-'+stop
        static.locator('[data-return-stop]').click()
        assert static.locator('#stop-'+stop).is_visible()
    finally:static.close()
    page=ctx.new_page()
    try:
        page.goto(restore)
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_have_attribute('data-stop',stop)
        assert canvas.get_attribute('data-east-route') is not None
        pose=canvas.evaluate("c=>[Number(c.dataset.x),Number(c.dataset.z)]")
        return {'observation':title,'sources':sources,'components':evidence,'translatedReturn':urlsplit(restore).query,
                'renderedStop':stop,'renderedPose':pose}
    finally:page.close()


def run(ctx,origin,touch,lang):
    course=CampusJourney(ctx,origin,touch,lang,'[data-east-walk]')
    canvas=course.canvas
    assert course.pose()[1]==12
    visited=[]
    crossing=[]
    for axis,value,stop in [
            ('z',10.65,None),('x',17.78,None),('z',7.42,'m5-east'),('z',7.02,None),('x',16.0,None),('x',17.78,None),
            ('z',.35,None),('x',14.57,'east-t2'),('x',18.55,'east-sarai')]:
        course.to(axis,value)
        print(lang,axis,value,course.pose()[:2],flush=True)
        if axis=='x' and len(visited)==1 and 6.9<course.pose()[1]<7.2:
            crossing.append(course.pose()[:2])
        if stop:
            expect(canvas).to_have_attribute('data-stop',stop)
            observe=course.page.locator('#stop-'+stop)
            expect(observe).to_have_attribute('aria-current','location')
            building=observe.get_attribute('data-building-id')
            assert course.page.locator('#campus-current-building').get_attribute('href')=='#nalanda-building-'+building
            href=observe.locator('[data-stop-notes]').evaluate('el=>el.href')
            response=ctx.request.get(href)
            assert response.ok and building in response.text()
            visited.append({'stop':stop,'building':building,'x':course.pose()[0],'z':course.pose()[1],'notes':urlsplit(href).query})
            visited[-1]['reading']=check_reading(ctx.browser,ctx,href,stop,lang)
            course.page.bring_to_front()
            print(lang,stop,visited[-1]['reading']['renderedPose'],flush=True)
    assert len(crossing)==2 and crossing[0][0]<16.3 and crossing[1][0]>17.5,crossing
    return {'m5DoorCrossing':crossing,'input':'Chromium touch emulation' if touch else 'desktop keyboard','entry':'DG-28 campus at south entrance','visited':visited}


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                result=[]
                for touch,lang in [(False,'en'),(True,'zh')]:
                    ctx=browser.new_context(viewport={'width':390 if touch else 980,'height':844},has_touch=touch,is_mobile=touch,reduced_motion='reduce')
                    try:result.append(run(ctx,origin,touch,lang))
                    finally:ctx.close()
                browser.close()
                Path(sys.argv[1]).write_text(json.dumps(result,indent=2)+'\n')
        finally:server.terminate()
