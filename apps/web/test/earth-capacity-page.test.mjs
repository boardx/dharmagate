import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {capacityPath,capacityEvidencePath} from '../src/earth/capacity-page.mjs';

const app=createMonasteryEntry({fetch:()=>new Response('base',{status:404})},{enabled:true});
const get=(path,method='GET')=>app.fetch(new Request('https://local.invalid'+path,{method}));
test('directory opens the public scope explanation in both languages and exposes the pinned evidence',async()=>{
  for(const [lang,title,scope] of [['zh','地图性能与同游容量','正式容量待验证'],['en','Map performance and room capacity','Production capacity remains unmeasured']]){
    const directory=await(await get('/monastery/earth?view=text&lang='+lang)).text();
    assert.ok(directory.includes('href="'+capacityPath+'?lang='+lang+'"'));
    const response=await get(capacityPath+'?lang='+lang);assert.equal(response.status,200);
    const html=await response.text();
    assert.ok(html.includes(title));assert.ok(html.includes(scope));assert.ok(html.includes('href="'+capacityEvidencePath+'"'));
    assert.ok(html.includes('/monastery/earth?lang='+lang+'&amp;view=text'));
  }
  assert.equal(await(await get(capacityPath,'HEAD')).text(),'');
  assert.equal((await get(capacityPath,'POST')).status,404);
});
test('public figures and hashes agree with the underlying room and browser measurements',async()=>{
  const response=await get(capacityEvidencePath);assert.match(response.headers.get('content-type'),/application\/json/);
  const report=await response.json();assert.equal(report.productionCapacity,null);
  for(const [kind,section] of Object.entries({rooms:report.roomMeasurement,startup:report.startupMeasurement})){
    const bytes=await readFile(new URL('../../../tools/cloud-practice/baselines/'+section.sourceReport,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),section.sourceReportSha256);
    const raw=JSON.parse(bytes);
    if(kind==='rooms'){
      assert.equal(section.measuredAt,raw.measuredAt);
      assert.deepEqual(section.runs,raw.stages.map(s=>({rooms:s.roomCount,connections:s.actualParticipants,roomSize:s.perRoomCapacity,
        received:s.totalUniqueReceipts,missing:s.totalMissing,p95Ms:s.sendToReceiptAllPhases.p95Ms})));
    }else{
      assert.deepEqual(section.network,raw.rate);
      for(const p of section.profiles){
        assert.equal(p.repetitions,raw.samples.filter(s=>s.profile===p.name).length);
        assert.equal(p.selectableMs,raw.medianMs[p.name].selectableMs);assert.equal(p.movingMs,raw.medianMs[p.name].movingMs);
      }
    }
  }
});
test('existing host content and disabled feature take precedence',async()=>{
  const base={fetch:()=>new Response('existing')};
  assert.equal(await(await createMonasteryEntry(base,{enabled:true}).fetch(new Request('https://local.invalid'+capacityPath))).text(),'existing');
  const fallback=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:false});
  assert.equal((await fallback.fetch(new Request('https://local.invalid'+capacityPath))).status,404);
});
