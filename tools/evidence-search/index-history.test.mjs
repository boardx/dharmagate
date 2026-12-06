import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {indexHistory} from './index-history.mjs';
import {fixture} from '../../apps/web/test/evidence-search-synthetic-fixture.mjs';
import {createEvidenceSearch} from '../../apps/web/src/evidence-search/index.mjs';

test('only public grants enter immutable manifests; rebuild, compare-and-swap, rollback and cached withdrawal',async()=>{
  const f=await fixture(),db=new DatabaseSync(':memory:');
  try{
    for(const r of f.sources.values())r.rights.public=r.editionId!=='fixture-private';
    const make=()=>indexHistory(db,{readCurrent:async h=>structuredClone(f.sources.get(h.editionId))});
    const h=make(),handles=[...f.sources.values()].map(({editionId,segmentId})=>({editionId,segmentId}));
    const v1=await h.build([handles[0]]),v2=await h.build(handles);
    assert.equal(await make().build(handles.toReversed()),v2);
    assert.notEqual(v1,v2);
    await h.activate(v1,null);await h.activate(v2,v1);
    await assert.rejects(()=>h.activate(v1,v1),/ACTIVE_GENERATION_CHANGED/);
    const manifest=db.prepare('SELECT manifest FROM dg_index_generation WHERE id=?').get(v2).manifest;
    assert.deepEqual(JSON.parse(manifest).pins.map(p=>p.editionId),['fixture-a','fixture-b']);
    assert.ok(!manifest.includes(f.sources.get('fixture-a').text));
    await h.activate(v1,v2);
    const repository=await make().open(),service=createEvidenceSearch({...f.config,repository});
    assert.equal(await repository.readCurrent(handles[1]),null);
    const ask=()=>service.answer({request:f.request,question:'每天阅读'});
    assert.equal((await ask()).kind,'evidence-draft');assert.equal((await ask()).cacheHit,true);
    f.sources.get('fixture-a').rights.status='withdrawn';
    assert.equal((await ask()).ok,false);
    assert.deepEqual((await service.search({request:f.request,query:'每天阅读'})).items,[]);
    assert.equal((await ask()).kind,'no-evidence');
    assert.equal(f.state.modelCalls,1);await assert.rejects(()=>h.open(v1),/SOURCE_UNAVAILABLE/);
  }finally{db.close();}
});

test('a changed or withdrawn embedding dependency cannot satisfy a hybrid cache hit',async()=>{
  const f=await fixture(),db=new DatabaseSync(':memory:');
  try{
    for(const r of f.sources.values())r.rights.public=true;
    const h=indexHistory(db,{readCurrent:async p=>f.sources.get(p.editionId)});
    const handles=[...f.sources.values()].map(({editionId,segmentId})=>({editionId,segmentId}));
    const old='a'.repeat(64),next='b'.repeat(64);
    const v1=await h.build(handles,old),v2=await h.build(handles,next);
    assert.notEqual(v1,v2);
    f.semanticProvider.version=old;
    const service=createEvidenceSearch({...f.config,repository:await h.open(v1)});
    const args={request:f.request,mode:'hybrid',question:'缓慢呼吸'};
    assert.equal((await service.answer(args)).ok,true);
    assert.equal((await service.answer(args)).cacheHit,true);
    f.sources.get('fixture-b').rights.embedding=false;
    assert.equal((await service.answer(args)).ok,false);
    f.sources.get('fixture-b').rights.embedding=true;
    f.semanticProvider.version=next;
    assert.equal((await service.answer(args)).error,'VECTOR_INDEX_REBUILD_REQUIRED');
    assert.equal((await service.search({request:f.request,query:args.question,mode:'hybrid'})).error,'VECTOR_INDEX_REBUILD_REQUIRED');
    const updated=createEvidenceSearch({...f.config,repository:await h.open(v2)});
    assert.equal((await updated.answer(args)).cacheHit,false);
  }finally{db.close();}
});
