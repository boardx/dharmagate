"""Recover from blocked routes and tilted views in the two actual local walk scenes."""
import json
import os
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import Course, DT
from check_walk_motion import ROOT, frames


def snapshot(page):
    return page.locator('#campus-canvas').evaluate('''c=>({x:+c.dataset.x,z:+c.dataset.z,
      yaw:+c.dataset.yaw,pitch:+c.dataset.pitch,stop:c.dataset.stop})''')


def exercise(browser,base,site,lang):
    campus=site=='nalanda'
    path='DG-28/campus?lang='+lang if campus else 'DG-01?lang='+lang+'&point=baoguo#first-walk'
    course=Course(browser,base+path)
    try:
        page=course.page
        # From outside the building/landing the closest point as the crow flies is behind a wall/drop.
        if campus:
            course.to('z',-4.4);course.to('x',11)
            course.hit('outside north wall',['s'],'wall')
            expected,x,z='temple-14',0,-8.25
            face_target='cell'
        else:
            # Follow the narrow strip between the raised landing and the western ridges.
            course.to('z',8);course.to('x',-3.0);course.to('z',-6)
            course.hit('outside the raised trail',['d'],'ledge')
            expected,x,z='visit-0',0,6
            face_target='visit-1'
        blocked=snapshot(page)
        # Both actions are reachable via native keyboard navigation.
        back=page.locator('#visit-return')
        orient=page.locator('#visit-face')
        expect(back).to_be_visible();expect(orient).to_be_visible()
        back.focus();page.keyboard.press('Enter')
        expect(course.canvas).to_be_focused()
        actual=snapshot(page)
        assert actual['stop']==expected and abs(actual['x']-x)<.015 and abs(actual['z']-z)<.015
        row=page.locator('#stop-'+expected)
        expect(row).to_have_attribute('aria-current','location')
        title=(row.locator('strong') if campus else row.locator('a')).inner_text()
        next_row=page.locator('#stop-'+face_target)
        next_name=(next_row.locator('strong') if campus else next_row.locator('a')).inner_text()
        status=page.locator('#walk-recovery-status')
        expect(status).to_contain_text(title);expect(status).to_contain_text(next_name)
        arrived=status.inner_text()
        r=course.canvas.bounding_box();px=r['x']+r['width']/2;py=r['y']+r['height']/2
        page.mouse.move(px,py);page.mouse.down()
        page.mouse.move(px+55,py-100,steps=4);page.mouse.up()
        frames(page,2,DT)
        high=snapshot(page)
        assert high['pitch']>.4 and abs(high['yaw']-actual['yaw'])>.25
        expect(status).to_be_empty()
        orient.focus();page.keyboard.press('Enter')
        reset=snapshot(page)
        assert reset==actual,(reset,actual)
        expect(status).to_contain_text(next_name)
        faced=status.inner_text()
        page.locator('#route-text-link').click()
        expect(page.locator('#route-observation')).to_have_text(title)
        page.locator('[data-return-stop]').click()
        expect(page.locator('#campus-canvas')).to_be_visible()
        resumed=snapshot(page)
        assert resumed==reset,(resumed,reset)
        return {'blocked':blocked,'returned':actual,'announcement':arrived,'lookingUp':high,
                'levelInPlace':reset,'facingAnnouncement':faced,'afterReading':resumed}
    finally:course.page.close()


def main():
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        base='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc+'/monastery/earth/sites/'
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                report={site:{lang:exercise(browser,base,site,lang) for lang in ['en','zh']}
                        for site in ['nalanda','emei']}
                print(json.dumps(report,ensure_ascii=False,indent=2))
            finally:browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':main()
