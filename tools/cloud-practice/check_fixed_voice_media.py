"""Exercise the canonical fixed room with native Chromium WebRTC and a generated test tone."""
from array import array
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import unittest
import wave
import test_yard_voice
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[2]
PROBE="""(() => {
 const pcs=[],tracks=[];window.measured={pcs,tracks,calls:0};
 const R=RTCPeerConnection;window.RTCPeerConnection=class extends R {constructor(...args){super(...args);pcs.push(this);this.candidateEvents=0;this.addEventListener("icecandidate",e=>{if(e.candidate)this.candidateEvents++})}};
 const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 navigator.mediaDevices.getUserMedia=async options=>{
  measured.calls++;
  try{const stream=await capture(options);tracks.push(...stream.getAudioTracks());return stream}
  catch(e){measured.captureError=e.name+': '+e.message;throw e}
 };
 window.receivedAudio=async()=>{
  for(const pc of pcs.filter(p=>p.connectionState==='connected')){
   const stats=await pc.getStats();
   for(const s of stats.values())if(s.type==='inbound-rtp'&&s.kind==='audio'&&s.totalAudioEnergy>0&&s.packetsReceived>10){
    const transport=stats.get(s.transportId),pair=stats.get(transport?.selectedCandidatePairId);
    return {packets:s.packetsReceived,energy:s.totalAudioEnergy,candidate:stats.get(pair?.localCandidateId)?.candidateType};
   }
  }
 };
})()"""

