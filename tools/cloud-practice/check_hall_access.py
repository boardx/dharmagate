"""DG3D-09 loopback development journeys. Supply DG_FIXED_ROOM_WS and an output JSON file."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen
from websockets.sync.client import connect
from playwright.sync_api import expect, sync_playwright
from test_directory_history import DirectoryHistoryTest

ROOT=Path(__file__).resolve().parents[2]
PROGRAM='/preview/globe/quiet-hall/program'

def run_profile(browser,host,withdrawn,touch,seats):
    origin=host['origin']
    page=browser.new_page(viewport={'width':390 if touch else 1280,'height':844},is_mobile=touch,
                          has_touch=touch,reduced_motion='reduce',locale='zh-CN')
    peers=[]
    try:
        page.add_init_script("""const Native=WebSocket;window.WebSocket=class extends Native {
          constructor(...args){super(...args);if(this.url.endsWith('/preview/globe/room'))window.probedRoomSocket=this}
        };""")
        page.add_init_script("""window.mediaRequests=0;
          const devices=navigator.mediaDevices;
          if(devices?.getUserMedia){const get=devices.getUserMedia.bind(devices);
            devices.getUserMedia=(...args)=>{window.mediaRequests++;return get(...args)}}""")
        start=time.monotonic()
        page.goto(host['rehearsal'])
        entry=page.locator('#rehearsal-entry')
        expect(entry).to_be_visible()
        ready=round((time.monotonic()-start)*1000)
        if touch:entry.tap()
        else:
            for _ in range(25):
                page.keyboard.press('Tab')
                if entry.evaluate('e=>e===document.activeElement'):break
            expect(entry).to_be_focused()
            page.keyboard.press('Enter')
        gate=page.locator('[data-particle-gate]')
        expect(gate).to_have_attribute('data-motion','static')
        assert page.evaluate("document.createElement('canvas').getContext('webgl')===null")
        page.locator('#sample-enter').click()
        page.locator('[data-courtyards] [data-zone=hall]').click()
        hall=page.locator('[data-quiet-hall]')
        expect(hall).to_be_visible()
        walk=round((time.monotonic()-start)*1000)
        page.locator('#room-join').click()
        expect(page.locator('#room-peers li')).to_have_count(1)
        material_link=hall.locator('a[href*="/quiet-hall/program"]')
        expect(material_link).to_be_visible()
        material_link.focus()
        page.context.set_offline(True)
        offline_fetch=page.evaluate("""async()=>{try{await fetch('/development/room-session',{cache:'no-store'});return 'received'}catch{return 'unreachable'}}""")
        assert offline_fetch=='unreachable'
        expect(material_link).to_be_hidden(timeout=2500)
        expect(hall.get_by_role('button',name='安静观礼')).to_be_focused()
        withdrawn.write_text('greeting')
        # Chromium can retain an existing local socket after its network emulator goes offline.
        # Close the transport as well so this exercises the application's actual close listener.
        page.evaluate("window.probedRoomSocket.close(1000,'local offline probe')")
        expect(page.locator('[data-room-recovery]')).to_be_visible()
        expect(page.locator('#room-peers li')).to_have_count(0)
        offline_text=page.locator('#room-status').inner_text()
        expect(hall).to_be_visible()
        page.context.set_offline(False)
        expect(material_link).to_be_visible()
        with page.expect_popup() as opened:material_link.click()
        program=opened.value
        try:
            expect(program.get_by_role('heading',level=1)).to_be_visible()
            assert program.locator('main a[href*="/greeting?"],main a[href*="/host?"]').count()==0
            expect(program.locator('main a[href*="/observing?"]')).to_be_visible()
        finally:program.close();withdrawn.write_text('')
        assert page.evaluate('window.mediaRequests')==0
        assert page.evaluate('Array.from(document.querySelectorAll("audio,video")).every(media=>media.paused)')

        page.locator('#room-join').click()
        expect(page.locator('#room-peers li')).to_have_count(1)
        page.locator('#room-leave').click()
        for index in range(seats):
            with urlopen(Request(origin+'/development/login',method='POST',headers={'Origin':origin})) as response:
                assert response.status==200
                cookie=response.headers['Set-Cookie'].split(';')[0]
            if index==0:
                with urlopen(Request(origin+'/development/host',method='POST',headers={'Origin':origin,
                        'Cookie':cookie,'Authorization':'Bearer '+host['hostTicket']})) as response:
                    assert response.status==204
            peer=connect(origin.replace('http:','ws:')+'/preview/globe/room',origin=origin,
                         additional_headers={'Cookie':cookie},open_timeout=5,close_timeout=1,max_queue=None)
            peers.append(peer)
            peer.send(json.dumps({'type':'join','room':'huazang-preview','name':'Test '+str(index)}))
            assert json.loads(peer.recv(timeout=5))['type']=='welcome'
        page.locator('#room-join').click()
        expect(page.locator('#room-status')).to_contain_text('满')
        full=page.locator('#room-status').inner_text()
        peers.pop().close()
        page.locator('#room-join').click()
        expect(page.locator('#room-peers li')).to_have_count(seats)
        page.locator('#room-leave').click()
        hall.get_by_role('button',name='退出静殿到前庭').click()
        expect(page.locator('[data-courtyards] [data-zone=court]')).to_be_focused()
        withdrawn.write_text('')
        material=page.goto(origin+PROGRAM+'/greeting?lang=zh')
        assert material.status==200
        withdrawn.write_text('greeting')
        try:
            withdrawn_codes={}
            for id in ['greeting','host','observing']:
                response=page.goto(origin+PROGRAM+'/'+id+'?lang=zh')
                withdrawn_codes[id]=response.status
                assert 'no-store' in response.headers['cache-control']
            assert withdrawn_codes=={'greeting':410,'host':410,'observing':200}
            page.goto(origin+PROGRAM+'?lang=zh')
            assert page.locator('main a[href*="/greeting?"], main a[href*="/host?"]').count()==0
        finally:withdrawn.write_text('')
        return {'profile':'simulated-touch' if touch else 'desktop','entryVisibleMs':ready,'hallVisibleMs':walk,
            'entryControl':'tap' if touch else 'Tab then Enter','gateMotion':'static','webgl':False,
            'offlineProgramHidden':True,'onlineProgramRechecked':True,'withdrawnDuringDisconnectHidden':True,'noMediaPlaying':True,'microphoneRequests':0,'offlineFocus':'observe','offlineHttp':offline_fetch,'offlineStatus':offline_text,'fullStatus':full,'capacity':seats,'rejoinedCount':seats,
            'exitFocus':'court','withdrawal':withdrawn_codes}
    finally:
        for peer in peers:peer.close()
        page.close()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('output',type=Path)
    ap.add_argument('--seats',choices=[4,16],type=int,default=16)
    args=ap.parse_args()
    ws=os.environ['DG_FIXED_ROOM_WS']
    with tempfile.TemporaryDirectory() as temp:
        temp=Path(temp);shell=temp/'map.html';shell.write_text(DirectoryHistoryTest().gate_shell())
        flag=temp/'withdrawn-card';flag.write_text('')
        proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(shell)],cwd=ROOT,
            env={**os.environ,'DG_FIXED_ROOM_WITHDRAWN_CARD_FILE':str(flag),'DG_FIXED_ROOM_SEATING':'event-sixteen' if args.seats==16 else 'practice-four'},stdout=subprocess.PIPE,text=True)
        try:
            host=json.loads(proc.stdout.readline())
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
                try:
                    rows=[run_profile(browser,host,flag,touch,args.seats) for touch in [False,True]]
                    args.output.write_text(json.dumps({'browser':browser.version,'scope':'local room and synthetic map host; one run per profile',
                        'measure':'wall clock from rehearsal navigation to visible controls (includes automation)','profiles':rows},ensure_ascii=False,indent=2)+'\n')
                finally:browser.close()
        finally:proc.terminate();proc.wait();proc.stdout.close()

if __name__=='__main__':main()
