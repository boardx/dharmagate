"""Isolated in-memory yard fixture shared by local browser and socket measurements."""
import asyncio
from time import monotonic
import re
from aiohttp import ClientSession, ClientTimeout, web
from yard_social import YardSocial
from yard_report_store import PrivateYardReportStore

PATH = '/monastery/earth/build'


class YardRoomFixture:
    capacity = 24

    def init_rooms(self, names=('first', 'second'), *, enable_movement=False, report_directory=None):
        self.rooms = {room: {} for room in names}
        self.enable_movement = enable_movement
        self.clock_offset = 0
        self.private_reports = []
        async def save_report(record):
            self.private_reports.append(record)
        store = PrivateYardReportStore(report_directory) if report_directory is not None else None
        self.social = {room: YardSocial(room, clock=lambda: monotonic()+self.clock_offset,save_report=save_report if store is None else None,
                                       save_report_once=store.save_once if store else None) for room in names}
        self.deliveries = []
        self.invites = {'issued-second': 'second'}
        self.log = []
        self.filled = set()  # Optional simulated occupancy used only by the earlier browser scenarios.
        self.members = {}
        self.reservations = {}

    def reserve(self, room, identity):
        now = monotonic()
        self.reservations = {k:v for k,v in self.reservations.items() if v[1] > now}
        sockets = self.rooms[room]
        reserved = {k for k,v in self.reservations.items() if v[0] == room}
        simulated = len(self.filled) if room == 'first' else 0
        if len((set(sockets) | reserved) - {identity}) + simulated >= self.capacity:
            return False
        self.reservations[identity] = (room, now + 30, None)
        return True

    def record_delivery(self, room, target, message):
        self.deliveries.append((room, target, message))

    def create_app(self):
        app=web.Application()
        app.router.add_route('*','/{path:.*}',self.handle)
        return app

    async def broadcast(self,room,message):
        clients = self.rooms[room]
        async def send(identity,peer):
            ws=peer[0]
            # Enqueue per connection, so a slow receiver cannot hold back another
            # person's roster or deliver an old roster after a reconnect update.
            lock=ws.get('yard_state_send_lock')
            if lock is None:
                lock=ws['yard_state_send_lock']=asyncio.Lock()
            async with lock:
                if ws.closed or clients.get(identity) is not peer:return
                try:
                    await ws.send_json(message)
                except ConnectionError:
                    pass

        await asyncio.gather(*(send(identity,peer) for identity,peer in list(clients.items())))

    async def snapshot(self,room):
        await self.broadcast(room,{'type':'snapshot','room':room,'people':[
            {'id':key,'name':name,'seated':self.members[key].get('seated',False),
             'pose':self.members[key].get('pose',{'u':-.025 if key=='alice' else .025,'v':.40,'heading':180})}
            for key,(_,name) in self.rooms[room].items()]})

    async def handle(self,request):
        path=request.path
        if path==PATH:return web.Response(text=self.html,content_type='text/html')
        if path==PATH+'/editor.js':return web.Response(body=self.bundle,content_type='application/javascript')
        identity=request.cookies.get('yard_fixture_visitor')
        account_origin=getattr(self,'account_origin',None)
        if account_origin:
            if not re.fullmatch(r'http://127[.]0[.]0[.]1:[0-9]+',account_origin):
                raise RuntimeError('Local account binding requires a loopback origin')
            if request.method=='GET' and (path in ('/en/login','/zh/login') or re.fullmatch(r'/monastery/earth/sites/DG-[0-9]{2}',path)):
                destination=path+'?lang=en' if path.startswith('/monastery/') and request.query.get('lang')=='en' else path
                raise web.HTTPFound(account_origin+destination,headers={'Referrer-Policy':'no-referrer'})
            identity=None
            cookie=request.cookies.get('dg_steward_dev','')
            if re.fullmatch(r'[a-f0-9-]{36}',cookie):
                try:
                    async with ClientSession(timeout=ClientTimeout(total=3),cookies={'dg_steward_dev':cookie}) as client:
                        async with client.get(account_origin+'/development/yard-session',allow_redirects=False) as reply:
                            if reply.status==200:
                                identity=(await reply.json())['id']
                                self.members.setdefault(identity,{'alternatives':False})
                            elif reply.status!=401:
                                return web.json_response({'error':'YARD_ACCOUNT_UNAVAILABLE'},status=503)
                except (OSError,TimeoutError):
                    return web.json_response({'error':'YARD_ACCOUNT_UNAVAILABLE'},status=503)
        if identity not in self.members:return web.json_response({'error':'YARD_LOGIN_REQUIRED'},status=401)
        member=self.members[identity]
        data=await request.json() if request.can_read_body else {}
        if path.endswith('/draft'):return web.json_response({'layout':self.layout,'revision':3})
        if path.endswith('/invite'):
            self.invites['issued-first']='first'
            return web.json_response({'token':'issued-first','expires':1})
        if path.endswith('/redeem'):
            room=self.invites.get(data.get('token'))
            if room is None:return web.json_response({'error':'YARD_INVITE_INACTIVE'},status=404)
            member.setdefault('grants',{})[room]=data['token']
            return web.json_response({'room':room,'revision':3,'layout':self.layout})
        if path.endswith('/join'):
            room=path.split('/')[-2]
            if self.invites.get(member.get('grants',{}).get(room))!=room:return web.json_response({'error':'WORLD_ROOM_FORBIDDEN'},status=403)
            name=data.get('name')
            if not isinstance(name,str) or not 1<=len(name.strip())<=16:
                return web.json_response({'error':'YARD_NAME_INVALID'},status=400)
            if not self.reserve(room,identity):
                self.log.append((identity,'full',room))
                return web.json_response({'error':'YARD_ROOM_FULL','room':room,'site':'DG-23',
                    'capabilities':{'alternatives':'signed-yard-invites-v1'} if member['alternatives'] else {},
                    'alternatives':[{'room':other,'token':token} for token,other in self.invites.items()
                                    if other!=room]},status=409)
            detached=[]
            for old_room,clients in self.rooms.items():
                if old_room!=room and identity in clients:
                    detached.append((old_room,clients.pop(identity)[0]))
                    self.social[old_room].leave(identity)
            if detached:
                member.pop('pose',None)
                member.pop('seated',None)
            member.update(room=room,name=name.strip())
            for old_room,old in detached:
                await old.close(code=1008,message=b'Room membership replaced')
                await self.snapshot(old_room)
            self.log.append((identity,'join',room))
            return web.json_response({'id':identity,'room':room,**getattr(self,'join_options',{}),'capabilities':{**getattr(self,'extra_capabilities',{}),'privateSocial':YardSocial.capability,'directedGreeting':YardSocial.greeting_capability,'chatEcho':YardSocial.chat_capability,
                'privateReport':'yard-report-v1','privateLotus':{'protocol':'yard-lotus-receipt-v1','epoch':self.social[room].lotus_epoch}}})
        if path.endswith('/renew'):
            room=path.split('/')[-2]
            if identity not in self.rooms.get(room,{}) or self.invites.get(member.get('grants',{}).get(room))!=room:
                return web.json_response({'error':'WORLD_ROOM_FORBIDDEN'},status=403)
            return web.json_response({})
        if not path.endswith('/socket'):return web.Response(status=404)
        room=path.split('/')[-2]
        if room!=member.get('room'):return web.Response(status=403)
        reservation = self.reservations.get(identity)
        if not reservation or reservation[0] != room or reservation[1] <= monotonic() or reservation[2] is not None:
            return web.json_response({'error':'YARD_JOIN_REQUIRED'},status=409)
        ws = web.WebSocketResponse()
        claim = (room, reservation[1], ws)
        self.reservations[identity] = claim
        clients = self.rooms[room]
        try:
            await ws.prepare(request)
            if self.reservations.get(identity) is not claim or member.get('room') != room or claim[1] <= monotonic():
                await ws.close()
                return ws
            self.reservations.pop(identity)
            old = clients.get(identity)
            self.social[room].leave(identity)
            clients[identity] = (ws,member['name'])
            if old:
                await old[0].close(code=1008,message=b'Room membership replaced')
            async for envelope in ws:
                if clients.get(identity,(None,None))[0] is not ws:continue
                value=envelope.json()
                if hasattr(self,'dispatch_voice') and await self.dispatch_voice(room,identity,value):continue
                if value['type']=='circle_status':await self.snapshot(room)
                elif value['type']=='move' and self.enable_movement:
                    pose=value.get('pose') or {}
                    if all(isinstance(pose.get(k),(int,float)) and abs(pose[k])<=.48 for k in ('u','v')) and 0<=pose.get('heading',-1)<360:
                        member['pose']=pose
                        await self.broadcast(room,{'type':'state','room':room,
                            'person':{'id':identity,'name':member['name'],'pose':pose,'seated':member.get('seated',False)}})
                elif value['type'] in ('circle_join','circle_leave'):
                    member['seated']=value['type']=='circle_join'
                    await self.snapshot(room)
                else:
                    connections=dict(clients)
                    async def deliver(target,message):
                        peer=connections.get(target)
                        if (clients.get(identity,(None,))[0] is not ws or peer is None or
                            clients.get(target) is not peer or peer[0].closed):return False
                        try:await peer[0].send_json(message)
                        except ConnectionError:
                            if message['type']=='yard_lotus' and 'epoch' in message and target==message['to']:
                                raise
                            return False
                        self.record_delivery(room,target,message)
                        return True
                    await self.social[room].dispatch(identity,value,{k:v[1] for k,v in connections.items()},deliver)
        finally:
            if self.reservations.get(identity) is claim:
                self.reservations.pop(identity)
            if clients.get(identity,(None,None))[0] is ws:
                del clients[identity]
                self.social[room].leave(identity)
                self.log.append((identity,'leave',room))
                await self.snapshot(room)
        return ws
