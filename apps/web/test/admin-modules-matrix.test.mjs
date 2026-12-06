import assert from 'node:assert/strict';
import test from 'node:test';
import {createRouter} from '../src/create-router.mjs';
import {createAdminCsrf} from '../src/resource-admin-csrf.mjs';
import {createMemoryOperationsStore} from '../src/operations-workbench/store.mjs';
import {createOperationsWorkbench} from '../src/operations-workbench/application.mjs';
import {createFeedbackWorker} from '../src/feedback-worker.mjs';

test('configured independent grants expose ten working module pages, and recovery keeps detail URLs',async()=>{
  const origin='https://dharmagate.us',expires=Date.now()+600000;
  const legacy={fetch:()=>new Response(null,{status:404})};
  const staff=request=>request.headers.get('cookie')==='role=staff';
  const feedback=createFeedbackWorker(legacy,{store:{list:async()=>[]},github:{publish(){throw Error('Unexpected write');}},resolveAdmin:request=>staff(request)?{id:'staff'}:null});
  const workbench=createOperationsWorkbench({enabled:true,adminHome:true,allowSyntheticStore:true,
    store:createMemoryOperationsStore(),readEvidence:()=>null,
    stewardFormTokens:await createAdminCsrf(crypto.getRandomValues(new Uint8Array(32))),
    authorize:request=>request.headers.has('cookie')?{allowed:staff(request),subject:'staff',scope:'all',sessionRevision:'one',expiresAt:expires}:null,
    readTeacherGrant:()=>({active:true,subject:'staff',teacherId:'teacher',revision:'one',issuerVerified:true,role:'author-reviewer',expiresAt:expires}),
    intakeBinding:{fetch:()=>Response.json({records:[]})}});
  const router=createRouter(legacy,'',{operationsWorkbench:workbench,feedbackWorkbench:feedback});
  const open=(path,cookie)=>router.fetch(new Request(origin+path,{headers:{accept:'text/html',...(cookie?{cookie}:{})}}));
  const get=path=>open(path,'role=staff');
  const page=await get('/admin');
  const paths=[...(/<nav aria-label="运营模块">(.*?)<\/nav>/.exec(await page.text())[1]).matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(paths,['/admin/feedback','/teacher/workbench','/admin/workbench/intake','/admin/stewards','/institutions/submit','/admin/rights','/admin/waymarks','/guides/editor','/admin/guides','/admin/events']);
  for(const path of paths){const r=await get(path);assert.equal(r.status,200,path);assert.match(await r.text(),path==='/admin/feedback'?/src="\/feedback-widget.js"/:/<h1[ >]/,path);}
  for(const path of ['/teacher/workbench?course=saved','/admin/workbench/intake?unit=T08n0251&revision=1']){
    const r=await open(path);assert.equal(r.status,401,path);assert.match(await r.text(),/href=""/,path);
  }
  const deep='/admin/events?lang=en';
  for(const [cookie,expected] of [[undefined,401],['role=member',403]]){
    const r=await open(deep,cookie);assert.equal(r.status,expected);
    assert.match(await r.text(),/href="\/en\/login" target="_blank" rel="noopener"/);
  }
});
