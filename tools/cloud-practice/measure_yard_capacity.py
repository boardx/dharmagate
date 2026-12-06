"""Run fixed 48- and 72-socket development measurements against a fresh loopback fixture."""
import argparse
import asyncio
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import math
import multiprocessing
from pathlib import Path
import platform
from tempfile import NamedTemporaryFile
from time import monotonic, monotonic_ns

import aiohttp
from aiohttp import web

from yard_room_fixture import YardRoomFixture


ROOMS = ('first', 'second', 'third')
SLOTS = 24
API = '/api/earth/yard'


def guests(count):
    return [f'p{i:02}' for i in range(count)]


def quantiles(samples):
    ordered = sorted(samples)
    if not ordered:
        return {'samples':0, 'p95Ms':None, 'maxMs':None}
    return {'samples':len(ordered), 'p95Ms':round(ordered[math.ceil(.95*len(ordered))-1], 3),
            'maxMs':round(ordered[-1], 3)}


class InstrumentedFixture(YardRoomFixture):
    def __init__(self, rooms):
        self.init_rooms(rooms)
        self.invites = {'issued-'+name:name for name in rooms}
        self.members = {pid:{'alternatives':True} for pid in guests(SLOTS * len(rooms))}
        self.layout = {'version':1, 'items':[]}
        self.html = 'Loopback capacity fixture'
        self.bundle = b''
        self.statuses = Counter()
        self.open_sockets = self.peak_sockets = self.errors = self.sent_chats = 0

    async def on_response(self, request, response):
        self.statuses[response.status] += 1
        if response.status == 101:
            request['upgraded'] = True
            self.open_sockets += 1
            self.peak_sockets = max(self.peak_sockets, self.open_sockets)

    async def handle(self, request):
        try:
            return await super().handle(request)
        except Exception:
            self.errors += 1
            raise
        finally:
            if request.get('upgraded'):
                self.open_sockets -= 1

    def record_delivery(self, room, target, message):
        if message['type'] == 'chat':
            self.sent_chats += 1


def server_process(channel, room_count):
    async def serve():
        fixture = InstrumentedFixture(ROOMS[:room_count])
        app = fixture.create_app()
        app.on_response_prepare.append(fixture.on_response)
        runner = web.AppRunner(app, access_log=None, shutdown_timeout=3)
        await runner.setup()
        try:
            await web.TCPSite(runner,'127.0.0.1',0).start()
            channel.send(runner.addresses[0][1])
            await asyncio.to_thread(channel.recv)
        finally:
            await runner.cleanup()
        channel.send(dict(httpStatuses=dict(fixture.statuses), unhandledErrors=fixture.errors,
                          chatDeliveries=fixture.sent_chats, peakUpgradedSockets=fixture.peak_sockets,
                          openAfterCleanup=fixture.open_sockets,
                          remainingMembers=sum(map(len,fixture.rooms.values())),
                          remainingReservations=len(fixture.reservations)))
    try:
        asyncio.run(serve())
    finally:
        channel.close()


class Peer:
    def __init__(self, pid, http, base, run):
        self.pid, self.http, self.base, self.run = pid, http, base, run
        self.room = self.socket = self.listener = None
        self.people = set()
        self.alternatives = {}
        self.headers = {'Cookie': 'yard_fixture_visitor=' + pid}

    async def post(self, path, payload):
        async with self.http.post(self.base+path, headers=self.headers, json=payload,
                                  allow_redirects=False) as response:
            return response.status, await response.json()

    async def redeem(self, room, token=None):
        status, data = await self.post('/redeem', {'token':token if token is not None else 'issued-'+room})
        if status != 200 or data['room'] != room:
            raise RuntimeError('Fixture invitation redemption failed')

    async def join(self, room):
        started = monotonic_ns()
        status, data = await self.post('/rooms/'+room+'/join', {'name':self.pid})
        self.run.join_latency[status].append((monotonic_ns()-started)/1e6)
        if status == 409:
            if data.get('error') != 'YARD_ROOM_FULL' or data.get('room') != room:
                raise RuntimeError('Unexpected rejection')
            self.alternatives = {option['room']:option['token'] for option in data['alternatives']}
            return False
        if status != 200 or data['id'] != self.pid or data['room'] != room:
            raise RuntimeError('Fixture room admission failed')
        return True

    async def connect(self, room):
        self.room, self.people = room, set()
        started = monotonic_ns()
        self.socket = await self.http.ws_connect(self.base+'/rooms/'+room+'/socket', headers=self.headers)
        self.run.upgrade_latency.append((monotonic_ns()-started)/1e6)
        self.listener = asyncio.create_task(self.receive(self.socket))

    async def receive(self, ws):
        async for envelope in ws:
            if envelope.type != aiohttp.WSMsgType.TEXT:
                self.run.unexpected += 1
                continue
            message = envelope.json()
            kind = message.get('type')
            if kind == 'snapshot':
                if message['room'] != self.room:
                    self.run.cross_room += 1
                self.people = {member['id'] for member in message['people']}
            elif kind == 'chat':
                self.run.received(self, message)
            else:
                self.run.unexpected += 1
            self.run.updated.set()

    async def close(self):
        if self.socket:
            await self.socket.close()
            await self.listener


