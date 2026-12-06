import assert from 'node:assert/strict';
import test from 'node:test';
import {renderProgram,draftProgramDecision,programVersions,programPath} from '../src/earth/quiet-hall-program.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
test('original activity drafts are version-bound, withdrawable with the host script and unserved by default',async()=>{
 const versions=await programVersions(),request=(id,method='GET')=>new Request('http://localhost'+programPath+(id?'/'+id:'')+'?lang=en',{method});
 const host=status=>({fetch:()=>new Response('host',{status})});
 const injected=createMonasteryEntry(host(404),{enabled:true,hallProgramDecision:draftProgramDecision});
 const bare=createMonasteryEntry(host(404),{enabled:true});
 for(const id of Object.keys(versions)){
   const result=await injected.fetch(request(id));assert.equal(result.status,200);
   assert.match(await result.text(),new RegExp(versions[id].sha256));assert.match(result.headers.get('cache-control'),/no-store/);
   assert.equal((await bare.fetch(request(id))).status,404);
 }
 const withdrawn=v=>({...draftProgramDecision(v),state:v.id==='sitting'?'withdrawn':'draft'});
 for(const id of ['host','sitting']){const result=await renderProgram(request(id),withdrawn);assert.equal(result.status,410);assert.doesNotMatch(await result.text(),/Closing:|comfortable position/)}
 const index=await (await renderProgram(request(''),withdrawn)).text();assert.doesNotMatch(index,/href="[^"]*\/(sitting|host)\?/);
 assert.equal((await renderProgram(request('host'),v=>({...draftProgramDecision(v),sha256:'wrong'}))).status,404);
 assert.equal((await renderProgram(request('sitting'),()=>{throw Error()})).status,503);
 assert.equal((await createMonasteryEntry(host(403),{enabled:true,hallProgramDecision:draftProgramDecision}).fetch(request('host'))).status,403);
 const referenced=await renderProgram(request('greeting'),v=>({...draftProgramDecision(v),signatureReceipt:'fixture/review-7',withdrawalContact:'fixture/desk-5'}));
 const material=await referenced.text();assert.match(material,/fixture\/review-7/);assert.match(material,/fixture\/desk-5/);
 const head=await injected.fetch(request('greeting','HEAD'));assert.equal(await head.text(),'');assert.equal(head.headers.get('x-dg-hall-materials'),'v1');
});

test('source cards show the supplied permission reference only on the matching text version',async()=>{
 const records=new Map();
 for(const v of Object.values(await programVersions()))records.set(v.id,draftProgramDecision(v));
 const app=createMonasteryEntry({fetch:()=>new Response('host',{status:404})},{
   enabled:true,hallProgramDecision:v=>records.get(v.id)
 });
 const get=(suffix,lang='en',method='GET')=>app.fetch(new Request('http://localhost'+programPath+suffix+'?lang='+lang,{method}));
 for(const [lang,label,pending] of [['en','Asset authorization record for this text version','Pending'],['zh','此版本文字的资产授权记录','待提供']]){
   for(const id of records.keys()){
     const labelPrefix='<dt>'+label+'</dt><dd>';
     assert.ok((await (await get('/'+id,lang)).text()).includes(labelPrefix+pending+'</dd>'));
     records.get(id).assetAuthorizationReceipt='fixture/permission-'+id;
     const html=await (await get('/'+id,lang)).text();
     assert.ok(html.includes(labelPrefix+'fixture/permission-'+id+'</dd>'));
     assert.match(html,/<dd>(Local development|本机开发)<\/dd>/);
     records.get(id).assetAuthorizationReceipt=null;
   }
 }
 const observed=records.get('observing');
 observed.assetAuthorizationReceipt='fixture/old-version-only';
 observed.sha256='stale';
 const unavailable=await get('/observing');
 assert.equal(unavailable.status,404);
 assert.doesNotMatch(await unavailable.text(),/old-version-only/);
 assert.equal((await get('/host')).status,404);
 observed.sha256=(await programVersions()).observing.sha256;
 for(const record of records.values())record.state='withdrawn';
 for(const method of ['HEAD','GET']){
   const response=await get('','en',method);
   assert.equal(response.status,410);
   assert.equal(response.headers.get('x-dg-hall-materials'),null);
 }
 records.clear();
 assert.equal((await get('')).status,404);
});

test('host links resolve each bilingual activity source and respect version-specific withdrawal',async()=>{
 const versions=await programVersions(),records=new Map(Object.values(versions).map(v=>[v.id,draftProgramDecision(v)]));
 const app=createMonasteryEntry({fetch:()=>new Response('',{status:404})},{enabled:true,hallProgramDecision:v=>records.get(v.id)});
 const origin='http://localhost',get=path=>app.fetch(new Request(new URL(path,origin)));
 for(const lang of ['zh','en']){
   const host=programPath+'/host?lang='+lang;
   const html=await (await get(host)).text();
   for(const id of ['greeting','observing','sitting']){
     const href=programPath+'/'+id+'?lang='+lang+'&sha256='+versions[id].sha256+'#source-card';
     assert.ok(html.includes('href="'+href.replace('&','&amp;')+'"'));
     const page=await (await get(href)).text();
     assert.match(page,/id="source-card"/);
     assert.ok(page.includes('view=text#guide-sources'));
     const record=records.get(id);
     records.set(id,{...record,state:'withdrawn'});
     for(const path of [href,host])assert.equal((await get(path)).status,410);
     records.set(id,{...record,state:'withdrawn',sha256:'obsolete'});
     for(const path of [href,host])assert.equal((await get(path)).status,404);
     records.set(id,record);
     assert.equal((await get(href.replace(versions[id].sha256,'obsolete'))).status,404);
   }
 }
});

test('individual decisions survive an unrelated lookup outage, and the host never uses unchecked material',async()=>{
 const versions=await programVersions();
 let greetingWithdrawn=true;
 const read=v=>{
   if(v.id==='sitting')throw Error('synthetic lookup unavailable');
   return {...draftProgramDecision(v),state:v.id==='greeting'&&greetingWithdrawn?'withdrawn':'draft'};
 };
 const app=createMonasteryEntry({fetch:()=>new Response('',{status:404})},{enabled:true,hallProgramDecision:read});
 for(const lang of ['zh','en']){
   const get=(id,method='GET')=>app.fetch(new Request('http://localhost'+programPath+'/'+id+'?lang='+lang+
     (id?'&sha256='+versions[id].sha256:''),{method}));
   for(const method of ['GET','HEAD']){
     assert.equal((await get('observing',method)).status,200);
     assert.equal((await get('sitting',method)).status,503);
     assert.equal((await get('greeting',method)).status,410);
     assert.equal((await get('host',method)).status,410);
   }
   const index=await get('');
   assert.equal(index.status,200);
   const html=await index.text();
   assert.match(html,/\/observing\?/);
   assert.doesNotMatch(html,/\/(host|greeting|sitting)\?/);
   greetingWithdrawn=false;
   assert.equal((await get('host')).status,503);
   greetingWithdrawn=true;
 }
});
