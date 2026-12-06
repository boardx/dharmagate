"""Run one 16-seat local event with a visible browser and 15 independent WebSocket clients."""
import argparse
import asyncio
import json
import os
from pathlib import Path
import shutil
import tempfile
from time import monotonic

import aiohttp
from playwright.async_api import async_playwright,expect
import test_directory_history as directory

ROOM='huazang-preview'
QUERY='/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&room=huazang-preview&lang=en'


async def until(check,seconds=15):
    async with asyncio.timeout(seconds):
        while not check():await asyncio.sleep(.05)


class Guest:
    def __init__(self,origin,name):
        self.origin,self.name=origin,name
        self.http=aiohttp.ClientSession(cookie_jar=aiohttp.CookieJar(unsafe=True))
        self.ws=self.reader=None
        self.identity=None
        self.state={}
        self.states=0
        self.duplicate=False
    async def open(self,host_ticket=None):
        async with self.http.get(self.origin+QUERY) as res:assert res.status==200
        if host_ticket:
            async with self.http.post(self.origin+'/development/host',headers={'origin':self.origin,'authorization':'Bearer '+host_ticket}) as res:assert res.status==204
        self.ws=await self.http.ws_connect(self.origin+'/preview/globe/room',origin=self.origin)
        await self.ws.send_json({'type':'join','room':ROOM,'name':self.name})
        welcome=await self.ws.receive_json(timeout=10)
        assert welcome['type']=='welcome',welcome
        assert self.identity in (None,welcome['id'])
        self.identity=welcome['id']
        async def receive():
            async for message in self.ws:
                if message.type!=aiohttp.WSMsgType.TEXT:continue
                value=json.loads(message.data)
                if value.get('type')=='state':
                    assert value['room']==ROOM
                    ids=[p['id'] for p in value['peers']]
                    self.duplicate |= len(ids)!=len(set(ids))
                    self.state=value;self.states+=1
        self.reader=asyncio.create_task(receive())
    async def disconnect(self):
        if self.ws:await self.ws.close()
        if self.reader:await self.reader
        self.state={}
    async def close(self):
        try:await self.disconnect()
        finally:await self.http.close()


async def main(ws,out,seconds):
    out.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        html=Path(tmp)/'map.html';html.write_text(directory.DirectoryHistoryTest().gate_shell())
        proc=await asyncio.create_subprocess_exec('node','tools/cloud-practice/fixed-room-preview.mjs',str(ws),str(html),
            env={**os.environ,'DG_FIXED_ROOM_SEATING':'event-sixteen'},stdout=asyncio.subprocess.PIPE)
        clients=[]
        try:
            host=json.loads(await proc.stdout.readline());origin=host['origin']
            async with async_playwright() as pw:
                browser=await pw.chromium.launch(executable_path=shutil.which('chromium'))
                async def browser_guest(name):
                    page=await browser.new_page(viewport={'width':720,'height':860})
                    await page.goto(origin+QUERY)
                    await page.locator('#room-name').fill(name);await page.locator('#room-join').click()
                    return page
                watched=await browser_guest('Window')
                for i in range(14):
                    guest=Guest(origin,'Guest '+str(i+1));clients.append(guest);await guest.open()
                await expect(watched.locator('#room-peers li')).to_have_count(15)
                overflow=await browser_guest('Overflow')
                await expect(overflow.locator('#room-status')).to_contain_text('reserved for the host')
                leader=Guest(origin,'Host');clients.append(leader);await leader.open(host['hostTicket'])
                await leader.ws.send_json({'type':'hostcreate'})
                await until(lambda:all(p.state.get('host')==leader.identity for p in clients))
                await overflow.locator('#room-join').click()
                await expect(overflow.locator('#room-status')).to_contain_text('full')
                labels=watched.locator('#room-space text[data-member]')
                await expect(labels).to_have_count(16)
                original_ids=await labels.evaluate_all('list=>list.map(el=>el.dataset.member).sort()')
                assert len(set(original_ids))==16
                window_id,=set(original_ids)-{peer.identity for peer in clients}
                started=monotonic();checks=[];iteration=0;rejoined=False
                async def check():
                    nonlocal iteration,rejoined
                    elapsed=monotonic()-started
                    if not rejoined and elapsed>=seconds/2:
                        # Terminate the live browser transport without sending a leave command.
                        cut=await watched.request.post(origin+'/development/disconnect',headers={'origin':origin})
                        assert cut.status==204
                        await expect(watched.locator('#room-join')).to_have_text('Retry joining')
                        await until(lambda:all(len(p.state.get('peers',[]))==15 and
                            all(peer['id']!=window_id for peer in p.state['peers']) for p in clients))
                        await watched.locator('#room-join').click()
                        await expect(watched.locator('#room-space text[data-member="'+window_id+'"]')).to_have_count(1)
                        rejoined=True
                    sender=clients[iteration%len(clients)]
                    x=(iteration%30)/10;z=(iteration//30)%30/10
                    await sender.ws.send_json({'type':'position','x':x,'z':z})
                    def delivered(p):
                        return len(p.state.get('peers',[]))==16 and any(peer['id']==sender.identity and peer['position']=={'x':x,'z':z} for peer in p.state['peers'])
                    await until(lambda:all(delivered(peer) for peer in clients))
                    await until_browser(watched,sender.identity,120+x*2,110-z*2)
                    ids=await labels.evaluate_all('list=>list.map(el=>el.dataset.member).sort()')
                    assert ids==original_ids and all(not peer.duplicate for peer in clients)
                    checks.append({'elapsedSeconds':round(monotonic()-started,3),'sender':sender.name,'x':x,'z':z,'renderedAndUnique':len(ids),'networkObservers':len(clients),'reconnected':rejoined})
                    iteration+=1
                    (out/'samples.json').write_text(json.dumps(checks,indent=2))
                while True:
                    await check()
                    remaining=seconds-(monotonic()-started)
                    if remaining<=0:break
                    await asyncio.sleep(min(5,remaining))
                assert rejoined
                await watched.locator('#room-peers').screenshot(path=out/'roster.png')
                await watched.locator('#room-leave').click()
                await overflow.locator('#room-join').click()
                await expect(overflow.locator('#room-peers li')).to_have_count(16)
                summary={'elapsedSeconds':checks[-1]['elapsedSeconds'],'requestedSeconds':seconds,'samples':len(checks),
                         'joinedWebSocketClients':16,'visibleChromiumMember':1,'protocolClients':15,'peakDistinct':16,
                         'abruptBrowserSocketTerminated':True,'reconnectIdentityRetained':True,'duplicateIds':False,'hostSeatReserved':True,'authorizedHost':True,
                         'seventeenthRejectedThenJoined':True,'leastSnapshotsPerProtocolClient':min(p.states for p in clients)}
                (out/'result.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary),flush=True)
                await browser.close()
        finally:
            await asyncio.gather(*(client.close() for client in clients))
            proc.terminate();await proc.wait()


async def until_browser(page,identity,x,y):
    await page.wait_for_function("""([id,x,y])=>{const el=document.querySelector('#room-space text[data-member="'+id+'"]');
       return el && Math.abs(+el.getAttribute('x')-x)<.001 && Math.abs(+el.getAttribute('y')-y)<.001}""",arg=[identity,x,y],timeout=15000)


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--ws',required=True,type=Path)
    args.add_argument('--out',required=True,type=Path)
    args.add_argument('--seconds',type=int,default=900)
    opts=args.parse_args()
    if opts.seconds<10:args.error('a reconnect run needs at least ten seconds')
    asyncio.run(main(opts.ws.resolve(),opts.out.resolve(),opts.seconds))
