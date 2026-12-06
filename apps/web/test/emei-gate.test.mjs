import test from 'node:test';
import assert from 'node:assert/strict';
import {firstVisitLayout} from '../src/earth/first-visit.mjs';
import {walkTerrain} from '../src/earth/nalanda-campus-model.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('gate cue is scoped to the two original Emei walks and the model leaves an open passage in both directions',async()=>{
  const app=createMonasteryEntry({fetch:async()=>new Response(null,{status:404})},{enabled:true});
  async function page(id,point){return(await app.fetch(new Request('https://dharmagate.us/monastery/earth/sites/'+id+'?point='+point+'&lang=en'))).text();}
  for(const [point,area] of [['baoguo','foothill'],['huazang','summit']]){
    const html=await page('DG-01',point);
    assert.match(html,/data-emei-gate/);
    const gateZ=Number(html.match(/data-gate-z="(-?\d+(?:\.\d+)?)"/)[1]);
    const model=firstVisitLayout('DG-01',area),terrain=walkTerrain(model.blocks);
    assert.ok(model.blocks.some(b=>b.z===gateZ&&b.solid&&b.base>terrain.ground(0,gateZ)+2));
    for(const direction of [1,-1]){
      const a=gateZ-direction*.4,b=gateZ+direction*.4;
      assert.equal(!!terrain.obstruction(0,a,0,b),false);
      assert.ok(terrain.obstruction(1.7,a,1.7,gateZ));
    }
  }
  assert.doesNotMatch(await page('DG-01','wannian'),/data-emei-gate/);
  assert.doesNotMatch(await page('DG-23',''),/data-emei-gate/);
});
