"""Observe two genuine Chromium render graphs in a loopback invitation room."""
import argparse
import json
import math
import subprocess
import unittest
from pathlib import Path

from playwright.sync_api import expect
from test_yard_rooms import ROOT, YardRoomTest
from yard_room_fixture import PATH


class AvatarGround(YardRoomTest):
    output=None

    def test_webgl_grounded_invitation(self):
        # Bundle the normal entry, adding a read-only probe after the real renderer.
        # Raycast the rendered, batched architecture, independently of its walking index.
        probe = """
          window.yardMovement=()=>({x:camera.position.x,yaw:camera.rotation.y,actualX:x,actualZ:z,settled:!last&&x===camera.position.x&&z===camera.position.z&&yaw===camera.rotation.y});
          window.readYard = () => {
            const ground=(x,z)=>{
              const ray=new THREE.Raycaster(new THREE.Vector3(x,4,z),new THREE.Vector3(0,-1,0));
              return ray.intersectObjects(land.children,true)
                .find(hit=>hit.object.isMesh && Math.abs(hit.face.normal.y)>.7)?.point.y;
            };
            return {x:camera.position.x,z:camera.position.z,y:camera.position.y-1.63,
              ground:ground(camera.position.x,camera.position.z),yaw:camera.rotation.y,
              peers:visitors.children.map(body=>({id:body.userData.member,x:body.position.x,
                z:body.position.z,y:body.position.y,yaw:body.rotation.y,
                sole:Math.min(...body.children.slice(1).map(leg=>new THREE.Box3().setFromObject(leg).min.y)),
                ground:ground(body.position.x,body.position.z)}))};
          };
          if(walking && Math.abs(camera.position.x-9.29)<.2)
            window.thresholdSample=window.readYard();
          if(visitors.children.some(body=>body.userData.member==='alice' && Math.abs(body.position.x-9.29)<.2))
            window.remoteThreshold=window.readYard().peers.find(body=>body.id==='alice');
          """
        build="""
          import {build} from 'esbuild';
          import {readFile} from 'node:fs/promises';
          import {dirname} from 'node:path';
          const probe=process.argv[1],needle='renderer.render(scene,camera);';
          const bundle=await build({entryPoints:['src/earth/builder-client.mjs'],format:'esm',bundle:true,
            minify:true,write:false,plugins:[{name:'observe-render',setup(build){
              build.onLoad({filter:/builder-scene\\.mjs$/},async ({path})=>{
                const code=await readFile(path,'utf8');
                if(code.split(needle).length!==2)throw Error('renderer call changed');
                return {contents:code.replace(needle,needle+probe),resolveDir:dirname(path),loader:'js'};
              });
            }}]});
          process.stdout.write(bundle.outputFiles[0].contents);"""
        self.bundle=subprocess.check_output(['node','--input-type=module','-e',build,probe],cwd=ROOT/'apps/web')
        self.layout={'version':1,'template':'foguang-terraces','items':[]}
        self.enable_movement=True
        self.invites['issued-first']='first'
        self.output.mkdir(exist_ok=True,parents=True)
        url=self.origin+PATH+'?site=DG-23#invite=issued-first'
        def enter(identity,name):
            page=self.guest(identity,url,reduced_motion='reduce')
            page.set_viewport_size({'width':320,'height':620})
            page.locator('#yard-low-detail').tap()
            self.join(page,name)
            return page
        observer=enter('observer','观者')
        actor=enter('alice','行者')
        canvas=actor.locator('#view canvas')
        canvas.focus()
        samples=[]
        def sample(label):
            actor.wait_for_function('()=>yardMovement().settled',polling=80,timeout=12000)
            local=actor.evaluate('readYard()')
            print(label,local['x'],local['yaw'], self.members['alice'].get('pose'),flush=True)
            try:observer.wait_for_function("""([x,z,yaw])=>{
              const peers=readYard().peers.filter(p=>p.id==='alice');
              return peers.length===1 && Math.hypot(peers[0].x-x,peers[0].z-z)<.06 &&
                Math.cos(peers[0].yaw-yaw)>.999;
            }""",arg=[local['x'],local['z'],local['yaw']],timeout=20000,polling=100)
            except Exception:
                print('alignment failure',actor.evaluate('yardMovement()'),observer.evaluate('readYard().peers'),self.members['alice'].get('pose'),flush=True)
                raise
            expect(observer.locator('.yard-avatar-label[data-member=alice]')).to_have_attribute('data-activity','standing')
            peer=next(p for p in observer.evaluate('readYard().peers') if p['id']=='alice')
            result={'stage':label,'local':{k:v for k,v in local.items() if k!='peers'},'remote':peer}
            samples.append(result)
            (self.output/'positions.json').write_text(json.dumps(samples,indent=2))
            self.assertLess(abs(local['y']-local['ground']),.012,result)
            self.assertLess(abs(peer['sole']-peer['ground']),.012,result)
        sample('entered')
        for label,target in [('lower-ramp',-15),('middle-deck',-10),('upper-ramp',1),('upper-deck',6.3),
                             ('through-west-door',10.8)]:
            actor.keyboard.down('w')
            try:actor.wait_for_function('x=>yardMovement().x>=x',arg=target,timeout=90000,polling=35)
            finally:actor.keyboard.up('w')
            actor.wait_for_timeout(550)
            sample(label)
        sill=actor.evaluate('window.thresholdSample')
        self.assertIsNotNone(sill,'No rendered frame on the physical sill')
        self.assertAlmostEqual(sill['y'],2.93,places=5)
        self.assertAlmostEqual(sill['y'],sill['ground'],places=5)
        samples.append({'stage':'sill-during-crossing','local':{k:v for k,v in sill.items() if k!='peers'},
                        'remote':observer.evaluate('window.remoteThreshold??null')})
        start=actor.evaluate('readYard()')
        actor.keyboard.down('ArrowLeft')
        try:actor.wait_for_function('yaw=>Math.cos(yardMovement().yaw-yaw)<.97',arg=start['yaw'],timeout=10000)
        finally:actor.keyboard.up('ArrowLeft')
        actor.wait_for_timeout(600)
        sample('turn-and-stop')
        end=actor.evaluate('readYard()')
        self.assertLess(math.hypot(start['x']-end['x'],start['z']-end['z']),.001)
        actor.locator('#yard-leave').tap()
        observer.wait_for_function("()=>!readYard().peers.some(p=>p.id==='alice')",timeout=5000)
        expect(observer.locator('#yard-people [data-member=alice]')).to_have_count(0)
        samples.append({'stage':'left','remaining':observer.evaluate('readYard().peers')})
        (self.output/'positions.json').write_text(json.dumps(samples,indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,required=True)
    AvatarGround.output=parser.parse_args().out
    result=unittest.TextTestRunner(verbosity=2).run(AvatarGround('test_webgl_grounded_invitation'))
    raise SystemExit(not result.wasSuccessful())