class FixedVoice(unittest.TestCase):
    def test_media(self):
        with tempfile.TemporaryDirectory() as tmp:
            test_yard_voice.VoiceTest.start_relay(self)
            pw=self.enterContext(sync_playwright())
            filename=str(Path(tmp)/'tone.wav')
            with wave.open(filename,'wb') as f:
                f.setparams((1,2,48000,0,'NONE',''))
                samples=array('h',(int(6500*math.sin(2*math.pi*440*i/48000)) for i in range(48000)));f.writeframes(samples.tobytes())
            server=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',os.environ['DG_FIXED_ROOM_WS'],'-'],cwd=ROOT,
                    env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site','DG_FIXED_ROOM_LOCAL_VOICE_RELAY':json.dumps(self.join_options['voiceRelay'])},stdout=subprocess.PIPE,text=True)
            self.addCleanup(server.stdout.close);self.addCleanup(server.wait);self.addCleanup(server.terminate)
            cfg=json.loads(server.stdout.readline());origin=cfg['origin']
            def visitor(second):
                print("joining", "touch" if second else "desktop",flush=True)
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+filename])
                self.addCleanup(browser.close)
                ctx=browser.new_context(is_mobile=second,has_touch=second,viewport={'width':390 if second else 900,'height':790})
                p=ctx.new_page();p.add_init_script(PROBE)
                signals=[]
                p.on('websocket',lambda socket:socket.on('framereceived',lambda raw:signals.append(json.loads(raw).get('kind') or json.loads(raw).get('code'))))
                p.goto(origin+'/en/login')
                p.get_by_role('button',name='Sign in as second applicant' if second else 'Sign in as local test applicant',exact=True).click()
                p.goto(origin+'/monastery/earth/sites/DG-01/room/huazang?lang=en')
                p.locator('#room-name').fill('Guest' if second else 'Host')
                if not second:self.assertEqual(p.request.post(origin+'/development/host',headers={'origin':origin,'authorization':'Bearer '+cfg['hostTicket']}).status,204)
                p.locator('#room-join').click()
                expect(p.locator('#room-peers li').first).to_be_visible()
                return p,signals
            a,sa=visitor(False);b,sb=visitor(True)
            button=lambda p,name:p.locator('#room-voice').get_by_role('button',name=name,exact=True)
            def act(p,name):
                p.bring_to_front();target=button(p,name)
                if p is b:target.tap()
                else:target.click()
            def permission(p,setting):
                if setting=='granted':p.context.grant_permissions(['microphone'],origin=origin);return
                cdp=p.context.new_cdp_session(p);cid=cdp.send('Target.getTargetInfo')['targetInfo']['browserContextId']
                cdp.send('Browser.setPermission',{'permission':{'name':'microphone'},'setting':setting,'origin':origin,'browserContextId':cid});cdp.detach()
            self.assertEqual([p.evaluate('measured.calls') for p in (a,b)],[0,0])
            print('both joined',flush=True)
            permission(b,'denied');act(b,'启用麦克风');expect(b.locator('#room-voice')).to_contain_text('无法启用麦克风')
            b.locator('#avatar-wave').tap();expect(a.locator('#room-peers')).to_contain_text('waving')
            act(b,'开始收听（不开麦）')
            self.assertEqual(b.evaluate('measured.tracks.length'),0)
            permission(a,'granted');act(a,'启用麦克风')
            try:a.wait_for_function("measured.tracks[0]?.enabled===false",timeout=10000)
            except Exception:
                print(a.evaluate("async()=>[measured.calls,measured.captureError,(await navigator.permissions.query({name:'microphone'})).state,document.hasFocus()]"),a.locator('#room-voice').inner_text(),flush=True);raise
            act(a,'解除静音')
            def media(p,minimum_energy=0):
                deadline=time.monotonic()+25
                while time.monotonic()<deadline:
                    result=p.evaluate('receivedAudio()')
                    if result and result['energy']>minimum_energy:return result
                    p.wait_for_timeout(200)
                details=[q.evaluate("async()=>Promise.all(measured.pcs.map(async pc=>({events:pc.candidateEvents,states:[pc.connectionState,pc.signalingState,pc.iceConnectionState,pc.iceGatheringState],candidates:[...(await pc.getStats()).values()].filter(x=>x.type.endsWith('candidate')).map(x=>[x.type,x.candidateType]),sdp:[pc.localDescription?.type,pc.remoteDescription?.type],directions:pc.getTransceivers().map(t=>t.currentDirection)})))") for q in (a,b)]
                self.fail((details,[list(filter(None,v)) for v in [sa,sb]],p.locator('#room-voice').inner_text()))
            down=media(b)
            b.wait_for_function("document.querySelector('#room-voice audio')?.currentTime>0 && !document.querySelector('#room-voice audio').paused")
            print('first direction',down,flush=True)
            # The receiving participant opts into capture after the first stream is playing.
            permission(b,'granted');act(b,'启用麦克风');b.wait_for_function("measured.tracks[0]?.enabled===false")
            act(b,'解除静音');act(a,'开始收听（不开麦）')
            self.assertEqual(len(b.evaluate('measured.pcs.map(p=>p.connectionState)')),1)
            up=media(a);a.wait_for_function("document.querySelector('#room-voice audio')?.currentTime>0 && !document.querySelector('#room-voice audio').paused")
            bbefore=media(b)
            down=media(b,bbefore['energy'])
            print('two directions',up,flush=True)
            # Interrupt the actual relay transport, leaving room WebSockets and both captures live.
            self.stop_relay()
            b.wait_for_function("['disconnected','failed'].includes(measured.pcs[0].connectionState)",timeout=90000)
            a.wait_for_function("['disconnected','failed'].includes(measured.pcs[0].connectionState)",timeout=90000)
            loss_states=[p.evaluate('measured.pcs[0].connectionState') for p in (a,b)]
            self.start_same_relay()
            expect(b.locator('#room-peers li')).to_have_count(2)
            self.assertEqual([p.evaluate('measured.calls') for p in (a,b)],[1,2])
            if os.environ.get('DG_VOICE_PRIOR'):
                self.assertEqual(button(b,'重连语音').count(),0)
                act(b,'收听已开启')
                b.wait_for_timeout(6000)
                self.assertFalse(b.evaluate("measured.pcs.some(pc=>pc.connectionState==='connected')"))
                print(json.dumps({'prior':True,'roomParticipants':2,'lossStates':loss_states,'oldListenFailedToRecover':True}),flush=True)
                return
            act(b,'重连语音')
            # Initial stats can include the old transport. Require packets and
            # decoded energy to advance again after both connections recover.
            first_down,first_up=media(b),media(a)
            down_after=media(b,first_down['energy'])
            up_after=media(a,first_up['energy'])
            for first,current in [(first_down,down_after),(first_up,up_after)]:
                self.assertGreater(current['packets'],first['packets'])
                self.assertEqual(current['candidate'],'relay')
            for p in (a,b):
                self.assertEqual(p.evaluate("measured.pcs.length"),1)
                self.assertTrue(p.evaluate("measured.tracks.at(-1).enabled"))

            self.assertEqual([p.evaluate('measured.calls') for p in (a,b)],[1,2])
            expect(button(b,'重连语音')).to_be_hidden()
            print('restored both directions without rejoining',down_after,up_after,flush=True)
            act(b,'静音');b.wait_for_function('measured.tracks[0].enabled===false')
            act(b,'解除静音');a.locator('#room-host').click()
            a.get_by_role('button',name='Start together',exact=True).click()
            for p in (a,b):p.wait_for_function('measured.tracks[0].enabled===false')
            a.get_by_role('button',name='End session',exact=True).click()
            for p in (a,b):self.assertFalse(p.evaluate('measured.tracks[0].enabled'))
            act(b,'解除静音')
            permission(b,'denied')
            b.wait_for_function("measured.tracks[0].readyState==='ended'",timeout=10000)
            expect(button(b,'启用麦克风')).to_be_enabled(timeout=5000)
            expect(button(b,'解除静音')).to_be_disabled()
            calls_before=b.evaluate('measured.calls')
            permission(b,'granted')
            self.assertEqual(b.evaluate('measured.calls'),calls_before)
            act(b,'启用麦克风')
            b.wait_for_function("measured.tracks.length===2 && !measured.tracks[1].enabled")
            act(b,'解除静音')
            restored=media(a,media(a)['energy'])
            self.assertEqual(b.evaluate("measured.pcs.filter(p=>p.connectionState==='connected').length"),1)
            b.locator('#room-leave').tap();expect(a.locator('#room-peers li')).to_have_count(1)
            b.wait_for_function("measured.tracks.every(t=>t.readyState==='ended')&&measured.pcs.every(p=>p.connectionState==='closed')")
            expect(a.locator('#room-voice audio')).to_have_count(0)
            a.locator('#room-leave').click();a.wait_for_function("measured.tracks.every(t=>t.readyState==='ended')&&measured.pcs.every(p=>p.connectionState==='closed')")
            result={'relayOutage':{'states':loss_states,'receivedAtRecovery':[first_down,first_up],'receivedAfterRestart':[down_after,up_after]},'toTouchClient':down,'toDesktop':up,'activePlayOnBoth':True,'denialKeptGestureAndListening':True,
              'captureRecoveredAfterRevocation':restored,'captureCalls':[p.evaluate('measured.calls') for p in (a,b)],'receivedSignals':[{k:s.count(k) for k in ['offer','answer','ice']} for s in [sa,sb]],
              'practiceMutedBoth':True,'afterPracticeStillMuted':True,'leftStopsTracksPeersAndPlayback':True,'source':'generated 440 Hz test audio','transport':'two independent Chromium processes, native WebRTC via temporary TCP loopback coturn','listenToSpeakKeptConnection':True,'physicalDeviceVerified':False}
            if folder:=os.environ.get('DG_MEDIA_OUT'):
                out=Path(folder);out.mkdir(parents=True,exist_ok=True);(out/'media.json').write_text(json.dumps(result,indent=2))

if __name__=='__main__':unittest.main()