class Stage:
    require_preview_membership = True

    def __init__(self, room_count):
        self.rooms = ROOMS[:room_count]
        self.join_latency = {200:[],409:[]}
        self.upgrade_latency = []
        self.plans = {}
        self.cross_room = self.duplicates = self.unexpected = 0
        self.updated = asyncio.Event()
        self.checkpoints = []
        self.hot_room = {}
        self.reconnect = {}
        self.last_wave = 0

    def received(self, peer, message):
        plan = self.plans.get(message.get('text'))
        if plan is None or message.get('name') != plan['sender']:
            self.unexpected += 1
        elif message.get('room') != plan['room'] or peer.room != plan['room'] or peer.pid not in plan['targets']:
            self.cross_room += 1
        elif peer.pid in plan['seen']:
            self.duplicates += 1
        else:
            plan['seen'][peer.pid] = (monotonic_ns() - plan['start'])/1e6

    async def wait_for(self, predicate, seconds=5):
        deadline = monotonic() + seconds
        while not predicate():
            self.updated.clear()
            remaining = deadline-monotonic()
            if remaining <= 0:
                return False
            try:
                await asyncio.wait_for(self.updated.wait(),remaining)
            except TimeoutError:
                return predicate()
        return True

    async def checkpoint(self, label, peers):
        for peer in peers:
            peer.people = set()
        groups = {room:[p for p in peers if p.room==room] for room in self.rooms}
        for members in groups.values():
            await members[0].socket.send_json({'type':'circle_status'})
        expected = {room:{p.pid for p in members} for room,members in groups.items()}
        if not await self.wait_for(lambda: all(p.people==expected[p.room] for p in peers)):
            raise RuntimeError('Actual room membership did not match the client cohort at '+label)
        self.checkpoints.append({'phase':label,'actualMembers':{r:len(ids) for r,ids in expected.items()},
                                 'actualClientSnapshotsMatched':len(peers)})

    async def wave(self, label, peers):
        # The room dispatcher applies a real one-second per-sender chat cooldown.
        await asyncio.sleep(max(0,1.05-(monotonic()-self.last_wave)))
        async def send(peer):
            tag = label+'-'+peer.pid
            self.plans[tag] = dict(phase=label, sender=peer.pid, room=peer.room,
                                  targets={p.pid for p in peers if p.room==peer.room},
                                  seen={}, start=monotonic_ns())
            await peer.socket.send_json({'type':'chat','requestId':tag,'text':tag})
        await asyncio.gather(*(send(p) for p in peers))
        await self.wait_for(lambda: all(len(p['seen'])==len(p['targets']) for p in self.plans.values()))
        self.last_wave = monotonic()

    async def execute(self, base):
        async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(limit=150),
                timeout=aiohttp.ClientTimeout(total=8),trust_env=False) as http:
            peers = [Peer(pid,http,base,self) for pid in guests(SLOTS*len(self.rooms))]
            try:
                # No upgrades until all 26 simultaneous admissions return. A
                # check against already-open sockets alone would overbook here.
                contenders = peers[:SLOTS+2]
                await asyncio.gather(*(p.redeem('first') for p in contenders))
                admitted = await asyncio.gather(*(p.join('first') for p in contenders))
                winners = [p for p,ok in zip(contenders,admitted) if ok]
                rejected = [p for p,ok in zip(contenders,admitted) if not ok]
                self.hot_room.update(concurrentJoinRequests=len(contenders),accepted=len(winners),full409=len(rejected))
                if len(winners)!=SLOTS or len(rejected)!=2:
                    raise RuntimeError('Concurrent hot-room admissions exceeded the fixed capacity')
                await asyncio.gather(*(p.connect('first') for p in winners))
                remaining = rejected+peers[len(contenders):]
                for i,room in enumerate(self.rooms[1:]):
                    cohort = remaining[i*SLOTS:(i+1)*SLOTS]
                    await asyncio.gather(*(p.redeem(room,p.alternatives[room] if p in rejected else None)
                                           for p in cohort))
                    if not all(await asyncio.gather(*(p.join(room) for p in cohort))):
                        raise RuntimeError('Alternate room failed to admit its cohort')
                    await asyncio.gather(*(p.connect(room) for p in cohort))
                self.hot_room['rejectedVisitorsJoinedAlternate'] = sum(
                    p.room == 'second' and not p.socket.closed for p in rejected)
                await self.checkpoint('all_joined',peers)
                await self.wave('all_joined',peers)

                first,second = winners[0],rejected[0]
                await second.close()
                await second.redeem('first')
                accepted = await second.join('first')
                self.hot_room['full409DuringSwap'] = int(not accepted)
                if accepted:
                    raise RuntimeError('Full room admitted extra visitor')
                # Previewing another invitation preserves the active room. Explicit admission
                # to the new one frees the old slot before its replacement can subscribe.
                await first.redeem('second')
                if self.require_preview_membership and first.socket.closed:
                    raise RuntimeError('Preview interrupted membership')
                if not await first.join('second'):
                    raise RuntimeError('Alternate join failed')
                await asyncio.wait_for(first.listener,3)
                if not first.socket.closed:
                    raise RuntimeError('Old-room socket survived the switch')
                if not await second.join('first'):
                    raise RuntimeError('Vacated slots did not recover')
                await asyncio.gather(first.connect('second'),second.connect('first'))
                self.hot_room['recoveredVacatedSlots'] = sum(not p.socket.closed for p in (first,second))
                await self.checkpoint('after_room_swap',peers)
                await self.wave('after_room_swap',peers)

                reconnecting = [next(p for p in peers if p.room==room) for room in self.rooms]
                await asyncio.gather(*(p.close() for p in reconnecting))
                if not all(await asyncio.gather(*(p.join(p.room) for p in reconnecting))):
                    raise RuntimeError('An existing cohort could not reconnect')
                await asyncio.gather(*(p.connect(p.room) for p in reconnecting))
                self.reconnect = dict(attempted=len(reconnecting),upgraded=sum(not p.socket.closed for p in reconnecting))
                await self.checkpoint('after_reconnect',peers)
                await self.wave('after_reconnect',peers)
            finally:
                await asyncio.gather(*(p.close() for p in peers))


