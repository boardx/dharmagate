"""Replay two signed-in users on the local main-site room and inspect its actual rendered figures."""
from contextlib import ExitStack
import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PROBE = """window.avatarBody=id=>{
 const e=viewer?.entities.getById('avatar-'+id+'-body');
 if(!e)return null;
 const at=Cesium.JulianDate.now(),p=e.position.getValue(at),c=e.box.material.color.getValue(at);
 const q=Cesium.SceneTransforms.worldToWindowCoordinates(viewer.scene,p);
 return {picked:q?viewer.scene.pick(q)?.id?.id:null,xyz:[p.x,p.y,p.z],screen:q?[q.x,q.y]:null,viewport:[viewer.canvas.clientWidth,viewer.canvas.clientHeight],colour:'#'+Array.from(c.toBytes()).slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('')};
};
window.captureAvatarCanvas=()=>{viewer.render();return viewer.canvas.toDataURL("image/png").split(",")[1]};"""


def replay(ws, sdk, out):
    out.mkdir(parents=True, exist_ok=True)
    with ExitStack() as stack:
        private=Path(stack.enter_context(tempfile.TemporaryDirectory()))/'accounts'
        subprocess.run(['node','tools/accounts/steward-development-credentials.mjs',str(private),'--second-applicant'],cwd=ROOT,check=True)
        server=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-',sdk],
            cwd=ROOT,stdout=subprocess.PIPE,text=True,env={**os.environ,'DG_HOME_BRAND_ENTRY':'1','DG_FIXED_ROOM_ADMISSION':'main-site','DG_STEWARD_DEV_CREDENTIALS':str(private/'bindings.json')})
        stack.callback(server.stdout.close)
        stack.callback(server.wait)
        stack.callback(server.terminate)
        origin=json.loads(server.stdout.readline())['origin']
        driver=stack.enter_context(sync_playwright())
        def open_page(touch):
            args=['--disable-webgl'] if touch else ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),args=args)
            stack.callback(browser.close)
            return browser.new_context(viewport={'width':390 if touch else 1100,'height':844},is_mobile=touch,has_touch=touch,reduced_motion='reduce').new_page()
        a,b=open_page(False),open_page(True)
        source=(ROOT/'apps/web/src/earth/globe-preview-client.mjs').read_text()
        assert source.count('function clearAvatars()')==1
        a.route('**/preview/globe/local-map.js',lambda route:route.fulfill(content_type='text/javascript',
            body=source.replace('function clearAvatars()',PROBE+'function clearAvatars()')))
        hashes={}
        for page,account in [(a,'local-demo'),(b,'local-second')]:
            assert page.request.get(origin+'/development/room-session').status==401
            page.goto(origin+'/?lang=en')
            expect(page.locator('.dg-brand-card img')).to_have_count(2)
            page.wait_for_function("Array.from(document.querySelectorAll('.dg-brand-card img')).every(i=>i.complete&&i.naturalWidth)")
            for src in page.locator('.dg-brand-card img').evaluate_all('(images)=>images.map(i=>i.getAttribute("src"))'):
                digest=hashlib.sha256(page.request.get(origin+src).body()).hexdigest()
                assert digest==hashlib.sha256((ROOT/'apps/web/public'/src.lstrip('/')).read_bytes()).hexdigest()
                hashes[src]=digest
            with page.expect_popup() as pending:
                page.locator('[data-main-login]').click()
            login=pending.value
            login.locator('input[name=credential]').fill((private/(account+'.key')).read_text().strip())
            login.get_by_role('button',name='Sign in',exact=True).click()
            assert page.request.get(origin+'/development/room-session').status==204
            login.close()
        print('Two separate credential-bound sessions established',flush=True)
        for target in ['.dg-brand-card[href^="/world"]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]','[data-room-entry]']:
            a.locator(target).click()
        assert '/monastery/earth/sites/DG-01/room/huazang?' in a.url
        invite=a.locator('[data-room-invite]').get_attribute('href')
        b.goto(invite)
        assert not b.evaluate("!!document.createElement('canvas').getContext('webgl2')")
        a.locator('#enable').click()
        expect(a.locator('#globe canvas').first).to_be_visible(timeout=65000)
        for page,choice in [(a,'plum'),(b,'gold')]:
            page.locator('#room-name').fill('Lotus')
            page.locator('#avatar-preset').select_option(choice)
            if page==a:page.locator('#room-join').press('Enter')
            else:page.locator('#room-join').tap()
            expect(page.locator('#room-peers li').first).to_be_visible()
        def self_id(page):
            return page.locator('#room-peers li').filter(has_text='(you)').get_attribute('data-member')
        aid,bid=self_id(a),self_id(b)
        assert aid and bid and aid!=bid
        def figure(page,member,preset,colour):
            row=page.locator(f'#room-peers li[data-member="{member}"]')
            expect(row).to_contain_text('Lotus')
            expect(row.locator('[data-avatar-preset]')).to_have_attribute('data-avatar-preset',preset)
            dot=page.locator(f'#room-space circle[data-member="{member}"]')
            expect(dot).to_have_attribute('fill',colour)
            return [float(dot.get_attribute(key)) for key in ('cx','cy')]
        def body(member,colour):
            a.wait_for_function('([id,c])=>window.avatarBody(id)?.colour===c',arg=[member,colour])
            return a.evaluate('id=>window.avatarBody(id)',member)
        for page in [a,b]:
            expect(page.locator('#room-peers li')).to_have_count(2)
            axy=figure(page,aid,'plum','#957591')
            bxy=figure(page,bid,'gold','#b9954b')
            assert math.dist(axy,bxy)>=15
        for member in (aid,bid):
            a.wait_for_function("id=>window.avatarBody(id)?.picked==='avatar-'+id+'-body'",arg=member,timeout=30000)
        model=[body(aid,'#957591'),body(bid,'#b9954b')]
        for part in model:part['picked']='own body'
        separation=math.dist(*[p['xyz'] for p in model])
        assert separation>=7.5
        for part in model:
            assert part['screen'] and all(0<v<limit for v,limit in zip(part['screen'],part['viewport'])),part
        assert math.dist(model[0]['screen'],model[1]['screen'])>8
        print('Two distinct 2D circles and Cesium body hits',flush=True)
        b.locator('#room-space').screenshot(path=out/'two-figures.png')
        pixels=a.evaluate('()=>window.captureAvatarCanvas()')
        (out/'cesium.png').write_bytes(base64.b64decode(pixels))
        b.locator('#avatar-preset').select_option('sage')
        figure(a,bid,'sage','#6d987c')
        figure(a,aid,'plum','#957591')
        body(bid,'#6d987c')
        def absent(member):
            expect(a.locator('#room-peers li')).to_have_count(1)
            expect(a.locator(f'#room-space circle[data-member="{member}"]')).to_have_count(0)
            a.wait_for_function('id=>window.avatarBody(id)===null',arg=member)
        print('Appearance update visible in both views',flush=True)
        assert b.request.post(origin+'/development/disconnect',headers={'origin':origin}).status==204
        absent(bid)
        expect(b.locator('#room-join')).to_be_enabled()
        b.locator('#room-join').tap()
        expect(b.locator('#room-peers li')).to_have_count(2,timeout=15000)
        figure(a,bid,'sage','#6d987c')
        assert self_id(b)==bid
        b.locator('#room-leave').tap()
        absent(bid)
        expect(b.locator('#room-join')).to_be_enabled()
        b.locator('#room-join').tap()
        expect(b.locator('#room-peers li')).to_have_count(2,timeout=15000)
        figure(a,bid,'sage','#6d987c')
        logout=b.context.new_page()
        logout.goto(origin+'/?lang=en')
        logout.locator('#development-sign-out').click()
        absent(bid)
        assert b.request.get(origin+'/development/room-session').status==401
        assert a.request.get(origin+'/development/room-session').status==204
        a.locator('#room-leave').click()
        expect(a.locator('#room-peers li')).to_have_count(0)
        evidence=dict(brandedImages=hashes,canonicalRoom=True,distinctAuthenticatedSubjects=True,
            sameDisplayName='Lotus',svgCentres=[axy,bxy],cesiumBodies=model,cesiumSeparation=separation,
            mobileChangedTo='sage',desktopRetained='plum',rejoinedSameSubject=True,explicitExitRemovedFigure=True,
            signedOutStatus=401,unrelatedAccountStatus=204,environment='two Chromium processes, local main-site admission, SwiftShader desktop and 390px WebGL-disabled touch')
        (out/'result.json').write_text(json.dumps(evidence,indent=2)+'\n')
        print(json.dumps(evidence))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--ws',required=True)
    parser.add_argument('--sdk',required=True)
    parser.add_argument('--out',required=True,type=Path)
    replay(**vars(parser.parse_args()))
