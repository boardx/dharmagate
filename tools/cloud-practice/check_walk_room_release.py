"""Observe seat occupancy and client polling across normal scene exits on the local walk host."""
import json
import os
import shutil
import subprocess
import time
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]
CAMPUS='/monastery/earth/sites/DG-28/campus?lang=en'
SEATS='/monastery/earth/walk-seats/nalanda'


AUDIT="""const http=require('node:http'),fs=require('node:fs');
const original=http.Server.prototype.emit,owners=new Map();
http.Server.prototype.emit=function(event,...args){
 if(event==='request'){
  const [req,res]=args;
  if(req.url==='/monastery/earth/walk-seats/nalanda'){
   const action=req.headers['x-walk-action']||'poll',owner=req.headers['x-walk-owner'],ua=req.headers['user-agent'];
   const agent=ua==='DharmaGate-Development-Walk-Release'?'visitor':ua==='DharmaGate-Development-Walk-Observer'?'observer':null;
   if(action==='sit'&&agent&&owner)owners.set(owner,agent);
   const participant=owners.get(owner)||agent;
   if(participant)res.once('finish',()=>fs.appendFileSync(process.env.WALK_RELEASE_AUDIT,
    JSON.stringify({action,status:res.statusCode,at:Date.now(),participant,agentMatched:agent===participant})+'\\n'));
  }
 }
 return original.call(this,event,...args);
};"""


def exercise(browser,origin,audit):
    visitor=browser.new_page(viewport={'width':640,'height':460},user_agent='DharmaGate-Development-Walk-Release')
    observer=browser.new_page(viewport={'width':640,'height':460},user_agent='DharmaGate-Development-Walk-Observer')
    def received(participant='visitor'):
        events=[json.loads(line) for line in audit.read_text().splitlines()]
        return [event for event in events if event['participant']==participant]
    try:
        def enter(page):
            page.goto(origin+CAMPUS)
            page.locator('#campus-start').click()
            canvas=page.locator('#campus-canvas');canvas.focus()
            page.keyboard.down('w')
            try:
                deadline=time.monotonic()+30
                while float(canvas.get_attribute('data-z'))>=9.4:
                    if time.monotonic()>deadline:
                        raise AssertionError(canvas.get_attribute('data-z'))
                    page.wait_for_timeout(30)
            finally:page.keyboard.up('w')
            expect(page.locator('#walk-seat-action')).to_be_enabled()
        enter(observer)
        result=[]
        for exit_action in ('close','archive return'):
            enter(visitor)
            start=len(received())
            visitor.locator('#walk-seat-action').click()
            expect(visitor.get_by_role('button',name='Stand up',exact=True)).to_be_enabled()
            expect(observer.locator('#walk-seat-action')).to_be_disabled()
            status=observer.locator('fieldset').filter(has=observer.locator('#walk-seat-action'))
            expect(status).to_contain_text('Occupied. Try')
            # Confirm an active renewal on the wire before testing that both the
            # occupied lease and its repeating subscription end on exit.
            with visitor.expect_request(lambda r:r.url.endswith(SEATS) and r.headers.get('x-walk-action')=='renew',timeout=15000):
                pass
            if exit_action=='close':
                visitor.locator('#campus-close').click()
            else:
                visitor.locator('a[data-directory-return]').click()
            expect(observer.locator('#walk-seat-action')).to_be_enabled(timeout=12000)
            expect(status).to_contain_text('At the cushion')
            traffic=received()[start:]
            stands=[event for event in traffic if event['action']=='stand' and event['status']==200]
            assert stands,(exit_action,traffic)
            renewals=[event for event in traffic if event['action']=='renew' and event['status']==200]
            assert renewals and 0<=stands[-1]['at']-renewals[-1]['at']<18000,traffic
            count=len(received())
            previous=len(received('observer'))
            observer.locator('#walk-seat-action').click()
            expect(observer.get_by_role('button',name='Stand up',exact=True)).to_be_enabled()
            accepted=next(event for event in received('observer')[previous:] if event['action']=='sit')
            assert accepted['status']==200 and 0<=accepted['at']-renewals[-1]['at']<18000,(accepted,traffic)
            observer.locator('#walk-seat-action').click()
            expect(observer.get_by_role('button',name='Sit down',exact=True)).to_be_enabled()
            visitor.wait_for_timeout(5100)
            assert len(received())==count,received()[count:]
            result.append({'exit':exit_action,'ownerRequests':traffic,
                           'observerAcquisition':accepted,
                           'ownerReleaseToObserverSitMs':accepted['at']-stands[-1]['at'],
                           'lastOwnerRenewToObserverSitMs':accepted['at']-renewals[-1]['at'],
                           'furtherOwnerRequestsIn5100ms':len(received())-count})
        absent={}
        for site in ('DG-30','DG-71'):
            with browser.new_context() as ctx:
                page=ctx.new_page();traffic=[]
                page.on('request',lambda r:traffic.append(urlsplit(r.url).path) if '/walk-seats/' in r.url else None)
                page.goto(origin+'/monastery/earth/sites/'+site+'?lang=en')
                page.locator('#campus-start').click()
                expect(page.locator('#campus-canvas')).to_be_visible()
                expect(page.locator('#walk-seat-action')).to_have_count(0)
                page.wait_for_timeout(2500)
                page.locator('#campus-close').click()
                assert not traffic,traffic
                absent[site]={'seatControl':False,'seatRequests':traffic}
        return {'DG-28':result,'otherEntrances':absent}
    finally:
        visitor.context.close()
        observer.context.close()


def main(audit,hook):
    with subprocess.Popen(['node','--require',str(hook),'tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0','WALK_RELEASE_AUDIT':str(audit)}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps(exercise(browser,origin,audit),indent=2))
                browser.close()
        finally:server.terminate()


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as work:
        audit=Path(work)/'requests.jsonl';audit.touch()
        hook=Path(work)/'audit.cjs';hook.write_text(AUDIT)
        main(audit,hook)
