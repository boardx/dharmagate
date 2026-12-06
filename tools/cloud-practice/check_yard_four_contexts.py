"""Run the signed yard bundle in four isolated browser contexts against loopback room sockets."""
import argparse
import base64
import hashlib
import json
import unittest
from pathlib import Path

from playwright.sync_api import expect
from test_yard_rooms import YardRoomTest
from yard_room_fixture import PATH


class FourParty(YardRoomTest):
    output = None
    packet_waypoints = False

    def test_webgl_four_contexts(self):
        self.enable_movement = True
        self.invites['issued-first'] = 'first'
        first = self.origin + PATH + '?site=DG-23#invite=issued-first'
        second = self.origin + PATH + '?site=DG-23#invite=issued-second'
        roles = {'alice':'访客甲','bob':'访客乙','watch':'同房旁观','next':'邻房访客'}
        pages, traces, result = {}, {}, {}
        dest = self.output
        dest.mkdir(parents=True,exist_ok=True)

        for key,name in roles.items():
            address=second if key=='next' else first
            page=self.guest(key,address,reduced_motion='no-preference' if self.packet_waypoints else 'reduce')
            if self.packet_waypoints:
                page.set_viewport_size({'width':320,'height':620})
                page.evaluate('''() => {
                  const Native=window.WebSocket;
                  window.WebSocket=class extends Native {
                    constructor(...args){super(...args);if(new URL(args[0],location.href).pathname.endsWith('/socket'))window.yardReplayTransport=this;}
                  };
                }''')
            pages[key]=page
            trace={'received':[],'sent':[]}
            traces[key]=trace
            def attach(socket, trace=trace):
                for event,kind in [('framereceived','received'),('framesent','sent')]:
                    socket.on(event,lambda data,k=kind:trace[k].append(json.loads(data)))
            page.on('websocket',attach)
            self.join(page,name)
            if self.packet_waypoints:
                page.wait_for_function('()=>window.yardReplayTransport?.readyState===WebSocket.OPEN',timeout=5000)
            canvas=page.locator('#view canvas')
            expect(canvas).to_be_visible()
            page.locator('#yard-low-detail').click()
            expect(page.locator('#yard-low-detail')).to_have_attribute('aria-pressed','true')
            renderer=canvas.evaluate("""c=>{const gl=c.getContext('webgl2');
              return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}""")
            self.assertIn('swiftshader',renderer.lower())
            page.evaluate('''() => {
              const data=window.observedYardMotion={};
              new MutationObserver(changes=>{
                for(const change of changes){
                  const el=change.target;
                  if(!el.matches('.yard-avatar-label')||el.hidden)continue;
                  const list=data[el.dataset.member]??=[];
                  const point=[el.style.left,el.style.top,el.dataset.activity];
                  if(point[0]&&JSON.stringify(list.at(-1))!==JSON.stringify(point)&&list.length<512)list.push(point);
                }
              }).observe(document.querySelector('#view'),{subtree:true,attributes:true,attributeFilter:['style','hidden','data-activity']});
            }''')
            print('joined',key,flush=True)
            result[key]={'room':'second' if key=='next' else 'first','renderer':renderer,'movement':{}}
        self.assertEqual(len({id(page.context) for page in pages.values()}),4)

        def camera_image(key):
            page=pages[key]
            page.bring_to_front()
            # Capture the compositor surface without requiring two more layout-stable
            # frames from a background tab. No scene pixels or input geometry are altered.
            clip=page.locator('#view').evaluate('''el=>{
              el.scrollIntoView({block:'center',behavior:'instant'});
              const {x,y,width,height}=el.getBoundingClientRect();
              return {x:x+scrollX,y:y+scrollY,width,height,scale:1};
            }''')
            cdp=page.context.new_cdp_session(page)
            try:
                raw=cdp.send('Page.captureScreenshot',{'format':'png','clip':clip,'captureBeyondViewport':True})
            finally:cdp.detach()
            image=base64.b64decode(raw['data'])
            filename=key+'-scene.png';(dest/filename).write_bytes(image)
            result[key]['scene']={'file':filename,'sha256':hashlib.sha256(image).hexdigest()}

        def movement(actor,receivers):
            p=pages[actor];canvas=p.locator('#view canvas')
            before=dict(self.members[actor]['pose'])
            p.bring_to_front()
            resume=p.locator('#yard-resume-walk')
            if resume.is_visible():resume.click()
            canvas.scroll_into_view_if_needed();canvas.focus()
            expect(canvas).to_be_focused()
            # Drive only the actor's animation timestamps. Real keys, collisions, GPU
            # rendering, socket sends, receiver RAFs and network timers stay on their normal paths.
            p.evaluate("""() => {
              const native=window.requestAnimationFrame, cancel=window.cancelAnimationFrame;
              const queue=new Map();let id=0,now=performance.now();
              window.requestAnimationFrame=cb=>{queue.set(--id,cb);return id;};
              window.cancelAnimationFrame=handle=>{if(!queue.delete(handle))cancel.call(window,handle);};
              window.yardFrames=n=>{for(let i=0;i<n;i++){now+=1000/30;const work=[...queue.values()];queue.clear();for(const cb of work)cb(now);}};
              window.restoreYardFrames=()=>{window.requestAnimationFrame=native;window.cancelAnimationFrame=cancel;
                for(const cb of queue.values())native.call(window,cb);queue.clear();};
            }""")
            p.keyboard.down('w')
            try:
                for _ in range(70):
                    p.evaluate('yardFrames(4)')
                    p.wait_for_timeout(150)
                    if self.members[actor]['pose']['v']*72<=29:break
                else:self.fail((actor,before,self.members[actor]['pose'],p.locator('#coordinates').inner_text()))
            finally:
                p.keyboard.up('w')
                p.evaluate('()=>{yardFrames(12);restoreYardFrames()}')
            for receiver in receivers:
                badge=pages[receiver].locator('#view [data-member="'+actor+'"]')
                expect(badge).to_be_visible()
                observed=pages[receiver].evaluate('id=>observedYardMotion[id]||[]',actor)
                coords={tuple(row[:2]) for row in observed}
                self.assertGreaterEqual(len(coords),2,(actor,receiver,observed))
                result[receiver].setdefault('projectedMotion',{})[actor]=observed
            # On a throttled background page the decorative gait may redraw only
            # when it is shown. Verify the actual stopped pose in every live room socket.
            p.wait_for_timeout(600)
            final=dict(self.members[actor]['pose'])
            p.wait_for_timeout(400)
            self.assertEqual(self.members[actor]['pose'],final)
            print('walked',actor,before,final,flush=True)
            self.assertGreater((before['v']-final['v'])*72,4)
            for key in roles:
                states=[frame['person']['pose'] for frame in traces[key]['received'] if frame.get('type')=='state'
                    and frame.get('person',{}).get('id')==actor]
                record={'receivedPoses':len(states),'lastReceivedPose':states[-1] if states else None}
                result[key]['movement'][actor]=record
                if key=='next':
                    self.assertFalse(states)
                    expect(pages[key].locator('#view [data-member="'+actor+'"]')).to_have_count(0)
                else:
                    self.assertTrue(any((before['v']-s['v'])*72>4 for s in states))
                    self.assertEqual(states[-1],final,(actor,key,states[-1],final))
                if key==actor:record.update(start=before,end=final)
                if key in receivers:record['visibleTranslationMeasured']=True

        def replay_movement(actor,receivers):
            if not self.packet_waypoints:
                return movement(actor,receivers)
            # This replay drives known positions through the socket opened by the signed
            # browser client. The default run exercises keyboard movement separately.
            start=dict(self.members[actor]['pose'])
            for x in [-1.05,-.10,.85]:
                pose={'u':round(x/72,6),'v':round(29/72,6),'heading':0}
                pages[actor].evaluate("pose=>yardReplayTransport.send(JSON.stringify({type:'move',pose}))",pose)
                for receiver in receivers:
                    p=pages[receiver]
                    p.bring_to_front()
                    measured=p.wait_for_function('''([actor,x])=>{
                      const view=document.querySelector('#view'),el=view.querySelector('[data-member="'+actor+'"]');
                      if(!el||el.hidden||!el.style.left)return false;
                      const projected=(parseFloat(el.style.left)-view.clientWidth/2)*10*Math.tan(Math.PI*24/180)/view.clientHeight;
                      return Math.abs(projected-x)<.05?{x:projected,left:el.style.left}:false;
                    }''',arg=[actor,x],timeout=25000).json_value()
                    result[receiver].setdefault('waypointSamples',{}).setdefault(actor,[]).append(measured)
            final=dict(self.members[actor]['pose'])
            self.assertEqual(final,pose)
            for key in roles:
                received=[frame['person']['pose'] for frame in traces[key]['received']
                          if frame.get('type')=='state' and frame.get('person',{}).get('id')==actor]
                if key=='next':
                    self.assertFalse(received)
                    expect(pages[key].locator('#view [data-member="'+actor+'"]')).to_have_count(0)
                else:
                    self.assertIn(final,received)
                result[key]['movement'][actor]={'receivedPoses':len(received),'lastReceivedPose':received[-1] if received else None}
                if key==actor:result[key]['movement'][actor].update(start=start,end=final)
            print('verified three real socket and rendered waypoints',actor,flush=True)

        for key,page in pages.items():
            roster=page.locator('#yard-people [data-member]')
            expect(roster).to_have_count(1 if key=='next' else 3)
            result[key]['roster']=sorted(roster.evaluate_all('(nodes)=>nodes.map(n=>n.dataset.member)'))
            self.assertEqual(result[key]['roster'],['next'] if key=='next' else ['alice','bob','watch'])
        replay_movement('alice',['bob','watch'])
        camera_image('bob')
        pages['alice'].bring_to_front()
        pages['alice'].locator('#reset-view').click()
        replay_movement('bob',['alice','watch'])
        for key in ['alice','watch','next']:camera_image(key)

        a,b,w,n=[pages[k] for k in ['alice','bob','watch','next']]
        a.bring_to_front()
        a.locator('#yard-wave').click()
        for p in [a,b,w]:expect(p.locator('#yard-log')).to_contain_text('访客甲 打了个招呼')
        self.clock_offset+=2
        a.locator('#yard-people [data-member=bob]').click()
        a.locator('#yard-greet').click()
        expect(a.locator('#yard-greeting-status')).to_have_text('已向 访客乙 发送问候。')
        expect(b.locator('#yard-log')).to_contain_text('访客甲 向你问候')
        for p,message in [(a,'甲发送的同房消息'),(n,'邻房独立消息')]:
            p.bring_to_front()
            p.locator('#yard-text').fill(message)
            p.locator('#yard-chat button').click()
            expect(p.locator('#yard-chat-send-status')).to_have_text('消息已发送。')
        for p in [a,b,w]:expect(p.locator('#yard-log')).to_contain_text('甲发送的同房消息')
        self.clock_offset+=2
        a.bring_to_front()
        a.locator('#yard-lotus').click()
        expect(a.locator('#yard-lotus-confirm')).to_have_text('确认免费赠给 访客乙')
        a.locator('#yard-lotus-confirm').click()
        expect(a.locator('#yard-private-status')).to_have_text('已私下送莲花给 访客乙')
        expect(b.locator('#yard-private-status')).to_have_text('收到 访客甲 私下送来的莲花。')

        for key,p in pages.items():
            lines=p.locator('#yard-log li').all_text_contents()
            inside=key!='next'
            for text,show in [('访客甲 打了个招呼',inside),('访客甲 向你问候',key=='bob'),
                              ('甲发送的同房消息',inside),('邻房独立消息',not inside)]:
                self.assertEqual(sum(text in line for line in lines),int(show),(key,text,lines))
            types=[frame['type'] for frame in traces[key]['received']]
            for event,show in [('earth_action',inside),('yard_greeting',key=='bob'),('yard_greet_receipt',key=='alice'),
                              ('yard_lotus',key in ('alice','bob'))]:
                self.assertEqual(types.count(event),int(show),(key,event))
            chat=[frame['text'] for frame in traces[key]['received'] if frame['type']=='chat']
            self.assertEqual(chat,['甲发送的同房消息'] if inside else ['邻房独立消息'])
            private=p.locator('#yard-private-status').inner_text()
            greeting=p.locator('#yard-greeting-status').inner_text()
            if key in ('watch','next'):self.assertEqual([private,greeting],['',''])
            self.assertTrue(all(f.get('room') in (None,result[key]['room']) for f in traces[key]['received']))
            result[key].update(log=lines,privateGift=private,senderGreeting=greeting,
                receivedCounts={k:types.count(k) for k in ['earth_action','yard_greeting','yard_greet_receipt','chat','yard_lotus']})
            filename=key+'-socket.json'
            data=json.dumps(traces[key],ensure_ascii=False,separators=(',',':')).encode()
            (dest/filename).write_bytes(data)
            result[key]['socket']={'file':filename,'sha256':hashlib.sha256(data).hexdigest()}
        (dest/'summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir',required=True,type=Path)
    parser.add_argument('--packet-waypoints',action='store_true',help='verify three known socket endpoints after interpolation in each receiving browser')
    args=parser.parse_args()
    FourParty.output=args.output_dir
    FourParty.packet_waypoints=args.packet_waypoints
    suite=unittest.TestSuite([FourParty('test_webgl_four_contexts')])
    raise SystemExit(0 if unittest.TextTestRunner().run(suite).wasSuccessful() else 1)
