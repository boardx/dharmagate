"""Run with Python, Playwright, aiohttp, Chromium, and the installed apps/web lockfile dependencies.
The actual editor bundle connects only to a loopback invite and WebSocket fixture.
"""
import asyncio
import io
import math
import os
import json
from pathlib import Path
import sqlite3
import tempfile
import shutil
import subprocess
import threading
import time
import unittest
from aiohttp import web
from yard_social import YardSocial
from yard_room_fixture import PATH, YardRoomFixture
from PIL import Image, ImageChops
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


class YardDispatchTest(unittest.IsolatedAsyncioTestCase):
    async def test_room_binding_sender_binding_and_duplicate_private_delivery(self):
        service=YardSocial('first')
        names={'alice':'甲','bob':'乙','observer':'旁观者'}
        delivery=[]
        async def send(recipient,message):
            delivery.append((recipient,message))
            return True
        command={'type':'yard_lotus','requestId':'one','to':'bob','sender':'observer'}
        await service.dispatch('alice',dict(command,room='second'),names,send)
        await service.dispatch('unknown',command,names,send)
        self.assertEqual(delivery,[])
        await service.dispatch('alice',command,names,send)
        await service.dispatch('alice',command,names,send)
        self.assertEqual([recipient for recipient,_ in delivery],['bob','alice'])
        self.assertTrue(all(msg['sender']=='alice' and msg['room']=='first' for _,msg in delivery))
        delivery.clear()
        await service.dispatch('alice',dict(command,to='other-room-member'),names,send)
        self.assertEqual(delivery,[('alice',{'type':'earth_receipt','room':'first','code':'YARD_TARGET_UNAVAILABLE'})])

    async def test_directed_greeting_binds_sender_room_and_target_and_replays_only_confirmation(self):
        clock=[0.]
        service=YardSocial('first',lambda:clock[0])
        names={'a':'甲','b':'乙','c':'丙'}
        delivery=[]
        async def deliver(who,event):
            delivery.append((who,event))
            return True
        req={'type':'yard_greet','requestId':'a'*32,'to':'b','from':'c'}
        for sender,cmd in [('not-in-room',req),('a',dict(req,room='elsewhere')),('a',dict(req,requestId='?'))]:
            await service.dispatch(sender,cmd,names,deliver)
        self.assertEqual(delivery,[])
        await service.dispatch('a',req,names,deliver)
        self.assertEqual(delivery[0],('b',dict(type='yard_greeting',room='first',to='b',requestId='a'*32,**{'from':'a'})))
        await service.dispatch('a',req,names,deliver)
        self.assertEqual(delivery[1],delivery[2])
        self.assertEqual(delivery[2][0],'a')
        await service.dispatch('a',dict(req,to='c'),names,deliver)
        self.assertEqual(len(delivery),3)
        await service.dispatch('a',dict(req,requestId='c'*32,to='c'),names,deliver)
        self.assertEqual(delivery[-1][1]['code'],'cooldown')
        clock[0]+=1.1
        pending=asyncio.Event()
        unblock=asyncio.Event()
        async def slow(who,event):
            if event['type']=='yard_greeting':
                pending.set()
                await unblock.wait()
            return await deliver(who,event)
        cmd=dict(req,requestId='b'*32,to='c')
        task=asyncio.create_task(service.dispatch('a',cmd,names,slow))
        await pending.wait()
        await service.dispatch('a',cmd,names,slow)
        unblock.set()
        await task
        self.assertEqual(sum(who=='c' and msg['type']=='yard_greeting' for who,msg in delivery),1)

    async def test_concurrent_chat_order_and_waiting_socket_replacement(self):
        service=YardSocial('room')
        names={'a':'甲','b':'乙','c':'丙'}
        log={name:[] for name in names}
        pause=asyncio.Event();resume=asyncio.Event()
        async def deliver(who,event):
            if event.get('text')=='first' and who=='b':
                pause.set();await resume.wait()
            log[who].append(event['text']);return True
        async def post(sender,text):
            await service.dispatch(sender,{'type':'chat','requestId':text,'text':text},names,deliver)
        first=asyncio.create_task(post('a','first'))
        await pause.wait()
        second=asyncio.create_task(post('b','second'))
        stale=asyncio.create_task(post('c','old socket'))
        await asyncio.sleep(0)
        service.leave('c')
        resume.set()
        await asyncio.gather(first,second,stale)
        self.assertEqual(log,{name:['first','second'] for name in names})

    async def test_chat_stalled_or_broken_peer_does_not_block_healthy_visitors(self):
        room=YardSocial('first')
        names={'slow':'慢','broken':'离线','a':'甲','b':'乙'}
        seen={'a':[],'b':[]}
        ready=asyncio.Event()
        async def send(to,event):
            if to=='slow' and event['text']=='一':
                await asyncio.Event().wait()
            if to=='broken':
                raise ConnectionResetError('closed')
            if to in seen:
                seen[to].append(event['text'])
                if all(seen.values()):
                    ready.set()
            return True
        async def post(sender,text):
            await room.dispatch(sender,{'type':'chat','requestId':text,'text':text},names,send)
        first=asyncio.create_task(post('a','一'))
        await asyncio.wait_for(ready.wait(),timeout=1)
        second=asyncio.create_task(post('b','二'))
        await asyncio.wait_for(asyncio.gather(first,second),timeout=4)
        self.assertEqual(seen,{'a':['一','二'],'b':['一','二']})

    async def test_lotus_reservation_is_room_principal_target_and_epoch_bound_across_reconnect(self):
        now=[0.]
        service=YardSocial('first',lambda:now[0])
        names={'a':'甲','b':'乙','c':'丙'}
        cmd={'type':'yard_lotus','to':'b','epoch':service.lotus_epoch,'requestId':'b'*32}
        events=[];received=asyncio.Event();release=asyncio.Event()
        async def send(who,event):
            events.append((who,event))
            if who=='b':
                received.set();await release.wait()
            return True
        sending=asyncio.create_task(service.dispatch('a',cmd,names,send))
        await received.wait()
        await service.dispatch('a',cmd,names,send)
        await service.dispatch('a',dict(cmd,to='c'),names,send)
        await service.dispatch('a',dict(cmd,room='second'),names,send)
        self.assertEqual([who for who,_ in events],['b'])
        release.set();await sending
        service.leave('a')
        now[0]=90
        await service.dispatch('a',cmd,{'a':'甲'},send)
        self.assertEqual([who for who,_ in events],['b','a','a'])
        # A fresh host incarnation cannot interpret an old retry as a new gift.
        other=YardSocial('first')
        await other.dispatch('a',cmd,names,send)
        self.assertEqual(len(events),3)
        now[0]=121
        await service.dispatch('a',dict(cmd,to='missing',requestId='c'*32),names,send)
        self.assertNotIn(('a','b'*32),service.lotus_receipts)
        self.assertEqual(events[-1][1]['code'],'unavailable')

    async def test_lotus_ambiguous_write_only_replays_uncertain_status_to_sender(self):
        service=YardSocial('first')
        command={'type':'yard_lotus','to':'b','epoch':service.lotus_epoch,'requestId':'1'*32}
        deliveries=[]
        async def fail_after_write(who,event):
            deliveries.append((who,event))
            if who=='b':
                raise ConnectionResetError('simulated after write')
            return True
        names={'a':'甲','b':'乙','c':'旁观'}
        await service.dispatch('a',command,names,fail_after_write)
        service.leave('a')
        await service.dispatch('a',command,names,fail_after_write)
        self.assertEqual([who for who,_ in deliveries],['b','a','a'])
        self.assertEqual([event.get('code') for _,event in deliveries],[None,'uncertain','uncertain'])

    async def test_unresponsive_lotus_recipient_releases_dispatch_and_preserves_reservation(self):
        service=YardSocial('first')
        command={'type':'yard_lotus','to':'b','epoch':service.lotus_epoch,'requestId':'2'*32}
        delivered=[]
        async def stalled(who,event):
            delivered.append((who,event.get('code')))
            if who=='b':
                await asyncio.Event().wait()
            return True
        names={'a':'甲','b':'乙'}
        await asyncio.wait_for(service.dispatch('a',command,names,stalled),timeout=8)
        await service.dispatch('a',command,names,stalled)
        self.assertEqual(delivered,[('b',None),('a','uncertain'),('a','uncertain')])

    async def test_report_accepts_only_required_fields_and_has_no_member_read_command(self):
        records=[];sent=[]
        async def save(row):records.append(row)
        async def deliver(who,event):sent.append((who,event));return True
        service=YardSocial('room',save_report=save)
        names={'a':'甲','b':'乙','c':'旁观者'}
        cmd={'type':'yard_report','to':'b','requestId':'b'*32,'reason':'spam'}
        for invalid in [dict(cmd,to='a'),dict(cmd,to='elsewhere'),dict(cmd,reason='raw transcript'),
                        dict(cmd,text='private chat'),dict(cmd,reporter='c'),dict(cmd,room='adjacent')]:
            await service.dispatch('a',invalid,names,deliver)
        await service.dispatch('outsider',cmd,names,deliver)
        await YardSocial('room').dispatch('a',cmd,names,deliver)
        self.assertEqual(records,[])
        await service.dispatch('a',cmd,names,deliver)
        await service.dispatch('a',cmd,names,deliver)
        self.assertEqual(records,[{'room':'room','reporter':'a','subject':'b','reason':'spam'}])
        before=len(sent)
        for visitor in ['a','b','c']:
            for op in ['yard_report_get','yard_report_list','yard_report_receipt']:
                await service.dispatch(visitor,{'type':op,'requestId':'b'*32},names,deliver)
        self.assertEqual(len(sent),before)
        self.assertTrue(all(who=='a' and 'reason' not in event and 'subject' not in event for who,event in sent))


