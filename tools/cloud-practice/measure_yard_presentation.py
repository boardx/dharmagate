"""Measure two real Chromium courtyard clients over a loopback WebSocket delay relay."""
import argparse
import hashlib
import asyncio
import json
import math
import shutil
import time
from pathlib import Path
import unittest

from aiohttp import ClientSession, WSMsgType, web
from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect

from test_yard_rooms import YardRoomTest
from yard_room_fixture import PATH


def record_threshold(report,output):
    for profile in report['profiles']:
        for summary in profile['summary'].values():
            summary['within500Ms']=summary['p95Ms'] is not None and summary['p95Ms']<=500
    report['allMeasuredActionsWithin500Ms']=all(
        summary['within500Ms'] for profile in report['profiles'] for summary in profile['summary'].values())
    output.write_text(json.dumps(report,indent=2)+'\n')


class Presentation(YardRoomTest):
    delays=(0,40)
    samples=20
    bundle_file=None
    output=None

    async def relay(self):
        session=ClientSession()
        async def handler(request):
            if not request.path.endswith('/socket'):
                return await self.handle(request)
            upstream=await session.ws_connect(self.origin+request.path,headers={'Cookie':request.headers['Cookie']})
            downstream=web.WebSocketResponse()
            await downstream.prepare(request)
            async def forward(source,target):
                async for frame in source:
                    if frame.type!=WSMsgType.TEXT:continue
                    if self.delay:await asyncio.sleep(self.delay)
                    await target.send_str(frame.data)
            tasks=[asyncio.create_task(forward(a,b)) for a,b in [(upstream,downstream),(downstream,upstream)]]
            try:
                await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
            finally:
                for task in tasks:task.cancel()
                await asyncio.gather(*tasks,return_exceptions=True)
                await upstream.close()
                await downstream.close()
            return downstream
        app=web.Application()
        app.router.add_route('*','/{path:.*}',handler)
        runner=web.AppRunner(app)
        await runner.setup()
        await web.TCPSite(runner,'127.0.0.1',0).start()
        return runner,session,'http://127.0.0.1:'+str(runner.addresses[0][1])

    def test_webgl_presented_actions(self):
        if self.bundle_file is not None:
            self.bundle=self.bundle_file.read_bytes()
        self.enable_movement=True
        self.delay=0
        self.invites['issued-first']='first'
        proxy,upstream,origin=self.call(self.relay())
        self.addCleanup(lambda:self.call(upstream.close()))
        self.addCleanup(lambda:self.call(proxy.cleanup()))
        address=origin+PATH+'?site=DG-23#invite=issued-first'
        # Use independent top-level contexts, low graphics and normal browser clocks.
        self.members['alice']={'alternatives':False}
        sender_browser=self.browser.browser_type.launch(executable_path=shutil.which('chromium'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        self.addCleanup(sender_browser.close)
        desktop=sender_browser.new_context(viewport={'width':600,'height':720},reduced_motion='reduce')
        self.addCleanup(desktop.close)
        desktop.add_cookies([{'name':'yard_fixture_visitor','value':'alice','url':origin}])
        actor=desktop.new_page();actor.goto(address)
        viewer=self.guest('bob',address,reduced_motion='reduce')
        outgoing=[];incoming=[]
        def collect(page,event,frames):
            page.on('websocket',lambda socket:socket.on(event,lambda value:frames.append(json.loads(value))))
        collect(actor,'framesent',outgoing)
        collect(viewer,'framereceived',incoming)
        def attach_timing(page):
            page.evaluate('''() => {
              const WS=WebSocket,stamp=()=>performance.timeOrigin+performance.now();
              const record=(list,data)=>{
                try{const v=JSON.parse(data),pose=v.type==='move'?v.pose:v.type==='state'&&v.person?.id==='alice'?v.person.pose:null;
                  if(pose||v.type==='earth_action'&&v.action==='wave')list.push({time:stamp(),pose:pose||'wave'});
                }catch{}
              };
              window.wire={sent:[],received:[]};
              window.WebSocket=class extends WS{
                constructor(...args){
                  if(new URL(args[0],location.href).host!==location.host)throw Error('Non-local room transport');
                  super(...args);this.addEventListener('message',e=>record(wire.received,e.data));
                }
                send(data){record(wire.sent,data);return super.send(data);}
              };
            }''')
        shader_errors=[]
        for page,name in [(actor,'甲'),(viewer,'乙')]:
            page.context.route(lambda url:not url.startswith(origin+'/'),lambda route:route.abort())
            page.on('console',lambda message:shader_errors.append(message.text) if 'Shader Error' in message.text else None)
            attach_timing(page)
            page.locator('#yard-low-detail').click()
            page.locator('#yard-name').fill(name)
            page.locator('#yard-join').click()
            expect(page.locator('#yard-room')).to_be_visible()
        canvas=actor.locator('#view canvas')
        label=viewer.locator('.yard-avatar-label[data-member=alice]')
        catalog=json.loads((Path(__file__).resolve().parents[2]/'docs/project/3d/earth/building-kits/model-catalog.json').read_text())
        model=next(item for item in catalog['models'] if item['id']==self.layout['template'])
        depth=model['plot'][1]
        def sender_z():
            return self.members['alice']['pose']['v']*depth
        def position_for_run():
            actor.bring_to_front()
            actor.locator('#reset-view').click()
            canvas.focus()
            expect(canvas).to_be_focused()
            actor.keyboard.down('w')
            try:
                actor.wait_for_function("parseFloat(document.querySelector('#coordinates').textContent.split('Z ')[1])<31",timeout=60000)
            finally:actor.keyboard.up('w')
            expect(label).to_be_visible(timeout=15000)
        position_for_run()
        actor.evaluate("""() => {
          const stamp=()=>performance.timeOrigin+performance.now();
          document.addEventListener('keydown',e=>{if(!e.repeat)window.actionAt=stamp()},true);
          document.querySelector('#yard-wave').addEventListener('click',()=>window.actionAt=stamp(),true);
        }""")
        viewer.evaluate("""() => {
          const el=document.querySelector('.yard-avatar-label[data-member=alice]');
          window.arm=kind=>{
            const frames=window.presentedFrames=[];
            window.presentationObserver?.disconnect();
            window.presentationObserver=new MutationObserver(()=>{
              if(el.hidden || (kind==='wave'?!el.dataset.waving:el.dataset.activity!==kind))return;
              const changed=performance.timeOrigin+performance.now();
              requestAnimationFrame(()=>{if(!el.hidden)frames.push({changed,time:performance.timeOrigin+performance.now(),
                activity:el.dataset.activity,visible:!el.hidden,left:el.style.left,top:el.style.top});});
            });
            window.presentationObserver.observe(el,{attributes:true});
          };
        }""")
        report={'scope':'Isolated same-machine Chromium contexts, software WebGL, real input and WebSockets; endpoint is the next animation frame after the visible avatar label updates.','sender':'600x720 desktop, keyboard and pointer','receiver':'390x844 mobile touch emulation; reduced motion and low graphics','profiles':[]}
        report['bundleSha256']=hashlib.sha256(self.bundle).hexdigest()
        self.output.parent.mkdir(parents=True,exist_ok=True)
        for index,delay in enumerate(self.delays):
            self.delay=delay/1000
            if index:position_for_run()
            result={'delayMsPerRelayDirection':delay,'samples':{},'summary':{}}
            report['profiles'].append(result)
            for kind in ('walking','turning','wave'):
                samples=result['samples'][kind]=[]
                for i in range(self.samples):
                    selector='.yard-avatar-label[data-member=alice]'
                    if not label.is_visible():position_for_run()
                    if kind=='wave':
                        viewer.wait_for_function("s=>!document.querySelector(s).dataset.waving",arg=selector)
                    else:
                        actor.wait_for_timeout(650)
                        viewer.wait_for_function("s=>document.querySelector(s).dataset.activity==='standing'",arg=selector)
                    sent_from=len(outgoing);received_from=len(incoming)
                    viewer.evaluate('kind=>arm(kind)',kind)
                    if kind=='wave':
                        actor.locator('#yard-wave').click()
                        started=actor.evaluate('window.actionAt')
                    else:
                        actor.bring_to_front()
                        canvas.focus()
                        expect(canvas).to_be_focused()
                        if kind=='walking':
                            initial_z=sender_z()
                            key='s' if initial_z<30.5 else 'w'
                        else:
                            heading=self.members['alice']['pose']['heading']
                            key='ArrowRight' if 0<heading<=180 else 'ArrowLeft'
                        actor.keyboard.down(key)
                        started=actor.evaluate('window.actionAt')
                        try:
                            if kind=='walking':
                                deadline=time.monotonic()+8
                                while abs(sender_z()-initial_z)<.3:
                                    if time.monotonic()>deadline:raise TimeoutError('Sender did not walk')
                                    actor.wait_for_timeout(15)
                            else:
                                # Limit sender yaw independently of receiver rendering or network delay.
                                # Long waits for the observer used to turn the actor out of sight.
                                deadline=time.monotonic()+8
                                while abs((self.members['alice']['pose']['heading']-heading+180)%360-180)<4:
                                    if time.monotonic()>deadline:raise TimeoutError('Sender did not turn')
                                    actor.wait_for_timeout(15)
                        finally:actor.keyboard.up(key)
                    try:
                        viewer.wait_for_function('t=>presentedFrames.some(f=>f.time>=t)',arg=started,timeout=8000)
                    except PlaywrightTimeout:
                        # Keep missed presentations in the denominator and preserve later trials.
                        state=label.evaluate('el=>({hidden:el.hidden,activity:el.dataset.activity,left:el.style.left,top:el.style.top})')
                        samples.append({'ms':None,'inputAt':started,'noVisibleFrameBeforeTimeoutMs':8000,
                                        'viewAtTimeout':state,'senderPose':self.members['alice'].get('pose')})
                        self.output.write_text(json.dumps(report,indent=2))
                        print('No visible transition',kind,i,state,flush=True)
                        continue
                    seen=viewer.evaluate('t=>presentedFrames.find(f=>f.time>=t)',started)
                    elapsed=round(seen['time']-started,2)
                    self.assertTrue(seen['visible'])
                    self.assertGreaterEqual(elapsed,0)
                    sent=outgoing[sent_from:];received=incoming[received_from:]
                    if kind=='wave':
                        self.assertTrue(any(v.get('type')=='earth_action' and v.get('action')=='wave' for v in sent))
                        self.assertTrue(any(v.get('type')=='earth_action' and v.get('from')=='alice' for v in received))
                        wire={'action':'wave'}
                    else:
                        poses=[v['pose'] for v in sent if v.get('type')=='move']
                        remote=[v['person']['pose'] for v in received if v.get('type')=='state' and v.get('person',{}).get('id')=='alice']
                        matches=[pose for pose in remote if pose in poses]
                        self.assertTrue(matches,(kind,i,poses,remote))
                        wire={'inputKey':key,'matchingSentAndReceivedPose':matches[0]}
                    def event_time(page,direction):
                        return page.evaluate('''([direction,start,pose])=>wire[direction].find(row=>row.time>=start&&
                            (pose==='wave'?row.pose==='wave':['u','v','heading'].every(k=>row.pose?.[k]===pose[k])))?.time''',
                            [direction,started,wire.get('matchingSentAndReceivedPose','wave')])
                    tx=event_time(actor,'sent');rx=event_time(viewer,'received')
                    stages={'keyToSendMs':None if tx is None else round(tx-started,2),
                            'sendToReceiveMs':None if tx is None or rx is None else round(rx-tx,2),
                            'receiveToFrameMs':None if rx is None else round(seen['time']-rx,2)}
                    samples.append({'ms':elapsed,'inputAt':started,'frame':seen,'wire':wire,'stage':stages})
                    self.output.write_text(json.dumps(report,indent=2))
                values=sorted(s['ms'] for s in samples if s['ms'] is not None)
                observed_p95=values[math.ceil(.95*len(values))-1] if values else None
                result['summary'][kind]={'count':len(samples),'visibleFrames':len(values),
                                         'p95Ms':observed_p95 if len(values)==len(samples) else None,
                                         'observedOnlyP95Ms':observed_p95,
                                         'minMs':min(values,default=None),'maxMs':max(values,default=None)}
                print(delay,kind,result['summary'][kind],flush=True)
                self.output.write_text(json.dumps(report,indent=2))
        for page in (actor,viewer):page.locator('#yard-leave').click()
        self.assertEqual(shader_errors,[])
        record_threshold(report,self.output)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--bundle',type=Path,help='Measure this locally frozen editor bundle with the same fixture')
    parser.add_argument('--samples',type=int,default=20)
    parser.add_argument('--delay',type=int,choices=[0,40],action='append',help='Run a specific relay profile')
    args=parser.parse_args()
    if args.samples<2:parser.error('at least two samples required')
    Presentation.bundle_file=args.bundle
    Presentation.delays=args.delay or [0,40]
    Presentation.output=args.output
    Presentation.samples=args.samples
    suite=unittest.TestSuite([Presentation('test_webgl_presented_actions')])
    raise SystemExit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
