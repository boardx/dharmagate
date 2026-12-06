"""Replay the built-in fixed room over Chromium's actual loopback WebSockets."""
import argparse
from contextlib import ExitStack
import json
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]


def main(ws, sdk, out):
    out.mkdir(parents=True,exist_ok=True)
    with ExitStack() as stack:
        def start():
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-',sdk],
                                  stdout=subprocess.PIPE,text=True,cwd=ROOT)
            stack.callback(proc.stdout.close)
            stack.callback(proc.wait)
            stack.callback(proc.terminate)
            return json.loads(proc.stdout.readline())['origin']
        origin,other=start(),start()
        driver=stack.enter_context(sync_playwright())
        def page(args,touch=False):
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=args)
            stack.callback(browser.close)
            ctx=browser.new_context(viewport={'width':390 if touch else 950,'height':800},
                                    has_touch=touch,is_mobile=touch,reduced_motion='reduce')
            return ctx.new_page()
        a=page(['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        b=page(['--disable-webgl'],True)
        streams=[[],[]]
        for p,frames in zip((a,b),streams):
            def opened(socket,target=frames):
                socket.on('framereceived',lambda raw:target.append(json.loads(raw)))
            p.on('websocket',opened)
        def enter(p,host,lang,name,touch):
            print('opening',lang,flush=True)
            p.on('pageerror',lambda e:print('page error',str(e),flush=True))
            p.goto(host+'/development/quiet-hall/rehearsal?lang='+lang)
            p.locator('#rehearsal-entry').click()
            p.locator('#sample-enter').click()
            p.locator('#room-name').fill(name)
            join=p.locator('#room-join')
            if touch: join.tap()
            else: join.press('Enter')
        def roster(p):return p.locator('#room-peers li')
        enter(a,origin,'en','Lotus',False)
        print('entered desktop',flush=True)
        a.locator('#enable').click()
        expect(a.locator('#globe canvas').first).to_be_visible(timeout=65000)
        enter(b,origin,'zh','松',True)
        assert not b.evaluate("!!document.createElement('canvas').getContext('webgl2')")
        print('checking roster',flush=True)
        expect(roster(a)).to_have_count(2)
        expect(roster(b)).to_have_count(2)
        def peer(frames,name):
            return next(p for msg in reversed(frames) if msg['type']=='state' for p in msg['peers'] if p['name']==name)
        aid=peer(streams[1],'Lotus')['id']
        bid=peer(streams[0],'松')['id']
        assert aid!=bid
        bx=peer(streams[0],'松')['position']['x']
        b.locator('[data-move=east]').tap()
        expect(a.locator('#room-space text[data-member="'+bid+'"]')).to_have_attribute('x',str(120+(bx+.8)*2))
        a.locator('#room-space').press('ArrowUp')
        expect(b.locator('#room-space text[data-member="'+aid+'"]')).to_have_attribute('y','108.4')
        b.locator('#avatar-wave').tap()
        expect(a.locator('#room-peers li[data-member="'+bid+'"]')).to_contain_text('waving')
        wave=next(m for m in reversed(streams[0]) if m['type']=='wave')
        assert wave['id']==bid and wave['room']=='huazang-preview'
        a.screenshot(path=out/'desktop-wave.png')
        b.screenshot(path=out/'touch-flat.png')
        positions={name:peer(streams[0],name)['position'] for name in ['Lotus','松']}
        modes={name:peer(streams[0],name)['mode'] for name in positions}
        assert set(modes.values())=={'2d','3d'},modes
        assert b.request.post(origin+'/development/disconnect',headers={'origin':origin}).status==204
        expect(roster(a)).to_have_count(1)
        expect(b.locator('#room-join')).to_have_text('重试加入')
        b.locator('#room-join').tap()
        print('checking roster',flush=True)
        expect(roster(a)).to_have_count(2)
        assert peer(streams[0],'松')['id']==bid
        expect(a.locator('#room-peers li[data-member="'+bid+'"]')).not_to_contain_text('waving')
        b.locator('#room-leave').tap()
        expect(roster(a)).to_have_count(1)
        a_frames=len(streams[0])
        enter(b,other,'zh','访客',True)
        expect(roster(b)).to_have_count(1)
        b.locator('#avatar-wave').tap()
        expect(roster(b)).to_contain_text('挥手')
        other_id=peer(streams[1],'访客')['id']
        assert other_id not in (aid,bid)
        expect(roster(a)).to_have_count(1)
        assert all(other_id not in json.dumps(m) for m in streams[0][a_frames:])
        assert not any(m['type']=='wave' and m['id']==other_id for m in streams[0])
        wrong=a.evaluate("""()=>new Promise(resolve=>{const s=new WebSocket(location.origin.replace('http','ws')+'/preview/globe/room');
          s.onopen=()=>s.send(JSON.stringify({type:'join',room:'other-room',name:'visitor'}));
          s.onmessage=e=>{resolve(JSON.parse(e.data).code);s.close();}})""")
        assert wrong=='wrong_room'
        result={'positions':positions,'modes':modes,'rooms':2,'wave':{'room':wave['room'],'uuidEvent':True},
                'realWebSocketFrames':[len(f) for f in streams],'reconnectPreservedSession':True,'postLeavePeerCount':1,
                'otherRoomFramesLeaked':0,'wrongRoom':wrong,'scope':'Two Chromium processes, loopback room services and local sessions; software WebGL and touch emulation.'}
        (out/'browser.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--ws',required=True)
    args.add_argument('--sdk',required=True)
    args.add_argument('--out',required=True,type=Path)
    main(**vars(args.parse_args()))
