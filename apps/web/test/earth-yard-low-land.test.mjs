import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {batchMeshes,buildYardLowMeshes} from '../src/earth/builder-models.mjs';

test('low-detail cells retain the original triangles, material colours and yard boundary',()=>{
  const land=new THREE.Group(),low=new THREE.Group();
  const stone=new THREE.MeshStandardMaterial({color:0x785b46});
  for(const x of [-36,36]){
    const column=new THREE.Mesh(new THREE.BoxGeometry(1,3,1),stone);
    column.position.x=x;land.add(column);
  }
  const boundary=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-40,0,-4),new THREE.Vector3(40,0,-4),new THREE.Vector3(40,0,4)]));
  land.add(boundary);batchMeshes(land);
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  buildYardLowMeshes(land,low,material);
  const coords=group=>group.children.filter(o=>o.isMesh).flatMap(o=>{
    const a=o.geometry.attributes.position;
    return Array.from({length:a.count},(_,i)=>[a.getX(i),a.getY(i),a.getZ(i)].join(','));
  }).sort();
  assert.deepEqual(coords(low),coords(land));
  const cells=low.children.filter(o=>o.isMesh);
  assert.ok(cells.length>=2);
  for(const cell of cells){
    assert.strictEqual(cell.material,material);
    assert.ok(cell.geometry.boundingSphere.radius<4);
    assert.ok(Math.abs(cell.geometry.attributes.color.getX(0)-stone.color.r)<1e-6);
  }
  const lowBoundary=low.children.find(o=>o.isLineLoop);
  assert.notStrictEqual(lowBoundary.geometry,boundary.geometry);
  assert.deepEqual(lowBoundary.geometry.attributes.position.array,boundary.geometry.attributes.position.array);
});

test('stationary visitor draws reuse the courtyard depth and invalidate it on camera, layout and size changes',async()=>{
  const {stationaryYardRender}=await import('../src/earth/yard-stationary-render.mjs');
  const scene=new THREE.Scene(),visitors=new THREE.Group(),land=new THREE.Group();
  scene.add(land,visitors);scene.background=new THREE.Color('green');
  const camera=new THREE.PerspectiveCamera(48,1,.1,780),size=new THREE.Vector2(300,500);
  let active,staticDraws=0,visitorDraws=0,targetDisposals=0;
  const renderer={
    autoClear:true,extensions:{has:()=>false},
    getDrawingBufferSize(out){out.copy(size);},
    setRenderTarget(t){active=t;},
    render(s){
      if(active){
        assert.ok(active.depthTexture?.isDepthTexture);assert.ok(land.visible);assert.ok(!visitors.visible);
        if(!active.userData){active.userData=true;active.addEventListener('dispose',()=>targetDisposals++);}
        staticDraws++;
      }else if(s===scene){
        assert.ok(visitors.visible);assert.ok(!land.visible);assert.equal(s.background,null);
        assert.equal(this.autoClear,false);visitorDraws++;
      }else{
        const shader=s.children[0].material;
        assert.ok(shader.uniforms.depth.value.isDepthTexture);assert.equal(shader.depthWrite,true);
      }
    },
  };
  const pass=stationaryYardRender(renderer,scene,camera,visitors,[land]);
  pass.draw(1);pass.draw(1);
  assert.equal(staticDraws,1);assert.equal(visitorDraws,2);
  camera.position.x=2;pass.draw(1);pass.draw(2);
  size.x+=1;pass.draw(2);
  assert.equal(staticDraws,4);assert.equal(targetDisposals,1);
  assert.equal(renderer.autoClear,true);assert.ok(land.visible);assert.ok(scene.background.isColor);
  pass.release();assert.equal(targetDisposals,2);
});
