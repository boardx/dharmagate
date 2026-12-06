"""Replay an opted-in desktop/touch meeting in each site's own walking model."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
from playwright.sync_api import expect, sync_playwright
from check_walk_motion import ROOT, position

def run(browser, origin, site, mobile_width=390):
    path='/monastery/earth/sites/'+site+('/campus' if site=='DG-28' else '')
    desktop=browser.new_context(viewport={'width':1000,'height':720}, reduced_motion='reduce')
    touch=browser.new_context(viewport={'width':mobile_width,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
    sender=desktop.new_page()
    receiver=touch.new_page()
    samples=[]
    def measure(step,action):
        started=time.monotonic()
        try:
            action()
        except Exception:
            samples.append({'step':step,'success':False,'ms':round(1000*(time.monotonic()-started))})
            raise
        samples.append({'step':step,'success':True,'ms':round(1000*(time.monotonic()-started))})
    try:
        sender.goto(origin+path+'?lang=en')
        sender.locator('#campus-start').click()
        pair=sender.locator('[data-campus-pair]')
        pair.get_by_role('button').click()
        invite=pair.get_by_role('textbox').input_value()
        receiver.goto(invite)
        receiver.locator('#campus-start').tap()
        receiver.locator('[data-campus-pair] button').tap()
        expect(receiver.locator('[data-meeting-confirm]')).to_be_visible()
        left=sender.locator('#campus-canvas')
        right=receiver.locator('#campus-canvas')
        def approach():
            sender.bring_to_front()
            start=position(left)
            left.focus();sender.keyboard.down('w')
            try:
                sender.wait_for_function("z => +document.querySelector('#campus-canvas').dataset.z < z-1.8",arg=start[1])
            finally:
                sender.keyboard.up('w')
            destination=position(left)
            receiver.bring_to_front()
            start=position(right)
            button=receiver.get_by_role('button',name='Forward',exact=True)
            button.scroll_into_view_if_needed()
            box=button.bounding_box()
            cdp=touch.new_cdp_session(receiver)
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
            try:
                receiver.wait_for_function("z => +document.querySelector('#campus-canvas').dataset.z < z-1.4",arg=start[1])
            finally:
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            end=position(right)
            assert abs(destination[1]-end[1])<abs(destination[1]-start[1]),(destination,start,end)
        measure('approach-by-keyboard-and-touch',approach)
        def confirm():
            sender.locator('[data-meeting-confirm]').click()
            receiver.locator('[data-meeting-confirm]').tap()
            for p in [sender,receiver]:
                expect(p.locator('[data-meeting-confirm]')).to_have_attribute('aria-pressed','true')
        measure('confirm-other-visitor',confirm)
        for source,dest,kind,text in [(sender,receiver,'greet','Greet'),(receiver,sender,'chat','同伴你好'),
                                      (sender,receiver,'lotus','Give a virtual lotus'),(receiver,sender,'bye','Say goodbye')]:
            def exchange():
                source.bring_to_front()
                if kind=='chat':source.get_by_role('textbox',name='Message to partner').fill(text)
                control=source.locator('[data-meeting-kind='+kind+']')
                (control.tap if source==receiver else control.click)()
                expect(dest.locator('[data-meeting-event='+kind+']')).to_have_text('Partner: '+text,timeout=15000)
            measure(kind,exchange)
        receiver.locator('[data-campus-pair] button').tap()
        expect(sender.locator('[data-walk-meeting]')).to_be_hidden(timeout=12000)
        expect(sender.locator('[data-meeting-event]')).to_have_count(0)
    finally:
        desktop.close();touch.close()
        print(json.dumps({'site':site,'scope':'loopback; Chromium desktop and emulated touch','steps':samples,
                          'attempts':len(samples),'failures':sum(not row['success'] for row in samples)},ensure_ascii=False),flush=True)

if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},
                          stdout=subprocess.PIPE,text=True) as host:
        try:
            origin=json.loads(host.stdout.readline())['preview'].split('/practice')[0]
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                for site in ['DG-28','DG-23']:run(browser,origin,site)
                browser.close()
        finally:host.terminate()
