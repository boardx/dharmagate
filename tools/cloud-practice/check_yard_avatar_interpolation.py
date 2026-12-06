"""Record a rendered courtyard peer while replaying deterministic room motion under impaired delivery."""
import argparse
import asyncio
import base64
import json
import subprocess
import tempfile
from time import monotonic
import unittest
from pathlib import Path

from aiohttp import ClientSession, WSMsgType, web
from playwright.sync_api import expect
from test_yard_rooms import YardRoomTest
from yard_room_fixture import PATH


class Interpolation(YardRoomTest):
    output=None

    async def start_relay(self):
        http=ClientSession()
        self.network=[]
        async def route(req):
            if not req.path.endswith('/socket'):return await self.handle(req)
            identity=req.cookies['yard_fixture_visitor']
            source=await http.ws_connect(self.origin+req.path,headers={'Cookie':req.headers['Cookie']})
            local=web.WebSocketResponse()
            await local.prepare(req)
            async def forward(ws,peer,downstream):
                index=0
                async for frame in ws:
                    if frame.type!=WSMsgType.TEXT:continue
                    value=json.loads(frame.data)
                    motion=(downstream and identity=='viewer' and value.get('type')=='state'
                            and value.get('person',{}).get('id')=='actor')
                    delay=75
                    if motion:
                        delay+=[0,15,-18,8][index%4]
                        index+=1
                        drop=index in (5,6)
                        self.network.append({'pose':value['person']['pose'],'delayMs':delay,'omitted':drop})
                        if drop:continue
                    await asyncio.sleep(delay/1000)
                    await peer.send_str(frame.data)
            tasks=[asyncio.create_task(forward(local,source,False)),asyncio.create_task(forward(source,local,True))]
            try:await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
            finally:
                for t in tasks:t.cancel()
                await asyncio.gather(*tasks,return_exceptions=True)
                await source.close();await local.close()
            return local
        app=web.Application();app.router.add_route('*','/{path:.*}',route)
        runner=web.AppRunner(app);await runner.setup()
        await web.TCPSite(runner,'127.0.0.1',0).start()
        return runner,http,'http://127.0.0.1:'+str(runner.addresses[0][1])

    def test_webgl_render_interpolation(self):
        self.enable_movement=True
        self.invites['issued-first']='first'
        runner,http,origin=self.call(self.start_relay())
        self.addCleanup(lambda:self.call(http.close()))
        self.addCleanup(lambda:self.call(runner.cleanup()))
        self.members['actor']={'alternatives':False}
        headers={'Cookie':'yard_fixture_visitor=actor'}
        api=origin+'/api/earth/yard'
        async def join_actor():
            async with http.post(api+'/redeem',json={'token':'issued-first'},headers=headers) as res:self.assertEqual(res.status,200)
            async with http.post(api+'/rooms/first/join',json={'name':'同行访客'},headers=headers) as res:self.assertEqual(res.status,200)
            return await http.ws_connect(api+'/rooms/first/socket',headers=headers)
        actor=self.call(join_actor())
        self.addCleanup(lambda:self.call(actor.close()))
        async def round_trips():
            samples=[]
            for _ in range(5):
                started=monotonic()
                await actor.send_json({'type':'circle_status'})
                update=await asyncio.wait_for(actor.receive_json(),3)
                self.assertEqual(update['type'],'snapshot')
                samples.append(round((monotonic()-started)*1000,2))
            return samples
        measured_rtt=self.call(round_trips())
        page=self.guest('viewer',origin+PATH+'?site=DG-23#invite=issued-first',reduced_motion='no-preference')
        page.set_viewport_size({'width':320,'height':620})
        page.locator('#yard-low-detail').tap()
        self.join(page,'观察者')
        canvas=page.locator('#view canvas')
        canvas.scroll_into_view_if_needed()
        def move(x,heading=0):
            self.call(actor.send_json({'type':'move','pose':{'u':round(x/72,6),'v':round(29/72,6),'heading':heading}}))
        move(-1.2)
        badge=page.locator('.yard-avatar-label[data-member=actor]')
        expect(badge).to_be_visible()
        page.evaluate("""() => {
          window.samples=[];
          const view=document.querySelector('#view'),label=()=>view.querySelector('[data-member=actor]');
          new MutationObserver(()=>{
            const el=label();if(!el||el.hidden||!el.style.left)return;
            const px=parseFloat(el.style.left),t=performance.now();
            // Observer starts at (0,34), looks along -Z with a 48-degree vertical FOV.
            const x=(px-view.clientWidth/2)*2*(34-29)*Math.tan(Math.PI*24/180)/view.clientHeight;
            samples.push({t,x,px});
          }).observe(view,{subtree:true,attributes:true,attributeFilter:['style','hidden','data-activity']});
        }""")
        out=self.output;out.mkdir(parents=True,exist_ok=True)
        self.addCleanup(page.close)
        with tempfile.TemporaryDirectory() as folder:
            work=Path(folder);frames=[]
            cdp=page.context.new_cdp_session(page)
            def frame(event):
                cdp.send('Page.screencastFrameAck',{'sessionId':event['sessionId']})
                f=work/f'{len(frames):05d}.jpg';f.write_bytes(base64.b64decode(event['data']))
                frames.append((f.name,event['metadata']['timestamp']))
            cdp.on('Page.screencastFrame',frame)
            cdp.send('Page.startScreencast',{'format':'jpeg','quality':80,'maxWidth':390,'maxHeight':844})
            # Enough time between updates to observe intermediate and settled frames independently.
            for x in [-1.2]+[-.15,.90]*10+[.65,-.15,.75,-.15,1.05]:
                move(x);page.wait_for_timeout(340)
            page.evaluate("""window.renderedX=()=>{const el=document.querySelector('#view [data-member=actor]'),view=document.querySelector('#view');
                return !el||el.hidden?null:(parseFloat(el.style.left)-view.clientWidth/2)*10*Math.tan(Math.PI*24/180)/view.clientHeight}""")
            def rendered():return page.evaluate('renderedX()')
            def wait_at(x):
                page.wait_for_function('x=>renderedX()!==null&&Math.abs(renderedX()-x)<.003',arg=x,timeout=15000)
            wait_at(1.05)
            stopped=rendered();at_stop=page.evaluate('samples.length')
            page.wait_for_timeout(600);later=rendered()
            paused=page.evaluate('n=>samples.slice(n)',at_stop)
            self.assertTrue(all(abs(s['x']-stopped)<.003 for s in paused))
            self.assertAlmostEqual(stopped,1.05,delta=.03)
            self.assertAlmostEqual(later,stopped,delta=.001)
            before_jump=page.evaluate('samples.length')
            move(-1.25,355)
            wait_at(-1.25)
            jump=page.evaluate('start=>samples.slice(start)',before_jump)
            self.assertAlmostEqual(rendered(),-1.25,delta=.03)
            self.assertFalse(any(-1.16<v['x']<.97 for v in jump),jump)
            smooth=page.evaluate('n=>samples.slice(0,n)',before_jump)
            targets=[round(v['pose']['u']*72,3) for v in self.network if not v['omitted']]
            middle=[v for v in smooth if min(abs(v['x']-x) for x in targets)>.045 and -1.2<v['x']<1.05]
            (out/'projected-samples.json').write_text(json.dumps({'targets':targets,'samples':smooth,'intermediate':middle},indent=2))
            self.assertTrue(middle,'Expected a rendered position between packet endpoints')
            self.call(actor.close())
            expect(badge).to_have_count(0)
            actor=self.call(join_actor())
            self.addCleanup(lambda:self.call(actor.close()))
            move(.6,10)
            expect(badge).to_be_visible()
            wait_at(.6)
            self.assertAlmostEqual(rendered(),.6,delta=.03)
            cdp.send('Page.stopScreencast')
            self.assertGreater(len(frames),8)
            timeline=work/'timeline.txt'
            timeline.write_text(''.join("file '%s'\nduration %.5f\n"%(f,max(.01,t2-t1)) for (f,t1),(_,t2) in zip(frames,frames[1:]))+"file '%s'\n"%frames[-1][0])
            subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-safe','0','-i',str(timeline),'-vf','scale=390:844:force_original_aspect_ratio=decrease,pad=390:844:(ow-iw)/2:(oh-ih)/2','-pix_fmt','yuv420p','-threads','1',str(out/'room.mp4')],check=True)
            report={'network':'75 ms base per relay direction; deterministic downstream jitter -18..+15 ms and two consecutive omitted pose updates. WebSocket transport itself remains reliable.','roomRoundTripMs':measured_rtt,'actor':'Authenticated local protocol replay','receiver':'Packed courtyard editor in mobile Chromium software WebGL','wire':self.network,'projectedWorldX':smooth,'intermediateSamples':len(middle),'standingX':[stopped,later],'pausedSamples':paused,'largeCorrection':jump,'afterReconnectX':rendered(),'recordedFrames':len(frames)}
            (out/'displacement.json').write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('output',type=Path)
    Interpolation.output=parser.parse_args().output
    suite=unittest.TestSuite([Interpolation('test_webgl_render_interpolation')])
    raise SystemExit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
