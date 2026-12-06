import assert from 'node:assert/strict';
import test from 'node:test';
import {createRouter} from '../src/create-router.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';

test('intake rechecks the session after the private service finishes delivering its readback',async()=>{
  const origin='https://dharmagate.us',path='/admin/workbench/intake';
  for(const replacement of [null,'other-staff']){
    let subject='staff';
    const pin='a'.repeat(64);
    const operationsWorkbench=createOperationsWorkbench({enabled:true,allowSyntheticStore:true,store:createMemoryOperationsStore(),readEvidence:()=>null,
      authorize:()=>subject&&({allowed:true,subject,scope:'all',sessionRevision:'current',expiresAt:Date.now()+60000}),
      intakeBinding:{fetch:()=>new Response(new ReadableStream({pull(controller){
        subject=replacement;
        controller.enqueue(new TextEncoder().encode(JSON.stringify({state:'acknowledged',unit:'T08n0251',revision:1,bytes:5,sha256:pin})));
        controller.close();
      }},{highWaterMark:0}))}});
    const app=createRouter({fetch:()=>new Response(null,{status:404})},'',{operationsWorkbench});
    const result=await app.fetch(new Request(origin+path+'?unit=T08n0251&revision=1'));
    assert.equal(result.status,replacement?403:401);
    assert.ok(!(await result.text()).includes(pin));
  }
});