def summarize(stage, telemetry):
    phases = []
    for label in ('all_joined','after_room_swap','after_reconnect'):
        plans = [p for p in stage.plans.values() if p['phase']==label]
        expected = sum(len(p['targets']) for p in plans)
        observed = [v for plan in plans for v in plan['seen'].values()]
        phases.append(dict(phase=label, actualSenders=len(plans), sentMessages=len(plans),
                           expectedDeliveries=expected, uniqueReceipts=len(observed),
                           missing=expected-len(observed), sendToReceipt=quantiles(observed)))
    clients = len(stage.rooms)*SLOTS
    upgrades = clients + 2 + len(stage.rooms)
    passed = (all(row['uniqueReceipts']==clients*SLOTS and row['sentMessages']==clients for row in phases)
              and not any((stage.cross_room,stage.duplicates,stage.unexpected,telemetry['unhandledErrors'],
                           telemetry['openAfterCleanup'],telemetry['remainingMembers'],telemetry['remainingReservations']))
              and telemetry['peakUpgradedSockets']==clients and len(stage.upgrade_latency)==upgrades
              and telemetry['httpStatuses'].get(101)==upgrades and telemetry['httpStatuses'].get(409)==3
              and telemetry['chatDeliveries']==sum(p['uniqueReceipts'] for p in phases))
    all_receipts = [latency for plan in stage.plans.values() for latency in plan['seen'].values()]
    participants = {plan['sender'] for plan in stage.plans.values()}
    return dict(passed=passed, actualParticipants=len(participants), perRoomCapacity=SLOTS, roomCount=len(stage.rooms),
                simulatedOccupiedSlots=0, hotRoom=stage.hot_room, reconnect=stage.reconnect,
                totalSentMessages=len(stage.plans), totalUniqueReceipts=len(all_receipts),
                totalMissing=sum(p['missing'] for p in phases), sendToReceiptAllPhases=quantiles(all_receipts),
                expectedUpgradeCount=upgrades, join200=quantiles(stage.join_latency[200]),
                join409=quantiles(stage.join_latency[409]), websocketHandshake=quantiles(stage.upgrade_latency),
                membership=stage.checkpoints, phases=phases, duplicateReceipts=stage.duplicates,
                crossRoomReceipts=stage.cross_room, unexpectedMessages=stage.unexpected, server=telemetry)


