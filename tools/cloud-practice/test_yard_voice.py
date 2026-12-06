"""Local two-visitor native WebRTC replay on the bundled invited courtyard."""
import asyncio
from collections import Counter
import json
import os
from pathlib import Path
import shutil
import secrets
import socket
import tempfile
import subprocess
import threading
import time
import unittest
from aiohttp import web
from playwright.sync_api import expect,sync_playwright
from yard_room_fixture import PATH,YardRoomFixture

ROOT=Path(__file__).resolve().parents[2]
PROBE="""(() => {
const calls=[], tracks=[], peers=[];
window.voiceProbe={calls,tracks,peers,recorders:0};
const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
navigator.mediaDevices.getUserMedia=async(opts)=>{
 calls.push({gesture:navigator.userActivation.isActive,audio:opts.audio,video:opts.video});
 const stream=await get(opts);tracks.push(...stream.getAudioTracks());return stream;
};
const RTC=window.RTCPeerConnection;
window.RTCPeerConnection=class extends RTC {constructor(...args){super(...args);peers.push(this)}};
const Recorder=window.MediaRecorder;
window.MediaRecorder=class extends Recorder {constructor(...args){super(...args);voiceProbe.recorders++}};
})()"""


class VoiceTest(YardRoomFixture,unittest.TestCase):
    extra_capabilities={'voice':'globe-webrtc-v1','appearance':'globe-preset-v1'}

    async def dispatch_voice(self,room,identity,value):
        kind=value.get('type')
        clients=self.rooms[room]
        if kind=='signal':
            peer=clients.get(value.get('to'))
            if peer and peer!=clients[identity] and identity not in self.muted and value.get('kind') in ('offer','answer','ice') and len(value['data'])<=16000:
                self.signals[value['kind']]+=1
                await peer[0].send_json({'type':'signal','room':room,'from':identity,'to':value['to'],'kind':value['kind'],'data':value['data']})
            return True
        if kind=='appearance' and value.get('preset') in ('sage','gold','plum'):
            self.members[identity]['preset']=value['preset']
            await self.broadcast(room,{'type':'state','room':room,'person':{'id':identity,'preset':value['preset']}})
            return True
        if kind=='mute':
            return True
        return False

    async def host_mute(self,identity):
        self.muted.add(identity)
        await self.rooms['first'][identity][0].send_json({'type':'voice-host-mute','room':'first','target':identity,'serverAuthorized':True})

    def start_relay(self):
        binary=os.environ.get('DG_SOCIAL04_COTURN') or shutil.which('turnserver')
        if not binary:self.skipTest('local coturn required for TCP-relayed media measurement')
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        with socket.socket() as probe:
            probe.bind(('127.0.0.1',0));port=probe.getsockname()[1]
        credential=secrets.token_hex(16)
        folder=Path(tmp.name)
        config=folder/'turn.conf'
        config.write_text('\n'.join(['listening-ip=127.0.0.1','relay-ip=127.0.0.1','listening-port='+str(port),
            'no-udp','no-tls','no-dtls','no-cli','no-multicast-peers','allow-loopback-peers',
            'denied-peer-ip=0.0.0.0-255.255.255.255','allowed-peer-ip=127.0.0.1',
            'realm=yard.local','lt-cred-mech','user=visitor:'+credential,'relay-threads=1',
            'userdb='+str(folder/'turn.sqlite'),'pidfile='+str(folder/'turn.pid'),'no-stdout-log','log-file='+str(folder/'turn.log')]))
        proc=None
        def stop():
            if proc is not None and proc.poll() is None:
                proc.terminate();proc.wait(timeout=5)
        def start():
            nonlocal proc
            proc=subprocess.Popen([binary,'-c',str(config)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            for _ in range(80):
                if proc.poll() is not None:raise RuntimeError('local coturn failed to start')
                try:
                    with socket.create_connection(('127.0.0.1',port),.1):return
                except OSError:time.sleep(.05)
            raise RuntimeError('local TCP TURN did not listen')
        self.addCleanup(stop)
        self.stop_relay=stop
        self.start_same_relay=start
        start()
        self.join_options={'voiceRelay':{'urls':['turn:127.0.0.1:'+str(port)+'?transport=tcp'],
            'username':'visitor','credential':credential,'expiresAt':int(time.time()*1000)+900000}}

    def setUp(self):
        self.start_relay()
        self.signals=Counter();self.muted=set()
        self.init_rooms(enable_movement=True)
        self.invites['issued-first']='first'
        self.layout={'version':1,'template':'courtyard','items':[]}
        catalogue=json.loads((ROOT/'docs/project/3d/earth/building-kits/model-catalog.json').read_text())
        self.layout['template']=catalogue['models'][0]['id']
        subprocess.run(['node','apps/web/tools/build-earth-yard.mjs'],cwd=ROOT,check=True)
        self.bundle=(ROOT/'apps/web/dist/earth-yard/editor.js').read_bytes()
        self.html=subprocess.check_output(['node','--input-type=module','-e',"import {builderPage} from './apps/web/src/earth/builder-page.mjs';process.stdout.write(builderPage({id:'DG-23',name:'法鼓山'}));"],cwd=ROOT,text=True)
        self.loop=asyncio.new_event_loop()
        thread=threading.Thread(target=self.loop.run_forever,daemon=True);thread.start()
        async def start():
            self.runner=web.AppRunner(self.create_app());await self.runner.setup()
            await web.TCPSite(self.runner,'127.0.0.1',0).start()
            return self.runner.addresses[0][1]
        self.origin='http://127.0.0.1:'+str(self.call(start()))
        def stop():
            self.call(self.runner.cleanup());self.loop.call_soon_threadsafe(self.loop.stop);thread.join();self.loop.close()
        self.addCleanup(stop)
        pw=sync_playwright().start();self.addCleanup(pw.stop)
        self.browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-fake-device-for-media-stream','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        self.addCleanup(self.browser.close)

    def call(self,coroutine):
        return asyncio.run_coroutine_threadsafe(coroutine,self.loop).result(timeout=15)

    def visitor(self,member,permission):
        self.members[member]={'alternatives':False}
        ctx=self.browser.new_context(is_mobile=True,has_touch=True,viewport={'width':480,'height':850})
        self.addCleanup(ctx.close)
        ctx.add_cookies([{'name':'yard_fixture_visitor','value':member,'url':self.origin}])
        page=ctx.new_page();page.add_init_script(PROBE)
        cdp=ctx.new_cdp_session(page)
        context_id=cdp.send('Target.getTargetInfo')['targetInfo']['browserContextId']
        cdp.send('Browser.setPermission',{'permission':{'name':'microphone'},'setting':permission,'origin':self.origin,'browserContextId':context_id})
        page.goto(self.origin+PATH+'?site=DG-23#invite=issued-first')
        return page

    @staticmethod
    def join(page,name):
        page.locator('#yard-name').fill(name);page.locator('#yard-join').tap()
        expect(page.locator('#yard-voice')).to_be_visible()
        expect(page.locator('#view canvas')).to_be_visible()

    def test_native_voice_and_greeting(self):
        a=self.visitor('alice','granted');b=self.visitor('bob','denied')
        for page in [a,b]:
            page.set_viewport_size({'width':360,'height':660})
            page.locator('#yard-low-detail').tap()
        self.join(a,'甲');self.join(b,'乙')
        expect(b.locator('#yard-people [data-member=alice]')).to_be_visible()
        def control(page,name):return page.locator('#yard-voice').get_by_role('button',name=name,exact=True)
        self.assertEqual(a.evaluate('voiceProbe.calls.length'),0)
        self.assertEqual(b.evaluate('voiceProbe.calls.length'),0)
        control(a,'启用麦克风').evaluate('button=>button.click()')
        self.assertEqual(a.evaluate('voiceProbe.calls.length'),0)
        source=a.locator('#yard-avatar-source-title')
        source.tap()
        expect(a.locator('#yard-avatar-source')).to_contain_text('对外分发与再许可由项目权利人决定')
        expect(a.locator('#yard-avatar-source')).to_contain_text('Three.js 渲染库采用 MIT 许可')
        options=a.locator('#yard-avatar-preset option').all_text_contents()
        self.assertEqual(options,['青绿','金黄','梅紫'])
        source.tap()
        a.locator('#yard-avatar-preset').select_option('plum')
        a.locator('#view canvas').focus();a.keyboard.down('w')
        try:a.wait_for_function("Number(document.querySelector('#coordinates').textContent.split('Z ').pop())<32.8",timeout=60000)
        finally:a.keyboard.up('w')
        expect(b.locator('#view [data-member=alice]')).to_be_visible()
        b.locator('[data-move=KeyW]').scroll_into_view_if_needed()
        before=b.locator('#coordinates').inner_text()
        button=b.locator('[data-move=KeyW]').bounding_box();cdp=b.context.new_cdp_session(b)
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':button['x']+12,'y':button['y']+12}]})
        try:expect(b.locator('#coordinates')).not_to_have_text(before,timeout=20000)
        finally:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        control(b,'启用麦克风').tap()
        expect(b.locator('#yard-voice')).to_contain_text('无法启用麦克风')
        self.assertEqual(b.evaluate('voiceProbe.tracks.length'),0)
        a.locator('#yard-wave').tap()
        expect(b.locator('#yard-log')).to_contain_text('甲 打了个招呼')
        expect(b.locator('#view [data-member=alice]')).to_have_attribute('data-waving','true')
        out=os.environ.get('DG_SOCIAL04_EVIDENCE')
        if out:
            Path(out).mkdir(exist_ok=True,parents=True);b.locator('#view').screenshot(path=str(Path(out)/'visitor-wave.png'))
        a.bring_to_front()
        control(a,'启用麦克风').tap()
        try:expect(control(a,'解除静音')).to_be_enabled(timeout=20000)
        except AssertionError:
            print('microphone status',a.locator('#yard-voice').inner_text(),a.evaluate("async()=>[voiceProbe.calls,(await navigator.permissions.query({name:'microphone'})).state]"),flush=True)
            raise
        self.assertEqual(a.evaluate('voiceProbe.tracks.map(t=>[t.readyState,t.enabled])'),[['live',False]])
        control(a,'解除静音').tap()
        a.wait_for_function("voiceProbe.peers.some(pc=>pc.signalingState==='have-local-offer')")
        control(b,'开始收听（不开麦）').tap()
        def inbound_audio():
            return b.evaluate("""async()=>{for(const pc of voiceProbe.peers){if(pc.connectionState!=='connected')continue;
                for(const stat of (await pc.getStats()).values())if(stat.type==='inbound-rtp'&&stat.kind==='audio'&&stat.packetsReceived>10&&stat.totalAudioEnergy>0)
                    return {packets:stat.packetsReceived,energy:stat.totalAudioEnergy};}return null}""")
        until=time.monotonic()+25
        inbound=inbound_audio()
        while inbound is None and time.monotonic()<until:
            b.wait_for_timeout(200);inbound=inbound_audio()
        diagnostics="voiceProbe.peers.map(pc=>[pc.connectionState,pc.signalingState,pc.iceGatheringState,pc.iceConnectionState])"
        self.assertIsNotNone(inbound,(dict(self.signals),a.evaluate(diagnostics),b.evaluate(diagnostics),a.locator('#yard-voice').inner_text(),b.locator('#yard-voice').inner_text()))
        audios=b.locator('#yard-voice audio')
        expect(audios).to_have_count(1)
        b.wait_for_function("!!document.querySelector('#yard-voice audio')?.srcObject && !document.querySelector('#yard-voice audio').paused && document.querySelector('#yard-voice audio').currentTime>0")
        receiver_playing=b.locator('#yard-voice audio').evaluate('el=>el.currentTime')
        control(a,'静音').tap();self.assertFalse(a.evaluate('voiceProbe.tracks[0].enabled'))
        self.call(self.host_mute('alice'))
        expect(control(a,'启用麦克风')).to_be_disabled()
        a.wait_for_function("voiceProbe.tracks[0].readyState==='ended'")
        a.locator('#yard-leave').tap()
        self.muted.clear()
        a.goto(self.origin+PATH+'?site=DG-23#invite=issued-first');self.join(a,'甲')
        control(a,'启用麦克风').tap();expect(control(a,'解除静音')).to_be_enabled()
        a.locator('#yard-leave').tap()
        self.assertTrue(a.evaluate("voiceProbe.tracks.length>0&&voiceProbe.tracks.every(t=>t.readyState==='ended')"))
        self.assertTrue(a.evaluate("voiceProbe.peers.every(p=>p.connectionState==='closed')"))
        b.locator('#yard-leave').tap()
        for page in [a,b]:self.assertEqual(page.evaluate('voiceProbe.recorders'),0)
        for page in [a,b]:self.assertTrue(page.evaluate('voiceProbe.calls.every(c=>c.gesture&&c.audio===true&&c.video===false)'))
        evidence={'developmentOnly':True,'chromium':self.browser.version,'nativePeerAudio':inbound,'receiverPlaybackSeconds':receiver_playing,'turnTransport':'loopback TCP',
            'signalCounts':dict(self.signals),'fakeMicrophone':True,'physicalDevices':False,'independentVisitors':2,
            'presetNames':options,'originalAvatarNoticeVisible':True,'presetSent':self.members['alice'].get('preset'),'deniedCanWaveAndListen':True,'keyboardAndTouchMoved':True,'hostMuteEndedTrack':True,'leaveEndedTrack':True,'recorders':0}
        if out:(Path(out)/'result.json').write_text(json.dumps(evidence,indent=2))
        print(json.dumps(evidence),flush=True)

if __name__=='__main__':unittest.main()
