"""Two authenticated Chromium clients, real room sockets and a mid-wave disconnect."""
import argparse
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def check(root, ws, prior):
    with ExitStack() as stack:
        keys = Path(stack.enter_context(tempfile.TemporaryDirectory()))/'accounts'
        subprocess.run(['node','tools/accounts/steward-development-credentials.mjs',str(keys),'--second-applicant'],
                       cwd=root,check=True,stdout=subprocess.DEVNULL)
        service = subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-'], cwd=root,
                     env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site','DG_STEWARD_DEV_CREDENTIALS':str(keys/'bindings.json')},
                     stdout=subprocess.PIPE,text=True)
        stack.callback(service.stdout.close); stack.callback(service.wait); stack.callback(service.terminate)
        origin = json.loads(service.stdout.readline())['origin']
        pw = stack.enter_context(sync_playwright())
        clients = []
        for account,nickname,touch in [('local-demo','Pine',False),('local-second','Cedar',True)]:
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
            stack.callback(browser.close)
            page = browser.new_page(viewport={'width':390 if touch else 980,'height':844},
                                    has_touch=touch,is_mobile=touch,reduced_motion='reduce')
            page.goto(origin+'/en/login')
            page.locator('input[name=credential]').fill((keys/(account+'.key')).read_text().strip())
            page.get_by_role('button',name='Sign in',exact=True).click()
            assert page.request.get(origin+'/development/room-session').status==204
            page.goto(origin+'/monastery/earth/sites/DG-01/room/huazang?lang=en')
            assert not page.evaluate("!!document.createElement('canvas').getContext('webgl2')")
            page.locator('#room-name').fill(nickname)
            join=page.locator('#room-join')
            join.tap() if touch else join.press('Enter')
            expect(page.locator('#room-status')).to_contain_text('presence is confirmed')
            clients.append(page)
        watcher,actor=clients
        target=watcher.locator('#room-space text').filter(has_text='Cedar')
        expect(target).to_have_count(1)
        member=target.get_attribute('data-member')
        watcher.evaluate("""id=>{
          window.changes=[];let last=null;
          const read=()=>{
            const label=document.querySelector('#room-space text[data-member="'+id+'"]');
            const roster=document.querySelector('#room-peers li[data-member="'+id+'"]');
            const value=[label?.textContent??null,roster?.textContent??null];
            if(JSON.stringify(value)!==last){
              changes.push({at:performance.now(),value});last=JSON.stringify(value);
            }
          };
          new MutationObserver(read).observe(document.getElementById('social'),{childList:true,subtree:true});
          read();
        }""",member)
        actor.locator('#avatar-wave').tap()
        expect(target).to_contain_text('waving')
        assert actor.request.post(origin+'/development/disconnect',headers={'Origin':origin}).status==204
        expect(target).to_have_count(0)
        actor.get_by_role('button',name='Retry joining').tap()
        expect(target).to_have_count(1)
        history=watcher.evaluate('changes')
        gone=next(i for i,v in enumerate(history) if v['value']==[None,None])
        first=history[gone+1]['value']
        ghost=all('waving' in text for text in first)
        print(json.dumps({'prior':prior,'history':history,'staleGestureAtRejoin':ghost}),flush=True)
        assert ghost==prior
        assert history[gone+1]['at']-history[1]['at']<1800
        actor.locator('#avatar-wave').tap()
        expect(target).to_contain_text('waving')
        actor.locator('#room-leave').tap()
        expect(target).to_have_count(0)
        expect(watcher.locator('#room-peers li')).to_have_count(1)
        watcher.locator('#room-leave').click()
        expect(watcher.locator('#room-space text')).to_have_count(0)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ws')
    parser.add_argument('--prior',type=Path)
    args=parser.parse_args()
    check(args.prior or ROOT,args.ws,bool(args.prior))
