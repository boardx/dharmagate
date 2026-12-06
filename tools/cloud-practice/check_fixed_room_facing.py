"""Verify rendered remote facing between the main-site and compatible map entry."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest

from playwright.sync_api import expect, sync_playwright


class FixedFacing(unittest.TestCase):
    def test_two_authenticated_entrances(self):
        root=Path(__file__).resolve().parents[2]
        ws=os.environ['DG_FIXED_ROOM_WS']
        old_root=os.environ.get('DG_FIXED_ROOM_PRIOR_ROOT')
        host_root=os.environ.get('DG_FIXED_ROOM_HOST_ROOT') or old_root
        sdk=os.environ.get('DG_FIXED_ROOM_CESIUM')
        command=['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-']
        if sdk:command.append(sdk)
        server=subprocess.Popen(command,
                cwd=host_root or root,stdout=subprocess.PIPE,text=True,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site'})
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        origin=json.loads(server.stdout.readline())['origin']
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            sender=browser.new_context()
            receiver=browser.new_context(is_mobile=True,has_touch=True,viewport={'width':390,'height':844},
                                         reduced_motion='reduce')
            a,b=sender.new_page(),receiver.new_page()
            old_client=os.environ.get('DG_FIXED_ROOM_RECEIVER_ROOT')
            if old_client:
                source=(Path(old_client)/'apps/web/src/earth/globe-preview-client.mjs').read_text()
                receiver.route('**/preview/globe/local-map.js',lambda route:route.fulfill(content_type='text/javascript',body=source))
            if host_root:
                source=(root/'apps/web/src/earth/globe-preview-client.mjs').read_text()
                for context in [sender,receiver]:
                    context.route('**/preview/globe/local-map.js',lambda route:route.fulfill(content_type='text/javascript',body=source))
            if sdk:
                source=(root/'apps/web/src/earth/globe-preview-client.mjs').read_text()
                # Read the real Cesium head/nose positions in a local east-north-up frame.
                probe='''window.testFaceVector=id=>{
                  const at=Cesium.JulianDate.now();
                  const part=name=>viewer?.entities.getById('avatar-'+id+'-'+name)?.position?.getValue(at);
                  const head=part('head'),nose=part('face');
                  if(!head||!nose)return null;
                  const frame=Cesium.Transforms.eastNorthUpToFixedFrame(head);
                  const inv=Cesium.Matrix4.inverseTransformation(frame,new Cesium.Matrix4());
                  const p=Cesium.Matrix4.multiplyByPoint(inv,nose,new Cesium.Cartesian3());
                  return [p.x,p.y,p.z];
                };'''
                receiver.route('**/preview/globe/local-map.js',lambda route:route.fulfill(content_type='text/javascript',
                    body=source.replace('function clearAvatars()',probe+'function clearAvatars()')))
            for page,second in [(a,False),(b,True)]:
                page.goto(origin+'/en/login')
                page.get_by_role('button',name='Sign in as '+('second applicant' if second else 'local test applicant'),exact=True).click()
                expect(page.locator('body')).to_contain_text('Signed in.')
            a.goto(origin+'/?lang=en')
            for target in ['[data-world-entry]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]','[data-room-entry]']:
                a.locator(target).click()
            self.assertIn('/monastery/earth/sites/DG-01/room/huazang?',a.url)
            b.goto(origin+'/preview/globe?site=DG-01&point=huazang&lang=en&scene=gate&stop=inside&view=text')
            expect(b.locator('[data-room-canonical]')).to_be_visible()
            if sdk:
                b.locator('#enable').tap()
                expect(b.locator('#globe canvas').first).to_be_visible(timeout=65000)
            for page,name in [(a,'Lotus'),(b,'Cedar')]:
                expect(page.locator('[data-room-turn=right]')).to_be_hidden()
                page.locator('#room-name').fill(name)
                page.locator('#room-join').click()
                expect(page.locator('#room-peers li').first).to_be_visible()
                if not old_root:expect(page.locator('[data-room-turn=right]')).to_be_visible()
            if old_root:
                b.bring_to_front();expect(b.locator('#room-peers li')).to_have_count(2)
                expect(b.locator('[data-room-turn=right]')).to_be_hidden()
                a.bring_to_front();a.locator('[data-move=east]').press('Enter')
                b.bring_to_front()
                expect(b.locator('#room-space text').filter(has_text='Lotus')).to_have_attribute('x','121.6')
                expect(b.locator('#room-space path[data-facing]')).to_have_count(0)
                print(json.dumps(dict(priorHostWithoutFacing=True,joinedAcrossTwoEntrances=True,legacyMovementVisible=True)))
                browser.close();return
            def visual(page,name,direction):
                page.bring_to_front()
                row=page.locator('#room-peers li').filter(has_text=name)
                expect(row).to_contain_text('facing '+direction)
                member=row.get_attribute('data-member')
                marker=page.locator('#room-space path[data-member="'+member+'"]')
                expect(marker).to_have_attribute('data-facing',direction)
                return marker.get_attribute('transform')
            vectors={}
            def check_model(direction):
                if not sdk:return
                member=b.locator('#room-peers li').filter(has_text='Lotus').get_attribute('data-member')
                x,z={'north':(0,.29),'east':(.29,0)}[direction]
                b.wait_for_function('''([id,x,z])=>{const v=window.testFaceVector(id);
                    return v&&Math.abs(v[0]-x)<.025&&Math.abs(v[1]-z)<.025}''',arg=[member,x,z])
                vectors[direction]=b.evaluate('id=>window.testFaceVector(id)',member)
            home=visual(b,'Lotus','north')
            check_model('north')
            a.bring_to_front()
            a.locator('[data-move=east]').press('Enter')
            moved=visual(b,'Lotus','east')
            check_model('east')
            self.assertNotEqual(home.split(' rotate')[0],moved.split(' rotate')[0])
            a.bring_to_front();a.locator('[data-room-turn=left]').press('Enter')
            turned=visual(b,'Lotus','north')
            check_model('north')
            self.assertEqual(turned.split(' rotate')[0],moved.split(' rotate')[0])
            if output:=os.environ.get('DG_FACING_OUT'):
                dest=Path(output);dest.mkdir(exist_ok=True,parents=True)
                b.locator('#room-space').screenshot(path=str(dest/'map-facing.png'))
                if sdk:b.locator('#globe canvas').first.screenshot(path=str(dest/'globe.png'))
            b.locator('[data-room-turn=left]').tap()
            remote=visual(a,'Cedar','west')
            a.locator('#avatar-wave').click();b.bring_to_front()
            expect(b.locator('#room-peers li').filter(has_text='Lotus')).to_contain_text('waving')
            expect(b.locator('#room-space text').filter(has_text='Lotus')).to_contain_text('waving')
            login=sender.new_page();login.goto(origin+'/?lang=en')
            login.locator('#development-sign-out').click()
            b.bring_to_front()
            expect(b.locator('#room-peers li')).to_have_count(1)
            a.bring_to_front();expect(a.locator('[data-room-turn=left]')).to_be_hidden()
            self.assertEqual(sender.request.get(origin+'/development/room-session').status,401)
            self.assertEqual(receiver.request.get(origin+'/development/room-session').status,204)
            b.bring_to_front();b.locator('#room-leave').tap()
            expect(b.locator('[data-room-turn=left]')).to_be_hidden()
            expect(b.locator('#room-space path[data-facing]')).to_have_count(0)
            print(json.dumps(dict(chromium=browser.version,sender='main-site',receiver='legacy map (390x844)',
                positionBefore=home,afterMove=moved,afterTurn=turned,receiverTurnAsSeenBySender=remote,
                cesiumFaceEastNorthUp=vectors,visibleWave=True,revokedAccount=401,remainingAccount=204,remainingPeersAfterRevocation=1)))
            browser.close()
