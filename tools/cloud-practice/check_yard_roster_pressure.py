"""Exercise a real loopback roster while one socket stalls and another reconnects."""
import argparse
import asyncio
import json
from pathlib import Path
import aiohttp
from aiohttp import web
from measure_yard_capacity import API,InstrumentedFixture


async def scenario():
    fixture=InstrumentedFixture(('first','second'))
    app=fixture.create_app()
    app.on_response_prepare.append(fixture.on_response)
    runner=web.AppRunner(app,access_log=None)
    await runner.setup()
    held=asyncio.Event();release=asyncio.Event();fence=asyncio.Event();events=[];sockets=[]
    try:
        await web.TCPSite(runner,'127.0.0.1',0).start()
        host='http://127.0.0.1:'+str(runner.addresses[0][1])+API
        async with aiohttp.ClientSession() as http:
            async def join(pid,name,room='first'):
                h={'Cookie':'yard_fixture_visitor='+pid}
                for path,data in [('/redeem',{'token':'issued-'+room}),('/rooms/'+room+'/join',{'name':name})]:
                    async with http.post(host+path,json=data,headers=h) as resp:
                        assert resp.status==200,(path,resp.status)
                ws=await http.ws_connect(host+'/rooms/'+room+'/socket',headers=h)
                sockets.append(ws);return ws
            async def watch(ws):
                async for envelope in ws:
                    if envelope.type==aiohttp.WSMsgType.TEXT:
                        msg=envelope.json()
                        if msg.get('testFence')=='roster-pressure':fence.set()
                        if msg['type']=='snapshot':
                            events.append({p['id']:p['name'] for p in msg['people']})
            await join('p00','slow')
            observer=await join('p01','observer')
            visitor=await join('p02','original')
            outsider=await join('p03','other room','second')
            listener=asyncio.create_task(watch(observer))
            destination=fixture.rooms['first']['p00'][0]
            send=destination.send_json
            async def delayed(msg):
                await send(msg)
                if msg['type']=='snapshot' and not held.is_set():
                    held.set()
                    await release.wait()
            destination.send_json=delayed
            task=asyncio.create_task(fixture.snapshot('first'))
            try:
                await asyncio.wait_for(held.wait(),5)
                await visitor.close()
                while 'p02' in fixture.rooms['first']:await asyncio.sleep(.001)
                await join('p02','returned')
                fresh=asyncio.create_task(fixture.snapshot('first'))
                await outsider.send_json({'type':'circle_status'})
                separate=await outsider.receive_json(timeout=5)
                assert [p['id'] for p in separate['people']]==['p03']
                while not events or events[-1].get('p02')!='returned':await asyncio.sleep(.001)
                before=list(events)
                release.set();await asyncio.gather(task,fresh)
                # The marker follows all roster sends on this observer's socket.
                await fixture.rooms['first']['p01'][0].send_json({'type':'test_marker','testFence':'roster-pressure'})
                await asyncio.wait_for(fence.wait(),5)
                final=list(events)
            finally:
                release.set()
                for ws in sockets:await ws.close()
                await listener
    finally:
        release.set();await runner.cleanup()
    cleanup={'sockets':fixture.open_sockets,'roomMembers':sum(len(clients) for clients in fixture.rooms.values()),
             'reservations':len(fixture.reservations)}
    assert not any(cleanup.values()),cleanup
    return {'beforeRelease':before,'finalRosters':final,'lastVisitorName':final[-1].get('p02'),
            'otherRoom':[p['id'] for p in separate['people']],'cleanup':cleanup}


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('output',type=Path);p.add_argument('--observe',action='store_true')
    args=p.parse_args();res=asyncio.run(asyncio.wait_for(scenario(),15))
    args.output.write_text(json.dumps(res,indent=2)+'\n')
    if not args.observe:
        assert [r.get('p02') for r in res['finalRosters']]==['original',None,'returned'],res