class YardRoomTest(YardRoomFixture, unittest.TestCase):
    def setUp(self):
        driver = sync_playwright().start()
        self.addCleanup(driver.stop)
        args=(['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
              if self._testMethodName.startswith('test_webgl_') else ['--disable-webgl'])
        self.browser = driver.chromium.launch(executable_path=shutil.which('chromium'),args=args)
        self.addCleanup(self.browser.close)
        subprocess.run(['node','apps/web/tools/build-earth-yard.mjs'],cwd=ROOT,check=True)
        self.bundle=(ROOT/'apps/web/dist/earth-yard/editor.js').read_bytes()
        catalog=json.loads((ROOT/'docs/project/3d/earth/building-kits/model-catalog.json').read_text())
        self.layout={'version':1,'template':catalog['models'][0]['id'],'items':[]}
        self.html = subprocess.check_output(['node','--input-type=module','-e',"""
          import {builderPage} from './apps/web/src/earth/builder-page.mjs';
          process.stdout.write(builderPage({id:'DG-23',name:'法鼓山',english:'Dharma Drum Mountain'}));
        """],cwd=ROOT,text=True)
        report_directory=None
        if self._testMethodName=='test_webgl_private_safety_state_and_minimal_report':
            directory=tempfile.TemporaryDirectory()
            self.addCleanup(directory.cleanup)
            report_directory=directory.name
            self.report_database=Path(report_directory)/'yard-reports.sqlite3'
        self.init_rooms(report_directory=report_directory,enable_movement=self._testMethodName in {
            'test_webgl_private_social_from_entry_through_walk_and_leave','test_webgl_chat_pauses_scene_input',
            'test_webgl_avatar_activity_and_sightlines'})
        self.loop=asyncio.new_event_loop()
        thread=threading.Thread(target=self.loop.run_forever,daemon=True)
        thread.start()
        async def listen():
            app=self.create_app()
            self.runner=web.AppRunner(app)
            await self.runner.setup()
            await web.TCPSite(self.runner,'127.0.0.1',0).start()
            return self.runner.addresses[0][1]
        port=self.call(listen())
        self.origin=f'http://127.0.0.1:{port}'
        def stop():
            self.call(self.runner.cleanup())
            self.loop.call_soon_threadsafe(self.loop.stop)
            thread.join()
            self.loop.close()
        self.addCleanup(stop)

    def call(self,coroutine):
        return asyncio.run_coroutine_threadsafe(coroutine,self.loop).result(timeout=10)

    def guest(self,identity,address,alternatives=False,reduced_motion=None,probe=False):
        self.members[identity]={'alternatives':alternatives}
        context=self.browser.new_context(is_mobile=True,has_touch=True,reduced_motion=reduced_motion,viewport={'width':390,'height':844})
        context.add_cookies([{'name':'yard_fixture_visitor','value':identity,'url':self.origin}])
        self.addCleanup(context.close)
        page=context.new_page()
        if probe:page.add_init_script(path=ROOT/'tools/cloud-practice/scene_lifecycle.js')
        page.goto(address)
        return page

    @staticmethod
    def join(page,name):
        page.locator('#yard-name').fill(name)
        page.locator('#yard-join').tap()
        expect(page.locator('#yard-room')).to_be_visible()

    def test_invitation_preview_binds_meeting_point_without_joining(self):
        sources=json.loads((ROOT/'docs/project/3d/earth/building-kits/model-catalog.json').read_text())['models']
        for language,index in [('zh',0),('en',1)]:
            model=sources[index]
            self.layout={**self.layout,'template':model['id']}
            identity='preview-'+language
            address=self.origin+PATH+'?site=DG-23&lang='+language+'&point=spoof&room=spoof#invite=issued-second'
            page=self.guest(identity,address)
            preview=page.locator('#yard-invitation-context')
            expected=['Dharma Drum Mountain','Area: invited courtyard','arrival ring','Outside the room'] if language=='en' else ['法鼓山','片区：固定邀请院落','步行起点的地面圆环','尚未加入']
            x,_,z=model['spawn']
            for value in [*expected,'second',f'(X {x}, Z {z})']:
                expect(preview).to_contain_text(value)
            self.assertNotIn('spoof',preview.inner_text())
            if folder:=os.environ.get('DG_INVITE_PREVIEW_EVIDENCE'):
                Path(folder).mkdir(parents=True,exist_ok=True)
                (Path(folder)/(language+'.txt')).write_text(preview.inner_text())
                preview.screenshot(path=str(Path(folder)/(language+'.png')))
            self.assertNotIn(identity,self.rooms['second'])
            self.assertFalse(any(event[:2]==(identity,'join') for event in self.log))
            self.join(page,identity)
            expect(preview).to_contain_text('Joined' if language=='en' else '已加入')
            page.locator('#yard-leave').tap()
            expect(preview).to_contain_text(expected[-1])
            page.goto(address+'&invite=extra')
            expect(page.locator('#yard-status')).to_contain_text('incomplete' if language=='en' else '不完整')
            expect(page.locator('#yard-join')).to_be_hidden()
            self.assertNotIn('(X ',preview.inner_text())
            page.goto(address.replace('issued-second','expired'))
            expect(page.locator('#yard-status')).to_contain_text('expired' if language=='en' else '过期')
            expect(preview).to_contain_text(expected[0])
            self.assertNotIn('(X ',preview.inner_text())
            self.assertEqual(page.locator('header a').get_attribute('href'),'/monastery/earth/globe?site=DG-23')

    def test_owner_room_invite_and_public_layout_share_never_forward_room_parameters(self):
        creator=self.guest('sender',self.origin+PATH+'?site=DG-23&lang=en&room=private-number&account=private-user')
        creator.locator('#share').tap()
        shared=urlsplit(creator.locator('#share-link').input_value())
        self.assertEqual(shared.query,'site=DG-23&lang=en')
        self.assertTrue(shared.fragment.startswith('yard='))
        creator.locator('#yard-account > summary').tap()
        creator.locator('#yard-invite-create').tap()
        expect(creator.locator('#yard-invite-row')).to_be_visible()
        invitation=creator.locator('#yard-invite-link').input_value()
        self.assertEqual(urlsplit(invitation).query,shared.query)
        self.assertEqual(urlsplit(invitation).fragment,'invite=issued-first')
        fresh=self.browser.new_context(is_mobile=True,has_touch=True,viewport={'width':320,'height':568})
        self.addCleanup(fresh.close)
        fresh.grant_permissions([],origin=self.origin)
        recipient=fresh.new_page()
        sockets=[];requests=[]
        recipient.on('websocket',lambda ws:sockets.append(ws.url))
        recipient.on('request',lambda req:requests.append(req.url))
        recipient.goto(invitation)
        preview=recipient.locator('#yard-invitation-context')
        expect(preview).to_be_in_viewport(ratio=1)
        expect(preview).to_contain_text('Dharma Drum Mountain')
        expect(preview).to_contain_text('after invitation verification')
        expect(recipient.locator('#yard-login')).to_be_visible()
        self.assertEqual(fresh.cookies(),[])
        self.assertEqual(recipient.evaluate("Promise.all(['geolocation','camera','microphone'].map(async name=>(await navigator.permissions.query({name})).state))"),['denied']*3)
        self.assertFalse(sockets)
        self.assertFalse(any('private-number' in url or 'private-user' in url or 'issued-first' in urlsplit(url).query for url in requests))
        print(json.dumps({'ownerInviteQuery':shared.query,'signedFragmentOnly':True,'unverifiedArea':preview.inner_text(),
                          'senderPrivateFieldsForwarded':False,'autoOpenedSockets':len(sockets)}))

    def test_mobile_invite_location_and_verified_room_are_visible_on_entry(self):
        room='development-room-'+('a'*64)
        self.invites['long-invite']=room
        for language in ('zh','en'):
            context=self.browser.new_context(viewport={'width':320,'height':568},is_mobile=True,has_touch=True)
            self.addCleanup(context.close)
            page=context.new_page()
            address=self.origin+PATH+'?site=DG-23&lang='+language+'&room=unverified#invite=long-invite'
            page.goto(address)
            preview=page.locator('#yard-invitation-context')
            expect(preview).to_have_attribute('lang','en' if language=='en' else 'zh-CN')
            expect(preview).to_contain_text('Dharma Drum Mountain' if language=='en' else '法鼓山')
            expect(preview).to_contain_text('after invitation verification' if language=='en' else '核对邀请后显示房号')
            self.assertNotIn(room,preview.inner_text())
            self.assertNotIn('unverified',preview.inner_text())
            expect(preview).to_be_in_viewport(ratio=1)
            anon=preview.inner_text()
            identity='fresh-'+language
            self.members[identity]={'alternatives':False}
            context.add_cookies([{'name':'yard_fixture_visitor','value':identity,'url':self.origin}])
            page.reload()
            expect(preview).to_contain_text(room)
            expect(preview).to_contain_text('Outside the room' if language=='en' else '尚未加入')
            expect(preview).to_be_in_viewport(ratio=1)
            bounds=preview.evaluate("""e=>({left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,
                viewport:innerWidth,scrollY,wrap:e.scrollWidth<=e.clientWidth})""")
            self.assertEqual(bounds['scrollY'],0)
            self.assertEqual(bounds['viewport'],320)
            self.assertGreaterEqual(bounds['left'],0)
            self.assertLessEqual(bounds['right'],320)
            self.assertTrue(bounds['wrap'])
            self.assertFalse(self.log)
            if folder:=os.environ.get('DG_INVITE_PREVIEW_EVIDENCE'):
                dest=Path(folder);dest.mkdir(parents=True,exist_ok=True)
                page.screenshot(path=str(dest/(language+'-entry.png')))
                (dest/(language+'-entry.json')).write_text(json.dumps({'anonymous':anon,'verified':preview.inner_text(),
                    'bounds':bounds},ensure_ascii=False,indent=2)+'\n')
            context.close()

    def test_login_tab_returns_to_fixed_invitation_or_public_solo_page(self):
        # The shared local main-site login issues the session used by the actual room lease.
        preview=subprocess.Popen(['node','tools/cloud-practice/steward-preview.mjs','--fixture-accounts'],cwd=ROOT,
            env={**os.environ,'PORT':'0','DG_STEWARD_YARD_SESSIONS':'1'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(preview.stdout.close)
        self.addCleanup(preview.wait)
        self.addCleanup(preview.terminate)
        target=urlsplit(preview.stdout.readline().strip())
        self.account_origin=f'{target.scheme}://{target.netloc}'
        context=self.browser.new_context(is_mobile=True,has_touch=True,viewport={'width':390,'height':844})
        self.addCleanup(context.close)
        self.members['pretender']={'alternatives':False}
        endpoint=self.origin+'/api/earth/yard/redeem'
        self.assertEqual(context.request.post(endpoint,data={'token':'issued-second'},
            headers={'Cookie':'yard_fixture_visitor=pretender; dg_steward_dev='+'a'*36}).status,401)
        self.assertEqual(context.request.get(self.account_origin+'/development/yard-session').status,401)
        page=context.new_page()
        requested=[]
        def track(request):
            if urlsplit(request.url).path.endswith('/login') and request.method=='GET':
                requested.append((request.url,request.all_headers().get('referer')))
        context.on('request',track)
        original=self.origin+PATH+'?site=DG-23&lang=en#invite=issued-second'
        page.goto(original)
        page.locator('#yard-name').fill('Returning')
        signin=page.locator('#yard-login')
        expect(signin).to_be_visible()
        with context.expect_page() as opened:
            signin.tap()
        popup=opened.value
        popup.get_by_role('button',name='Sign in as local test applicant').click()
        expect(popup.locator('body')).to_contain_text('Signed in. Return')
        self.assertEqual(requested,[(self.origin+'/en/login',None),(self.account_origin+'/en/login',None)])
        popup.close()
        page.bring_to_front()
        # Desktop/headless visibility and real mobile task switching can deliver different events.
        retry=page.locator('#yard-invite-retry')
        if retry.is_visible():retry.click()
        expect(page.locator('#yard-invitation-context')).to_contain_text('Room second')
        self.assertEqual(page.url,original)
        expect(page.locator('#yard-name')).to_have_value('Returning')
        self.assertFalse(self.log)
        self.join(page,'Returning')
        self.assertEqual([value for value in self.log if value[1]=='join'],[('local-demo','join','second')])
        page.locator('#yard-leave').tap()
        solo=page.locator('#yard-solo')
        path='/monastery/earth/sites/DG-23?lang=en'
        self.assertEqual(solo.get_attribute('href'),path)
        solo.tap()
        expect(page.locator('h1')).to_contain_text('Dharma Drum')
        self.assertEqual(page.url,self.account_origin+path)
        self.assertNotIn('local-demo',self.rooms['second'])
        # An expired invitation still takes the user back to the original public location.
        page.goto(original.replace('issued-second','expired'))
        expect(page.locator('#yard-status')).to_contain_text('expired')
        expect(page.locator('#yard-join')).to_be_hidden()
        page.locator('#yard-solo').tap()
        expect(page.locator('h1')).to_contain_text('Dharma Drum')
        context.clear_cookies(name='dg_steward_dev')
        page.goto(original)
        expect(signin).to_be_visible()
        with context.expect_page() as canceled:
            signin.tap()
        page.bring_to_front()
        page.locator('#yard-solo').tap()
        expect(page.locator('h1')).to_contain_text('Dharma Drum')
        canceled.value.get_by_role('button',name='Sign in as local test applicant').click()
        canceled.value.close()
        self.assertEqual(page.url,self.account_origin+path)
        self.assertEqual(len([value for value in self.log if value[1]=='join']),1)

        print(json.dumps({'loginPaths':[urlsplit(url).path for url,_ in requested],
            'inviteRefererSent':any(referer is not None for _,referer in requested),
            'confirmedJoins':[list(event) for event in self.log if event[1]=='join'],
            'cancelDestination':urlsplit(page.url).path,'unknownSessionStatus':401},ensure_ascii=False),flush=True)

    def test_rejoin_roster_draft_capacity_and_expired_lease(self):
        self.invites['issued-first']='first'
        invite=self.origin+PATH+'?site=DG-23#invite=issued-first'
        alice=self.guest('alice',invite)
        bob=self.guest('bob',invite)
        self.join(alice,'甲')
        bob.clock.install()
        self.join(bob,'乙')
        expect(bob.locator('#yard-people')).to_contain_text('甲')
        bob.locator('#yard-text').fill('临时断线保留，身份过期清除')
        alice.locator('#yard-people [data-member=bob]').tap()
        self.call(self.rooms['first']['bob'][0].close(code=1011,message=b'local network interruption'))
        expect(alice.locator('#yard-private-status')).to_contain_text('乙 已离开')
        expect(bob.locator('#yard-join')).to_be_visible()
        self.filled=set(range(23))
        bob.locator('#yard-join').tap()
        expect(bob.locator('#yard-status')).to_contain_text('此房间已满。可稍后重试')
        expect(bob.locator('#yard-room-options')).to_be_hidden()
        expect(bob.locator('#yard-solo')).to_be_visible()
        self.filled.clear()
        bob.locator('#yard-join').tap()
        expect(bob.locator('#yard-status')).to_contain_text('已重新进入房间 first，当前名册已同步')
        expect(bob.locator('#yard-text')).to_have_value('临时断线保留，身份过期清除')
        for page in [alice,bob]:
            expect(page.locator('#yard-people [data-member=alice]')).to_contain_text('甲')
            expect(page.locator('#yard-people [data-member=bob]')).to_contain_text('乙')
        bob.route('**/rooms/first/renew',lambda route:route.fulfill(status=401,json={'error':'YARD_LOGIN_REQUIRED'}))
        bob.clock.fast_forward(22001)
        expect(bob.locator('#yard-login')).to_be_visible()
        expect(bob.locator('#yard-text')).to_have_value('')
        expect(bob.locator('#yard-room')).to_be_hidden()
        bob.locator('#yard-invite-retry').tap()
        expect(bob.locator('#yard-join')).to_be_visible()
        self.assertNotIn('bob',self.rooms['first'])
        bob.locator('#yard-join').tap()
        expect(alice.locator('#yard-people [data-member=bob]')).to_contain_text('乙')
        bob.unroute('**/rooms/first/renew')
        bob.route('**/rooms/first/renew',lambda route:route.fulfill(status=404,json={'error':'YARD_INVITE_INACTIVE'}))
        bob.clock.fast_forward(22001)
        expect(bob.locator('#yard-status')).to_contain_text('过期')
        expect(bob.locator('#yard-entry')).to_be_hidden()
        expect(bob.locator('#yard-solo')).to_be_visible()
        expect(alice.locator('#yard-people [data-member=bob]')).to_have_count(0)
        self.assertEqual(self.log.count(('bob','join','first')),3)

    def test_account_tabs_room_replacement_preview_and_signout(self):
        self.invites['issued-first']='first'
        first=self.origin+PATH+'?site=DG-23#invite=issued-first'
        second=first.replace('issued-first','issued-second')
        original=self.guest('alice',first)
        watcher=self.guest('bob',first)
        self.join(original,'甲一')
        self.join(watcher,'乙')
        original.locator('#yard-text').fill('仅原标签可见')
        other=original.context.new_page()
        other.goto(second)
        expect(other.locator('#yard-invitation-context')).to_contain_text('房间 second')
        expect(original.locator('#yard-room')).to_be_visible()
        expect(watcher.locator('#yard-people')).to_contain_text('甲一')
        other.goto(first)
        self.join(other,'甲二')
        expect(original.locator('#yard-room')).to_be_hidden()
        expect(original.locator('#yard-status')).to_contain_text('本页的房间权限已结束')
        expect(original.locator('#yard-text')).to_have_value('')
        expect(original.locator('#yard-log li')).to_have_count(0)
        expect(watcher.locator('#yard-people [data-member=alice]')).to_have_text('甲二')
        self.assertEqual(set(self.rooms['first']),{'alice','bob'})
        other.locator('#yard-text').fill('换区清除')
        original.goto(second)
        expect(original.locator('#yard-invitation-context')).to_contain_text('房间 second')
        expect(other.locator('#yard-room')).to_be_visible()
        self.join(original,'甲三区')
        expect(other.locator('#yard-status')).to_contain_text('本页的房间权限已结束')
        expect(other.locator('#yard-text')).to_have_value('')
        expect(watcher.locator('#yard-people [data-member=alice]')).to_have_count(0)
        watcher.locator('#yard-text').fill('旧房消息')
        watcher.locator('#yard-chat button').tap()
        expect(watcher.locator('#yard-log')).to_contain_text('旧房消息')
        self.assertNotIn('旧房消息',original.locator('#yard-log').inner_text())
        self.assertNotIn('旧房消息',other.locator('#yard-log').inner_text())
        original.locator('#yard-text').fill('注销清除')
        original.context.clear_cookies()
        # Check the actual HTTP lease on the visible-tab event without waiting 22 seconds.
        original.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(original.locator('#yard-login')).to_be_visible()
        expect(original.locator('#yard-text')).to_have_value('')
        expect(original.locator('#yard-room')).to_be_hidden()
        expect(original.locator('#yard-people [data-member]')).to_have_count(0)
        self.assertNotIn('alice',self.rooms['second'])
        self.assertEqual(set(self.rooms['first']),{'bob'})

    def test_webgl_low_bandwidth_mobile_meet_seat_and_leave(self):
        self.invites['issued-first']='first'
        url=self.origin+PATH+'?site=DG-23#invite=issued-first'
        watcher=self.guest('observer',url)
        self.join(watcher,'同伴')
        self.members['mobile']={'alternatives':False}
        context=self.browser.new_context(is_mobile=True,has_touch=True,reduced_motion='reduce',
                                         viewport={'width':390,'height':844})
        self.addCleanup(context.close)
        context.add_cookies([{'name':'yard_fixture_visitor','value':'mobile','url':self.origin}])
        page=context.new_page()
        wire=context.new_cdp_session(page)
        wire.send('Network.enable')
        wire.send('Network.setCacheDisabled',{'cacheDisabled':True})
        profile={'offline':False,'latency':350,'downloadThroughput':96*1024,'uploadThroughput':32*1024,'connectionType':'cellular3g'}
        wire.send('Network.emulateNetworkConditions',profile)
        sent=[]
        wire.on('Network.webSocketFrameSent',lambda event:sent.append(json.loads(event['response']['payloadData'])))
        start=time.monotonic()
        page.goto(url,timeout=90000)
        preview=page.locator('#yard-invitation-context')
        expect(preview).to_contain_text('尚未加入',timeout=30000)
        expect(preview).to_contain_text('房间 first',timeout=30000)
        ready_ms=round((time.monotonic()-start)*1000)
        self.assertNotIn('mobile',self.rooms['first'])
        low=page.locator('#yard-low-detail')
        low.tap()
        expect(low).to_have_attribute('aria-pressed','true')
        dimensions=page.locator('#view canvas').evaluate('(c)=>[c.width,c.getBoundingClientRect().width]')
        self.assertLess(dimensions[0]/dimensions[1],.8)
        self.join(page,'移动访客')
        expect(page.locator('#yard-people')).to_contain_text('同伴')
        expect(watcher.locator('#yard-people')).to_contain_text('移动访客')
        # Hold only the next confirmed seated snapshot, independently of transport throttling.
        snapshot=self.snapshot
        hold=threading.Event()
        self.addCleanup(hold.set)
        async def delayed(room):
            if self.members['mobile'].get('seated') and not hold.is_set():
                await asyncio.to_thread(hold.wait,12)
            await snapshot(room)
        self.snapshot=delayed
        seat=page.locator('#yard-circle-join')
        seat.tap()
        expect(page.locator('#yard-circle')).to_contain_text('等待房间确认就座')
        expect(seat).to_be_disabled()
        expect(seat).to_have_attribute('aria-pressed','false')
        expect(page.locator('#yard-leave')).to_be_enabled()
        hold.set()
        expect(page.locator('#yard-people [data-member=mobile]')).to_have_attribute('data-posture','seated')
        expect(watcher.locator('#yard-people [data-member=mobile]')).to_have_attribute('data-posture','seated')
        expect(seat).to_have_attribute('aria-pressed','true')
        self.assertEqual(sum(frame.get('type')=='circle_join' for frame in sent),1)
        seat.tap()
        expect(watcher.locator('#yard-people [data-member=mobile]')).to_have_attribute('data-posture','standing')
        page.locator('#yard-leave').tap()
        expect(watcher.locator('#yard-people [data-member=mobile]')).to_have_count(0)
        expect(page.locator('#yard-room')).to_be_hidden()
        expect(preview).to_contain_text('尚未加入')
        if folder:=os.environ.get('DG_YARD_WEAK_EVIDENCE'):
            Path(folder).mkdir(parents=True,exist_ok=True)
            data={'network':profile,'viewport':[390,844],'scene':'Chromium software WebGL','coldInvitationReadyMs':ready_ms,
                  'canvasPixels':dimensions[0],'canvasCssWidth':dimensions[1],'outgoingTypes':[v.get('type') for v in sent],
                  'seatedSnapshotHeldByFixture':True,'mobileRemaining': 'mobile' in self.rooms['first']}
            (Path(folder)/'mobile.json').write_text(json.dumps(data,indent=2)+'\n')

    def test_full_room_and_scoped_invitation_through_disconnect_and_leave(self):
        creator=self.guest('sender',self.origin+PATH+'?site=DG-23')
        creator.locator('#yard-account > summary').tap()
        creator.locator('#yard-invite-create').tap()
        expect(creator.locator('#yard-invite-row')).to_be_visible()
        original=creator.locator('#yard-invite-link').input_value()
        self.assertEqual(urlsplit(original).fragment,'invite=issued-first')
        creator.goto(original)
        self.join(creator,'甲')
        recipient=self.guest('recipient',original)
        self.join(recipient,'乙')
        for page in [creator,recipient]:expect(page.locator('#yard-invitation-context')).to_contain_text('first')
        expect(creator.locator('#yard-people')).to_contain_text('乙')
        expect(recipient.locator('#yard-people')).to_contain_text('甲')
        # Two connected authored clients plus 22 isolated capacity fixtures fill the first room.
        other=self.guest('other',original,alternatives=True)
        self.join(other,'丙')
        other.locator('#yard-text').fill('仅属于原房间的草稿')
        self.call(self.rooms['first']['other'][0].close(code=1011,message=b'temporary fixture disconnect'))
        expect(other.locator('#yard-join')).to_have_text('重试进入同游')
        self.filled=set(range(22))
        other.locator('#yard-join').tap()
        expect(other.locator('#yard-status')).to_contain_text('已满')
        self.assertEqual(len(self.rooms['first'])+len(self.filled),24)
        link=other.locator('#yard-room-options a')
        alternate=link.get_attribute('href')
        self.assertEqual(urlsplit(alternate).fragment,'invite=issued-second')
        self.assertEqual(other.url,original)
        link.tap()
        expect(other.locator('#yard-invitation-context')).to_contain_text('second')
        self.join(other,'丙')
        expect(other.locator('#yard-text')).to_have_value('')
        expect(other.locator('#yard-people')).to_contain_text('丙')
        self.assertNotIn('甲',other.locator('#yard-people').inner_text())
        self.assertNotIn('丙',recipient.locator('#yard-people').inner_text())
        creator.locator('#yard-wave').tap()
        expect(recipient.locator('#yard-log')).to_contain_text('甲 打了个招呼')
        creator.locator('#yard-text').fill('同房可见')
        creator.locator('#yard-chat button').tap()
        expect(recipient.locator('#yard-log')).to_contain_text('甲：同房可见')
        self.assertEqual(other.locator('#yard-log').inner_text(),'')
        recipient.locator('#yard-text').fill('我的草稿')
        self.call(self.rooms['first']['recipient'][0].close(code=1011,message=b'temporary fixture disconnect'))
        expect(recipient.locator('#yard-join')).to_have_text('重试进入同游')
        expect(recipient.locator('#yard-join')).to_be_focused()
        recipient.locator('#yard-join').tap()
        expect(recipient.locator('#yard-text')).to_be_focused()
        expect(recipient.locator('#yard-text')).to_have_value('我的草稿')
        expect(recipient.locator('#yard-people')).to_contain_text('甲')
        other.locator('#yard-leave').tap()
        recipient.locator('#yard-leave').tap()
        expect(recipient.locator('#yard-text')).to_have_value('')
        expect(creator.locator('#yard-people')).not_to_contain_text('乙')
        creator.locator('#yard-leave').tap()
        expect(creator.locator('#yard-entry')).to_be_visible()
        self.assertEqual(self.invites['issued-first'],'first')
        self.assertEqual(self.log.count(('recipient','join','first')),2)
        self.assertIn(('other','full','first'),self.log)
        self.assertIn(('other','join','second'),self.log)
        self.assertEqual(self.log.count(('other','join','first')),1)

    def test_webgl_idle_hidden_and_departed_yard(self):
        self.invites['issued-first']='first'
        page=self.guest('alice',self.origin+PATH+'#invite=issued-first',probe=True)
        self.join(page,'甲')
        page.wait_for_timeout(400)
        draws=page.evaluate('sceneProbe.draws')
        self.assertGreater(draws,0)
        page.wait_for_timeout(220)
        self.assertEqual(draws,page.evaluate('sceneProbe.draws'))
        self.assertEqual(page.evaluate('[...sceneProbe.intervals.values()]'),[22000])
        page.locator('#view canvas').focus()
        page.keyboard.down('w')
        page.wait_for_timeout(180)
        page.evaluate('sceneProbe.visibility(true)')
        draws=page.evaluate('sceneProbe.draws')
        self.call(self.snapshot('first'))
        page.wait_for_timeout(250)
        self.assertEqual(draws,page.evaluate('sceneProbe.draws'))
        self.assertNotIn(135,page.evaluate('[...sceneProbe.timeouts.values()]'))
        page.keyboard.up('w')
        page.evaluate('sceneProbe.visibility(false)')
        page.wait_for_timeout(250)
        self.assertGreater(page.evaluate('sceneProbe.draws'),draws)
        page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
        expect(page.locator('#yard-room')).to_be_hidden()
        self.assertEqual(page.evaluate('[...sceneProbe.intervals.values()]'),[])
        self.assertNotIn(135,page.evaluate('[...sceneProbe.timeouts.values()]'))
        page.wait_for_timeout(100)
        self.assertNotIn('alice',self.rooms['first'])
        page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
        expect(page.locator('#yard-join')).to_be_enabled()
        self.assertEqual([ev for ev in self.log if ev[1]=='join'],[('alice','join','first')])
        page.locator('#yard-join').click()
        expect(page.locator('#yard-room')).to_be_visible()
        self.assertEqual(page.evaluate('[...sceneProbe.intervals.values()]'),[22000])
        page.locator('#yard-leave').click()
        self.assertEqual(page.evaluate('[...sceneProbe.intervals.values()]'),[])

    def test_webgl_labels_greetings_and_seated_pose_recovery(self):
        self.invites['issued-first']='first'
        url=self.origin+PATH+'?site=DG-23#invite=issued-first'
        observer=self.guest('observer',url)
        self.join(observer,'访客')
        alice=self.guest('alice',url)
        self.join(alice,'同行')
        bob=self.guest('bob',url,reduced_motion='reduce')
        self.join(bob,'同行')
        canvas=observer.locator('#view canvas')
        expect(canvas).to_be_visible()
        renderer=canvas.evaluate("""canvas=>{const gl=canvas.getContext('webgl2');
          const info=gl.getExtension('WEBGL_debug_renderer_info');
          return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);}""")
        self.assertIn('swiftshader',renderer.lower())
        def badge(id_):return observer.locator('#view .yard-avatar-label[data-member="'+id_+'"]')
        def row(id_):return observer.locator('#yard-people [data-member="'+id_+'"]')
        for who,number in [('alice',1),('bob',2)]:
            expect(badge(who)).to_be_visible()
            expect(badge(who)).to_have_text('同行 #'+str(number))
            expect(row(who)).to_have_text(badge(who).inner_text())
        self.assertLess(badge('alice').bounding_box()['x'],badge('bob').bounding_box()['x'])
        frame=canvas.bounding_box()
        for who in ('alice','bob'):
            box=badge(who).bounding_box()
            self.assertGreaterEqual(box['x'],frame['x']-1)
            self.assertLessEqual(box['x']+box['width'],frame['x']+frame['width']+1)
        def pixels(name):
            # Hide DOM labels for this image comparison so a changed label alone cannot pass.
            shot=canvas.screenshot(style='.yard-avatar-label{visibility:hidden!important}')
            if os.environ.get('YARD_CAPTURE_DIR'):
                dest=Path(os.environ['YARD_CAPTURE_DIR'])
                dest.mkdir(parents=True,exist_ok=True)
                (dest/(name+'.png')).write_bytes(shot)
            return Image.open(io.BytesIO(shot)).convert('RGB')
        standing=pixels('standing')
        alice.locator('#yard-circle-join').tap()
        expect(badge('alice')).to_have_text('同行 #1（静坐）')
        expect(row('alice')).to_have_text(badge('alice').inner_text())
        expect(badge('bob')).to_have_attribute('data-posture','standing')
        seated=pixels('seated')
        if os.environ.get('YARD_CAPTURE_DIR'):
            capture=Path(os.environ['YARD_CAPTURE_DIR'])
            observer.locator('#view').screenshot(path=str(capture/'named-seated-scene.png'))
            observer.locator('#yard-people').screenshot(path=str(capture/'matching-roster.png'))
        self.assertIsNotNone(ImageChops.difference(standing,seated).getbbox())
        bob.locator('#yard-circle-join').tap()
        expect(badge('bob')).to_have_text('同行 #2（静坐）')
        alice.locator('#yard-circle-join').tap()
        expect(badge('alice')).to_have_text('同行 #1')
        expect(row('alice')).to_have_text('同行 #1')
        expect(row('bob')).to_have_text('同行 #2（静坐）')
        self.call(self.rooms['first']['observer'][0].close(code=1011,message=b'fixture reconnect'))
        expect(observer.locator('#view .yard-avatar-label')).to_have_count(0)
        observer.locator('#yard-join').tap()
        expect(badge('alice')).to_have_attribute('data-posture','standing')
        expect(badge('bob')).to_have_attribute('data-posture','seated')
        expect(row('bob')).to_have_text(badge('bob').inner_text())
        self.call(self.rooms['first']['bob'][0].close(code=1011,message=b'fixture participant reconnect'))
        expect(bob.locator('#yard-circle-join')).to_have_attribute('aria-pressed','false')
        bob.locator('#yard-join').tap()
        expect(bob.locator('#yard-circle-join')).to_have_attribute('aria-pressed','true')
        expect(row('bob')).to_have_text('同行 #2（静坐）')
        bob.locator('#yard-circle-join').tap()
        expect(badge('bob')).to_have_text('同行 #2')
        expect(row('bob')).to_have_text('同行 #2')
        restored=pixels('restored')
        self.assertIsNone(ImageChops.difference(standing,restored).getbbox())
        reduced_canvas=bob.locator('#view canvas')
        expect(bob.locator('#view [data-member=alice]')).to_be_visible()
        before_wave=reduced_canvas.screenshot(style='.yard-avatar-label{visibility:hidden!important}')
        alice.locator('#yard-wave').tap()
        expect(observer.locator('#yard-log')).to_contain_text('同行 #1 打了个招呼')
        expect(bob.locator('#yard-log')).to_contain_text('同行 #1 打了个招呼')
        expect(alice.locator('#yard-log')).to_contain_text('同行 #1 打了个招呼')
        expect(badge('alice')).to_have_attribute('data-waving','true')
        expect(badge('bob')).not_to_have_attribute('data-waving','true')
        expect(bob.locator('#view [data-member=alice]')).to_have_attribute('data-waving','true')
        self.assertEqual(before_wave,reduced_canvas.screenshot(style='.yard-avatar-label{visibility:hidden!important}'))
        alice.locator('#yard-leave').tap()
        expect(badge('alice')).to_have_count(0)
        expect(row('alice')).to_have_count(0)
        expect(badge('bob')).to_have_text('同行')
        expect(row('bob')).to_have_text('同行')
        # Move a real WebGL viewer to a different signed invitation, then send a new greeting.
        bob.goto(self.origin+PATH+'?site=DG-23#invite=issued-second')
        self.join(bob,'同行')
        expect(bob.locator('#yard-invitation-context')).to_contain_text('second')
        observer.locator('#yard-wave').tap()
        expect(observer.locator('#yard-log')).to_contain_text('访客 打了个招呼')
        expect(bob.locator('#yard-log')).to_have_text('')
        expect(bob.locator('#view .yard-avatar-label[data-waving]')).to_have_count(0)

    def test_webgl_avatar_activity_and_sightlines(self):
        self.invites['issued-first']='first'
        url=self.origin+PATH+'?site=DG-23#invite=issued-first'
        viewer=self.guest('observer',url,reduced_motion='reduce')
        self.join(viewer,'观察者')
        actor=self.guest('alice',url)
        self.join(actor,'行者')
        canvas=viewer.locator('#view canvas')
        badge=viewer.locator('#view .yard-avatar-label[data-member=alice]')
        row=viewer.locator('#yard-people [data-member=alice]')
        dest=Path(os.environ['YARD_CAPTURE_DIR']) if os.environ.get('YARD_CAPTURE_DIR') else None
        if dest:dest.mkdir(parents=True,exist_ok=True)
        captures={}
        def record(name):
            captures[name]={'activity':badge.get_attribute('data-activity'),'shown':badge.is_visible(),
                            'pose':dict(self.members['alice']['pose'])}
            if dest:viewer.locator('#view').screenshot(path=str(dest/(name+'.png')))
        original=canvas.evaluate('c=>c.width')
        viewer.locator('#yard-low-detail').click()
        expect(viewer.locator('#yard-low-detail')).to_have_attribute('aria-pressed','true')
        self.assertLess(canvas.evaluate('c=>c.width'),original)
        actor_canvas=actor.locator('#view canvas')
        actor_canvas.focus()
        actor.keyboard.down('w')
        try:
            expect(badge).to_have_attribute('data-activity','walking',timeout=10000)
            # Both real visitors start at the same entrance. Walk far enough for the
            # observer's image to contain the whole body, including the feet.
            deadline=time.monotonic()+60
            while self.members['alice']['pose']['v']*72>29.5:
                self.assertLess(time.monotonic(),deadline)
                actor.wait_for_timeout(90)
            expect(badge).to_be_visible()
            record('walking')
        finally:actor.keyboard.up('w')
        expect(badge).to_have_attribute('data-activity','standing')
        record('standing')
        actor.keyboard.down('ArrowLeft')
        try:
            expect(badge).to_have_attribute('data-activity','turning')
            record('turning')
        finally:actor.keyboard.up('ArrowLeft')
        expect(badge).to_have_attribute('data-activity','standing')
        actor.locator('#yard-circle-join').click()
        expect(badge).to_have_attribute('data-activity','seated')
        expect(row).to_contain_text('静坐')
        expect(badge).to_be_visible()
        record('seated')
        actor.locator('#yard-circle-join').click()
        expect(badge).to_have_attribute('data-activity','standing')

        # The second client really joined. Only these sightline probes inject fixed
        # yard-relative positions into the isolated socket, avoiding inaccessible endpoints.
        def place(x,z,name,visible):
            self.members['alice']['pose']={'u':x/72,'v':z/72,'heading':180}
            self.call(self.snapshot('first'))
            expect(badge).to_have_attribute('data-activity','walking')
            if visible:expect(badge).to_be_visible()
            else:expect(badge).to_be_hidden()
            expect(row).to_be_visible()
            record(name)
        place(1.20,28,'near-gate',True)
        place(2.31,22.60,'behind-gate-post',False)
        place(0,22.60,'in-gate-opening',True)
        place(-6.2,17.3,'in-range',True)
        place(-6.3,17.0,'out-of-range',False)
        self.assertEqual(badge.count(),1)
        viewer.locator('#yard-low-detail').click()
        self.assertEqual(canvas.evaluate('c=>c.width'),original)
        actor.locator('#yard-leave').click()
        expect(badge).to_have_count(0)
        expect(row).to_have_count(0)
        if dest:(dest/'avatar-summary.json').write_text(json.dumps(captures,indent=2)+'\n')

    def test_webgl_avatar_and_roster_actions_share_target_and_return_focus(self):
        self.invites['issued-first']='first'
        url=self.origin+PATH+'?site=DG-23#invite=issued-first'
        viewer=self.guest('viewer',url,reduced_motion='reduce')
        self.join(viewer,'观察者')
        others={}
        for identity in ['alice','bob']:
            page=self.guest(identity,url)
            self.join(page,'同行')
            others[identity]=page
        people=viewer.locator('#yard-people')
        row=lambda id_:people.locator('button[data-member='+id_+']')
        label=lambda id_:viewer.locator('#view button[data-member='+id_+']')
        recipient=viewer.locator('#yard-recipient')
        lotus=viewer.locator('#yard-lotus')
        block=viewer.locator('#yard-block')
        close=viewer.locator('#yard-action-return')
        status=viewer.locator('#yard-private-status')
        canvas=viewer.locator('#view canvas')
        report=[]
        dest=Path(os.environ['YARD_CAPTURE_DIR']) if os.environ.get('YARD_CAPTURE_DIR') else None
        if dest:dest.mkdir(parents=True,exist_ok=True)
        def check(name,id_):
            expect(recipient).to_have_value(id_)
            expect(lotus).to_be_focused()
            expect(block).to_be_enabled()
            report.append({'from':name,'selected':id_,'focused':viewer.evaluate('document.activeElement.id')})
        expect(label('alice')).to_be_visible()
        expect(label('bob')).to_be_visible()
        expect(row('alice')).to_have_text('同行 #1')
        expect(row('bob')).to_have_text('同行 #2')
        label('alice').focus()
        label('alice').press('Enter')
        check('avatar label by keyboard','alice')
        lotus.press('Escape')
        expect(label('alice')).to_be_focused()

        row('bob').tap()
        check('roster by touch','bob')
        lotus.tap()
        viewer.locator('#yard-lotus-confirm').tap()
        expect(others['bob'].locator('#yard-private-status')).to_contain_text('观察者')
        expect(others['alice'].locator('#yard-private-status')).to_have_text('')
        close.tap()
        expect(row('bob')).to_be_focused()

        # Native tap on the torso, below the interactive label. The signed fixture's
        # normalized coordinates and the yard camera projection identify the hit pixel.
        canvas.scroll_into_view_if_needed()
        rect=canvas.bounding_box()
        f=rect['height']/(2*math.tan(math.radians(24)))
        x=rect['x']+rect['width']/2+f*(-.025*72)/(34-.4*72)
        y=rect['y']+rect['height']/2+f*(1.63-.90)/(34-.4*72)
        self.assertEqual(viewer.evaluate('([x,y])=>document.elementFromPoint(x,y).tagName',[x,y]),'CANVAS')
        if dest:viewer.locator('#view').screenshot(path=str(dest/'peers.png'))
        viewer.touchscreen.tap(x,y)
        check('avatar torso by touch','alice')
        block.tap()
        expect(block).to_have_attribute('aria-pressed','true')
        expect(lotus).to_be_disabled()
        if dest:viewer.locator('#yard-private').screenshot(path=str(dest/'actions.png'))
        close.tap()
        expect(canvas).to_be_focused()

        row('bob').focus()
        row('bob').press('Space')
        check('roster by keyboard','bob')
        # A status change rebuilds duplicate-name roster entries before returning.
        others['alice'].locator('#yard-circle-join').tap()
        expect(row('alice')).to_contain_text('静坐')
        close.press('Escape')
        expect(row('bob')).to_be_focused()
        row('bob').press('Enter')
        others['bob'].locator('#yard-leave').tap()
        expect(status).to_contain_text('同行 #2 已离开同游院落')
        expect(row('bob')).to_have_count(0)
        expect(label('bob')).to_have_count(0)
        expect(people).to_be_focused()
        expect(recipient).to_have_value('')
        expect(lotus).to_be_disabled()
        expect(block).to_be_disabled()
        expect(close).to_be_hidden()
        if dest:
            viewer.locator('#yard-private').screenshot(path=str(dest/'departed.png'))
            (dest/'actions-summary.json').write_text(json.dumps({'selections':report,
                'left':status.inner_text(),'focusAfterDeparture':viewer.evaluate('document.activeElement.id'),
                'deliveries':[who for _,who,msg in self.deliveries if msg['type']=='yard_lotus']},indent=2)+'\n')

    def test_webgl_directed_greeting_confirm_retry_and_spectator(self):
        self.invites['issued-first']='first'
        address=self.origin+PATH+'?site=DG-23#invite=issued-first'
        pages={}
        for identity,name in [('alice','甲'),('bob','乙'),('watch','旁观者')]:
            pages[identity]=self.guest(identity,address,reduced_motion='reduce')
            self.join(pages[identity],name)
        a,b,w=[pages[key] for key in ['alice','bob','watch']]
        a.locator('#yard-people [data-member=bob]').tap()
        button=a.locator('#yard-greet')
        retry=a.locator('#yard-greet-retry')
        status=a.locator('#yard-greeting-status')
        expect(button).to_be_enabled()
        attempts=[]
        service=self.social['first']
        original=service.greet
        async def lose_first_receipt(member,command,names,deliver):
            attempts.append(command['requestId'])
            async def network(who,message):
                if len(attempts)==1 and message['type']=='yard_greet_receipt':
                    return True  # Simulated lost return path after the recipient socket received the event.
                return await deliver(who,message)
            await original(member,command,names,network)
        service.greet=lose_first_receipt
        pending=button.evaluate("""el=>{el.click();const first=document.querySelector('#yard-greeting-status').textContent;
            el.click();return [first,document.querySelector('#yard-greeting-status').textContent]}""")
        self.assertIn('发送问候',pending[0])
        self.assertIn('等待问候确认',pending[1])
        expect(b.locator('#yard-log li')).to_have_count(1)
        expect(b.locator('#yard-log')).to_contain_text('甲 向你问候')
        expect(status).to_contain_text('尚未收到',timeout=9500)
        expect(retry).to_be_visible()
        a.locator('#yard-people [data-member=watch]').tap()
        expect(retry).to_be_hidden()
        expect(status).to_have_text('')
        a.locator('#yard-people [data-member=bob]').tap()
        expect(status).to_contain_text('尚未收到')
        expect(retry).to_be_visible()
        retry.tap()
        expect(status).to_have_text('已向 乙 发送问候。')
        expect(retry).to_be_hidden()
        self.assertEqual(attempts,[attempts[0]]*2)
        button.evaluate('el=>el.click()')
        expect(status).to_contain_text('刚刚已向')
        self.assertEqual(len(attempts),2)
        event=next(msg for _,who,msg in self.deliveries if who=='bob' and msg['type']=='yard_greeting')
        self.call(self.rooms['first']['bob'][0].send_json(event))
        self.call(self.rooms['first']['watch'][0].send_json(event))
        self.call(self.rooms['first']['bob'][0].send_json(dict(event,room='elsewhere',requestId='e'*32)))
        b.locator('#yard-people [data-member=alice]').tap()
        b.locator('#yard-block').tap()
        expect(b.locator('#yard-block')).to_have_attribute('aria-pressed','true')
        a.wait_for_timeout(1050)
        button.tap()
        expect(status).to_contain_text('对方目前无法接收问候')
        expect(retry).to_be_visible()
        button.tap()
        expect(status).to_contain_text('重发同一请求')
        self.assertEqual(len(attempts),3)
        b.locator('#yard-block').tap()
        expect(b.locator('#yard-block')).to_have_attribute('aria-pressed','false')
        retry.tap()
        expect(status).to_have_text('已向 乙 发送问候。')
        self.assertEqual(len(attempts),4)
        self.assertEqual(attempts[2],attempts[3])
        self.assertNotEqual(attempts[0],attempts[2])
        expect(b.locator('#yard-log li')).to_have_count(2)
        expect(w.locator('#yard-log li')).to_have_count(0)
        expect(w.locator('#yard-greeting-status')).to_have_text('')
        expect(w.locator('#view [data-waving]')).to_have_count(0)
        deliveries=[(who,msg['type'],msg.get('code')) for _,who,msg in self.deliveries
                    if msg['type'] in ('yard_greeting','yard_greet_receipt')]
        self.assertEqual([who for who,kind,_ in deliveries if kind=='yard_greeting'],['bob','bob'])
        self.assertTrue(all(who=='alice' for who,kind,_ in deliveries if kind=='yard_greet_receipt'))
        if os.environ.get('YARD_CAPTURE_DIR'):
            dest=Path(os.environ['YARD_CAPTURE_DIR']);dest.mkdir(parents=True,exist_ok=True)
            a.locator('#yard-private').screenshot(path=str(dest/'sender.png'))
            b.locator('#yard-chat-history').screenshot(path=str(dest/'recipient.png'))
            (dest/'greeting-summary.json').write_text(json.dumps({'pending':pending,'attempts':attempts,
                'deliveries':deliveries,'sender':status.inner_text(),'recipient':b.locator('#yard-log').inner_text(),
                'spectator':w.locator('#yard-log').inner_text()},ensure_ascii=False,indent=2)+'\n')

    def test_webgl_chat_pauses_scene_input(self):
        self.invites['issued-first']='first'
        page=self.guest('walker',self.origin+PATH+'?site=DG-23&lang=en#invite=issued-first')
        self.join(page,'访客')
        canvas=page.locator('#view canvas')
        message=page.locator('#yard-text')
        resume=page.locator('#yard-resume-walk')
        coords=page.locator('#coordinates')
        session=page.context.new_cdp_session(page)
        summary=page.locator('#yard-chat-summary')
        summary.tap()  # Collapse the initially visible history, leaving the composer available.
        canvas.focus()
        start=coords.inner_text()
        page.keyboard.down('ArrowUp')
        expect(coords).not_to_have_text(start)
        summary.tap()
        expect(resume).to_be_visible()
        reading=coords.inner_text()
        page.wait_for_timeout(220)
        expect(coords).to_have_text(reading)
        summary.tap()
        expect(canvas).to_be_focused()
        page.keyboard.up('ArrowUp')
        page.keyboard.down('ArrowUp')
        expect(coords).not_to_have_text(reading)
        message.tap()
        expect(resume).to_be_visible()
        paused=coords.inner_text()
        page.keyboard.type('wasd ')
        session.send('Input.imeSetComposition',{'text':'静坐','selectionStart':2,'selectionEnd':2})
        session.send('Input.insertText',{'text':'静坐'})
        expect(message).to_have_value('wasd 静坐')
        page.wait_for_timeout(250)
        pose=dict(self.members['walker']['pose'])
        # A second hand on the scene controls must not move a visitor who is typing.
        button=page.locator('[data-move=ArrowRight]')
        button.scroll_into_view_if_needed()
        rect=button.bounding_box()
        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[
            {'x':rect['x']+rect['width']/2,'y':rect['y']+rect['height']/2}]})
        page.wait_for_timeout(350)
        session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        resume.tap()
        expect(canvas).to_be_focused()
        # The forward key is still held when focus returns to the scene.
        session.send('Input.dispatchKeyEvent',{'type':'keyDown','code':'ArrowUp','key':'ArrowUp','autoRepeat':True})
        page.wait_for_timeout(300)
        expect(coords).to_have_text(paused)
        after_chat=dict(self.members['walker']['pose'])
        self.assertEqual(pose,after_chat)
        page.keyboard.up('ArrowUp')
        expect(message).to_have_value('wasd 静坐')
        # Retrace the path just walked. Forward movement can already be at a wall.
        page.keyboard.down('s')
        try:expect(coords).not_to_have_text(paused)
        finally:page.keyboard.up('s')
        print(json.dumps({'entry':'invited courtyard chat','afterOpeningHistory':reading,
            'atComposer':paused,'poseWhileEditing':pose,'poseAfterReturning':after_chat,
            'freshMovement':coords.inner_text(),'draftPreserved':True},ensure_ascii=False),flush=True)
        page.locator('#yard-leave').tap()

    def test_webgl_private_social_from_entry_through_walk_and_leave(self):
        self.invites['issued-first']='first'
        address=self.origin+PATH+'?site=DG-23#invite=issued-first'
        a=self.guest('alice',address)
        b=self.guest('bob',address,reduced_motion='reduce')
        witness=self.guest('observer',address)
        for page,name in [(a,'甲'),(b,'乙'),(witness,'旁观者')]:
            self.join(page,name)
            expect(page.locator('#view canvas')).to_be_visible()
        for page in [a,b]:
            page.locator('#view canvas').focus()
            page.keyboard.down('w')
            try:page.wait_for_function("Number(document.querySelector('#coordinates').textContent.split('Z ').pop())<=32.8")
            finally:page.keyboard.up('w')
        # Positions originate from the two packed clients' motion commands.
        b.locator('#yard-text').focus()
        coordinates=b.locator('#coordinates').inner_text()
        b.keyboard.press('w')
        b.keyboard.press('ArrowUp')
        expect(b.locator('#yard-text')).to_have_value('w')
        expect(b.locator('#coordinates')).to_have_text(coordinates)
        b.locator('#yard-text').fill('')
        self.assertLess(abs(self.members['alice']['pose']['v']-self.members['bob']['pose']['v'])*72,2)
        self.assertLess(self.members['alice']['pose']['v']*72,34)
        self.assertLess(self.members['bob']['pose']['v']*72,34)
        expect(a.locator('#yard-people [data-member=bob]')).to_have_text('乙')
        expect(b.locator('#yard-people [data-member=alice]')).to_have_text('甲')
        a.locator('#yard-wave').tap()
        expect(b.locator('#yard-log')).to_contain_text('甲 打了个招呼')
        expect(b.locator('#view [data-member=alice]')).to_have_attribute('data-waving','true')
        for page in [a,b]:page.locator('#yard-circle-join').tap()
        for name in ['alice','bob']:
            expect(witness.locator('#yard-people [data-member='+name+']')).to_have_attribute('data-posture','seated')
        self.clock_offset+=2
        a.locator('#yard-recipient').select_option('bob')
        a.locator('#yard-lotus').tap()
        a.locator('#yard-lotus-confirm').tap()
        expect(a.locator('#yard-private-status')).to_contain_text('已私下送莲花给 乙')
        expect(b.locator('#yard-private-status')).to_contain_text('收到 甲')
        expect(witness.locator('#yard-private-status')).to_have_text('')
        self.assertEqual([who for _,who,msg in self.deliveries if msg['type']=='yard_lotus'],['bob','alice'])
        b.locator('#yard-chat-summary').tap()
        a.locator('#yard-text').fill('你好，乙')
        a.locator('#yard-chat button').tap()
        expect(b.locator('#yard-chat-summary')).to_contain_text('1 条未读')
        b.locator('#yard-chat-summary').tap()
        expect(b.locator('#yard-log [data-read-boundary]')).to_contain_text('你好，乙')
        b.locator('#yard-text').fill('正在输入 W 你好')
        b.locator('#yard-text').focus()
        old_pose=dict(self.members['bob']['pose'])
        b.keyboard.press('w');b.keyboard.press('ArrowUp')
        b.locator('#yard-text').evaluate("""input=>{
          input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
          input.form.requestSubmit();
        }""")
        self.assertFalse(any(ev.get('text','').startswith('正在输入') for _,_,ev in self.deliveries))
        b.locator('#yard-text').evaluate("e=>e.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))")
        self.clock_offset+=2
        a.locator('#yard-text').fill('还有一条')
        a.locator('#yard-chat button').tap()
        expect(b.locator('#yard-log')).to_contain_text('还有一条')
        expect(b.locator('#yard-text')).to_be_focused()
        self.assertEqual(old_pose,self.members['bob']['pose'])
        b.locator('#yard-recipient').select_option('alice')
        b.locator('#yard-block').tap()
        expect(b.locator('#yard-block')).to_have_attribute('aria-pressed','true')
        self.clock_offset+=2
        a.locator('#yard-text').fill('屏蔽后的消息')
        a.locator('#yard-chat button').tap()
        expect(witness.locator('#yard-log')).to_contain_text('屏蔽后的消息')
        expect(b.locator('#yard-log')).not_to_contain_text('屏蔽后的消息')
        self.assertFalse(any(who=='bob' and msg.get('text')=='屏蔽后的消息' for _,who,msg in self.deliveries))
        a.locator('#yard-lotus').tap()
        a.locator('#yard-lotus-confirm').tap()
        expect(a.locator('#yard-private-status')).to_have_text('该访客目前无法接收。')
        self.assertEqual(sum(msg['type']=='yard_lotus' for _,_,msg in self.deliveries),2)
        b.locator('#yard-leave').tap()
        expect(b.locator('#yard-private-status')).to_have_text('')
        b.locator('#yard-join').tap()
        b.locator('#yard-recipient').select_option('alice')
        expect(b.locator('#yard-block')).to_have_attribute('aria-pressed','false')
        self.clock_offset+=2
        a.locator('#yard-text').fill('重新进入')
        a.locator('#yard-chat button').tap()
        expect(b.locator('#yard-log')).to_contain_text('重新进入')
        for page in [a,b,witness]:page.locator('#yard-leave').tap()

    def test_chat_confirmed_order_unread_retry_and_room_scoped_reconnect(self):
        self.invites['issued-first']='first'
        url=self.origin+PATH+'?site=DG-23#invite='
        a=self.guest('alice',url+'issued-first');self.join(a,'甲')
        b=self.guest('bob',url+'issued-first');self.join(b,'乙')
        c=self.guest('watch',url+'issued-second');self.join(c,'隔壁')
        status=lambda page:page.locator('#yard-chat-send-status')
        box=lambda page:page.locator('#yard-text')
        def submit(page,text):
            box(page).fill(text);page.locator('#yard-chat button').click()
        b.locator('#yard-chat-summary').click()
        submit(a,'第一条')
        expect(status(a)).to_have_text('消息已发送。')
        expect(b.locator('#yard-chat-summary')).to_contain_text('1 条未读')
        submit(a,'第二条')
        expect(status(a)).to_contain_text('发送太快')
        expect(box(a)).to_have_value('第二条')
        self.clock_offset+=2
        a.locator('#yard-chat button').click()
        expect(status(a)).to_have_text('消息已发送。')
        expect(box(a)).to_have_value('')
        expect(b.locator('#yard-chat-summary')).to_contain_text('2 条未读')
        box(b).fill('回复草稿')
        self.call(self.rooms['first']['bob'][0].close(code=1011,message=b'isolated disconnect'))
        expect(b.locator('#yard-join')).to_be_focused()
        b.locator('#yard-join').click()
        expect(box(b)).to_be_focused()
        expect(box(b)).to_have_value('回复草稿')
        expect(status(b)).to_contain_text('断线期间的消息未同步')
        expect(b.locator('#yard-chat-summary')).to_contain_text('2 条未读')
        b.locator('#yard-chat-summary').click()
        expect(b.locator('#yard-log [data-read-boundary]')).to_have_text('甲：第一条')
        b.locator('#yard-chat button').click()
        expect(status(b)).to_have_text('消息已发送。')
        expected=['甲：第一条','甲：第二条','乙：回复草稿']
        self.assertEqual(a.locator('#yard-log li').all_text_contents(),expected)
        self.assertEqual(b.locator('#yard-log li').all_text_contents(),expected)
        # Drop only the sender echo once. Resending the same ID must confirm
        # without adding a second message to the receiving visitor's transcript.
        service=self.social['first'];original=service.chat;attempts=[]
        async def lost_echo(member,command,names,deliver):
            attempts.append(command['requestId'])
            async def network(who,message):
                if len(attempts)==1 and who==member and message['type']=='chat':return True
                return await deliver(who,message)
            await original(member,command,names,network)
        service.chat=lost_echo
        self.clock_offset+=2
        submit(a,'待确认')
        expect(status(a)).to_have_text('正在发送…')
        a.locator('#yard-chat button').click()
        expect(status(a)).to_contain_text('等待房间确认')
        expect(b.locator('#yard-log li').last).to_have_text('甲：待确认')
        expect(status(a)).to_contain_text('房间尚未确认',timeout=9000)
        a.locator('#yard-chat button').click()
        expect(status(a)).to_have_text('消息已发送。')
        self.assertEqual(len(attempts),2);self.assertEqual(attempts[0],attempts[1])
        expected.append('甲：待确认')
        for page in [a,b]:self.assertEqual(page.locator('#yard-log li').all_text_contents(),expected)
        expect(c.locator('#yard-log li')).to_have_count(0)
        dest=Path(os.environ['YARD_CAPTURE_DIR']) if os.environ.get('YARD_CAPTURE_DIR') else None
        if dest:
            dest.mkdir(parents=True,exist_ok=True)
            b.locator('#yard-chat-history').screenshot(path=str(dest/'read-boundary.png'))
            (dest/'chat-summary.json').write_text(json.dumps({'ordered':expected,'retryIds':attempts,
                'adjacentRoom':c.locator('#yard-log').inner_text(),'reconnectedDraft':'回复草稿',
                'firstUnread':b.locator('#yard-log [data-read-boundary]').inner_text()},ensure_ascii=False,indent=2)+'\n')
        b.locator('#yard-leave').click()
        expect(b.locator('#yard-log li')).to_have_count(0)
        expect(box(b)).to_have_value('')

    def test_private_lotus_reconnect_retries_original_gift_once(self):
        self.invites['issued-first']='first'
        address=self.origin+PATH+'?site=DG-23#invite=issued-first'
        guests={}
        for id_,name in [('alice','甲'),('bob','同行'),('witness','同行')]:
            guests[id_]=self.guest(id_,address)
            self.join(guests[id_],name)
        a,b,c=[guests[k] for k in ['alice','bob','witness']]
        select=a.locator('#yard-recipient');gift=a.locator('#yard-lotus')
        confirm=a.locator('#yard-lotus-confirm');retry=a.locator('#yard-lotus-retry')
        status=lambda page:page.locator('#yard-private-status')
        select.select_option('witness');gift.tap()
        expect(confirm).to_have_text('确认免费赠给 同行 #2')
        select.select_option('bob')
        expect(confirm).to_be_hidden()
        self.assertFalse(any(msg['type']=='yard_lotus' for _,_,msg in self.deliveries))
        gift.tap()
        expect(confirm).to_have_text('确认免费赠给 同行 #1')
        dest=Path(os.environ['YARD_CAPTURE_DIR']) if os.environ.get('YARD_CAPTURE_DIR') else None
        if dest:
            dest.mkdir(parents=True,exist_ok=True)
            a.locator('#yard-private').screenshot(path=str(dest/'confirmation.png'))
        service=self.social['first'];original=service.private_lotus;commands=[]
        async def disconnect_before_receipt(sender,command,names,deliver):
            commands.append(command.copy())
            async def network(who,message):
                if len(commands)==1 and who==sender and message['type']=='yard_lotus':
                    await self.rooms['first'][sender][0].close(code=1011,message=b'fixture drops sender receipt')
                    return False
                return await deliver(who,message)
            await original(sender,command,names,network)
        service.private_lotus=disconnect_before_receipt
        confirm.tap()
        expect(status(b)).to_have_text('收到 甲 私下送来的莲花。')
        expect(a.locator('#yard-join')).to_be_focused()
        expect(status(c)).to_have_text('')
        if dest:b.locator('#yard-private').screenshot(path=str(dest/'recipient.png'))
        # The recipient can leave after receiving the gift. A private receipt is
        # still recoverable by the original authenticated sender in the same room.
        b.locator('#yard-leave').click()
        a.locator('#yard-join').click()
        expect(retry).to_be_visible()
        expect(retry).to_contain_text('同行 #1')
        self.assertEqual(len(commands),1)
        retry.tap()
        expect(status(a)).to_have_text('已私下送莲花给 同行 #1')
        expect(retry).to_be_hidden()
        self.assertEqual(commands[0],commands[1])
        relevant=[(who,msg) for _,who,msg in self.deliveries if msg['type']=='yard_lotus']
        self.assertEqual([who for who,msg in relevant],['bob','alice'])
        self.assertEqual(relevant[0][1],relevant[1][1])
        expect(status(c)).to_have_text('')
        expect(c.locator('#yard-log')).to_have_text('')
        if os.environ.get('YARD_CAPTURE_DIR'):
            dest=Path(os.environ['YARD_CAPTURE_DIR']);dest.mkdir(parents=True,exist_ok=True)
            a.locator('#yard-private').screenshot(path=str(dest/'sender.png'))
            (dest/'lotus-summary.json').write_text(json.dumps({'confirmation':'确认免费赠给 同行 #1','commands':commands,
                'deliveries':relevant,'senderReceipt':status(a).inner_text(),'spectator':status(c).inner_text()},
                ensure_ascii=False,indent=2)+'\n')

        # A confirmed write followed by a recipient transport error has no safe resend.
        self.clock_offset+=2
        async def interrupted_write(sender,command,names,deliver):
            async def network(who,message):
                sent=await deliver(who,message)
                if sent and who==command['to']:
                    raise ConnectionResetError('socket failed after write')
                return sent
            await original(sender,command,names,network)
        service.private_lotus=interrupted_write
        select.select_option('witness');gift.tap();confirm.tap()
        expect(status(c)).to_have_text('收到 甲 私下送来的莲花。')
        expect(status(a)).to_contain_text('请先与对方核对')
        expect(retry).to_be_hidden()
        gift.tap()
        expect(confirm).to_be_hidden()
        self.assertEqual([who for _,who,msg in self.deliveries if msg['type']=='yard_lotus'],['bob','alice','witness'])

    def test_webgl_private_safety_state_and_minimal_report(self):
        self.invites['issued-first']='first'
        address=self.origin+PATH+'?site=DG-23#invite=issued-first'
        pages={}
        for key,name in [('viewer','甲'),('alice','同行'),('bob','同行')]:
            pages[key]=self.guest(key,address)
            self.join(pages[key],name)
        a,target,witness=[pages[key] for key in ['viewer','alice','bob']]
        row=lambda page:page.locator('#yard-people [data-member=alice]')
        badge=lambda page:page.locator('#view .yard-avatar-label[data-member=alice]')
        row(a).tap()
        expect(badge(a)).to_be_visible();expect(badge(witness)).to_be_visible()
        a.locator('#yard-block').tap()
        expect(badge(a)).to_have_text('同行 #1（我已屏蔽）')
        expect(row(a)).to_have_text(badge(a).inner_text())
        expect(row(witness)).to_have_text('同行 #1')
        expect(badge(witness)).to_have_text('同行 #1')
        target.locator('#yard-wave').tap()
        expect(witness.locator('#yard-log')).to_contain_text('同行 #1 打了个招呼')
        expect(a.locator('#yard-log')).to_have_text('')
        hide=a.locator('#yard-local-visibility')
        hide.tap()
        expect(hide).to_have_attribute('aria-pressed','true')
        expect(badge(a)).to_be_hidden()
        expect(row(a)).to_contain_text('仅我隐藏')
        expect(badge(witness)).to_be_visible()
        expect(row(witness)).not_to_contain_text('仅我隐藏')
        snapshots=[]
        service=self.social['first'];original=service.report
        async def observe(member,command,names,deliver):
            snapshots.append(dict(command))
            await original(member,command,names,deliver)
        service.report=observe
        send=a.locator('#yard-report-send')
        expect(send).to_be_disabled()
        a.locator('#yard-report-reason').select_option('harassment')
        expect(send).to_have_text('私下举报 同行 #1')
        send.tap()
        expect(a.locator('#yard-report-status')).to_have_text('已私下提交对 同行 #1 的举报。')
        self.assertEqual(len(snapshots),1)
        self.assertEqual(set(snapshots[0]),{'type','to','reason','requestId'})
        with sqlite3.connect(self.report_database) as database:
            database.row_factory=sqlite3.Row
            private_records=[dict(row) for row in database.execute('SELECT room,reporter,subject,reason FROM reports')]
        self.assertEqual(self.private_reports,[])
        self.assertEqual(private_records,[{'room':'first','reporter':'viewer','subject':'alice','reason':'harassment'}])
        self.assertEqual([who for _,who,msg in self.deliveries if msg['type']=='yard_report_receipt'],['viewer'])
        for page in [target,witness]:
            expect(page.locator('#yard-report-status')).to_have_text('')
            expect(page.locator('#yard-log')).not_to_contain_text('harassment')
            forbidden=page.request.get(self.origin+'/api/earth/yard/rooms/first/reports')
            self.assertIn(forbidden.status,[403,404]);self.assertNotIn('harassment',forbidden.text())
        if os.environ.get('YARD_CAPTURE_DIR'):
            dest=Path(os.environ['YARD_CAPTURE_DIR']);dest.mkdir(parents=True,exist_ok=True)
            row(a).screenshot(path=str(dest/'private-roster.png'))
            a.locator('#yard-report').screenshot(path=str(dest/'reporter.png'))
            row(witness).screenshot(path=str(dest/'spectator-roster.png'))
            (dest/'safety-summary.json').write_text(json.dumps({'wireKeys':sorted(snapshots[0]),
                'privateSink':private_records,'receiptRecipients':['viewer'],'unauthorizedRead':forbidden.status,
                'reporterRoster':row(a).inner_text(),'spectatorRoster':row(witness).inner_text()},ensure_ascii=False,indent=2)+'\n')
        hide.tap();expect(badge(a)).to_be_visible()
        a.locator('#yard-block').tap()
        expect(row(a)).to_have_text('同行 #1');expect(badge(a)).to_have_text('同行 #1')
        self.clock_offset+=2
        target.locator('#yard-wave').tap()
        expect(a.locator('#yard-log')).to_contain_text('同行 #1 打了个招呼')

    def test_unicode_limits_rate_feedback_and_collapsed_courtyard(self):
        self.invites['issued-first']='first'
        url=self.origin+PATH+'?site=DG-23#invite=issued-first'
        a=self.guest('alice',url);b=self.guest('bob',url)
        nickname='静🪷'*8
        a.locator('#yard-name').fill(nickname+'甲')
        expect(a.locator('#yard-name')).to_have_attribute('aria-invalid','true')
        a.locator('#yard-join').tap()
        expect(a.locator('#yard-status')).to_contain_text('16')
        self.assertFalse(self.log)
        self.join(a,nickname);self.join(b,'乙')
        a.locator('#yard-text').fill('🪷'*241)
        expect(a.locator('#yard-text')).to_have_attribute('aria-invalid','true')
        a.locator('#yard-chat button').tap()
        expect(a.locator('#yard-status')).to_contain_text('240')
        self.assertFalse(any(msg['type']=='chat' for _,_,msg in self.deliveries))
        b.locator('#yard-account-summary').tap()
        a.locator('#yard-text').fill('🪷'*240)
        a.locator('#yard-chat button').tap()
        expect(b.locator('#yard-account-summary')).to_contain_text('1 条未读')
        b.locator('#yard-account-summary').tap()
        expect(b.locator('#yard-log [data-read-boundary]')).to_contain_text('🪷'*240)
        a.locator('#yard-wave').evaluate('button=>{button.click();button.click()}')
        expect(a.locator('#yard-status')).to_contain_text('操作太快')
        self.assertEqual(sum(who=='bob' and msg['type']=='earth_action' for _,who,msg in self.deliveries),1)


if __name__=='__main__':
    unittest.main()