def measure(room_count):
    mp = multiprocessing.get_context('spawn')
    parent, child = mp.Pipe()
    proc = mp.Process(target=server_process,args=(child,room_count))
    proc.start()
    child.close()
    try:
        if not parent.poll(10):
            raise RuntimeError('Loopback fixture startup timed out')
        port = parent.recv()
        stage = Stage(room_count)
        async def run():
            async with asyncio.timeout(45):
                await stage.execute(f'http://127.0.0.1:{port}'+API)
        asyncio.run(run())
        parent.send('stop')
        if not parent.poll(8):
            raise RuntimeError('Loopback fixture cleanup timed out')
        return summarize(stage,parent.recv())
    finally:
        parent.close()
        proc.join(timeout=3)
        if proc.is_alive():
            proc.terminate()
            proc.join()


def run_ladder(report, output, measure_stage, room_counts=(2,3)):
    attempts=report['attempts']=[]
    report['plannedRooms']=list(room_counts)
    try:
        for room_count in report['plannedRooms']:
            attempt={'rooms':room_count,'plannedSockets':room_count*SLOTS,'actualParticipants':None,
                     'cloudAccountQuota':None,'cloudBilledCost':None}
            attempts.append(attempt)
            start=monotonic()
            try:
                stage = measure_stage(room_count)
            except (Exception,KeyboardInterrupt) as exc:
                attempt['outcome']='interrupted' if isinstance(exc,KeyboardInterrupt) else 'error'
                report['stoppedAt'] = {'rooms': room_count, 'reason': type(exc).__name__}
                raise
            finally:
                attempt['elapsedMs']=round((monotonic()-start)*1000,3)
            report['stages'].append(stage)
            attempt['actualParticipants']=stage.get('actualParticipants')
            attempt['outcome']='passed' if stage['passed'] else 'failed'
            if not stage['passed']:
                report['stoppedAt'] = {'rooms': room_count, 'reason': 'stage-checks-failed'}
                raise SystemExit('Local capacity checks failed; inspect report.')
    finally:
        with NamedTemporaryFile(mode='w', dir=output.parent, delete=False) as temp:
            temp.write(json.dumps(report, indent=2) + '\n')
        Path(temp.name).replace(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--max-rooms',type=int,choices=(2,3),default=3,
                        help='Stop at the 48-socket (2 rooms) or 72-socket (3 rooms) local stage.')
    args = parser.parse_args()
    report = dict(scope='Development only. Fresh isolated aiohttp browser-test fixture process and actual '
                  'WebSocket clients on IPv4 loopback, no browser or external service.',
                  measuredAt=datetime.now(timezone.utc).isoformat(),
                  python=platform.python_version(),aiohttp=aiohttp.__version__,
                  percentileMethod='Nearest rank; monotonic time at client application send to validated receipt, including sender echo.',
                  historicalComparison='Historical 48-connection service and raw run unavailable; no same-version comparison.',
                  productionCapacity=None,
                  quotaAndCostScope='No Cloudflare account or billing meter is attached to this local fixture.',
                  stopPolicy='Stop before the next stage on failed checks, an exception, or operator interruption.',
                  sourceSha256={name: hashlib.sha256(Path(__file__).with_name(name).read_bytes()).hexdigest()
                                for name in ('measure_yard_capacity.py','yard_room_fixture.py','yard_social.py')},
                  stages=[])
    run_ladder(report, args.output, measure, tuple(range(2,args.max_rooms+1)))


if __name__ == '__main__':
    main()
