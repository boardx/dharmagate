import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './evidence-search-synthetic-fixture.mjs';
import {createEvidenceSearch,createLexicalRepository,sourceFingerprint} from '../src/evidence-search/index.mjs';
import {createEvidenceSearchHandler} from '../src/evidence-search/http.mjs';
import {createPublicPortalApplication} from '../src/portal-routes.mjs';

test('material types come from the current catalogue and filter both index and result without leaking denied items',async()=>{
  const f=await fixture();f.sources.get('fixture-a').materialType='research';f.sources.get('fixture-private').materialType='research';
  const repo=createLexicalRepository({records:[...f.sources.values()],revision:'v1',readCurrent:async h=>structuredClone(f.sources.get(h.editionId))});
  const service=createEvidenceSearch({...f.config,repository:repo});
  const search=materialType=>service.search({request:f.request,query:'合成',filters:{materialType}});
  assert.deepEqual((await search('research')).items.map(i=>i.citation.editionId),['fixture-a']);
  assert.deepEqual((await search('ai-guide')).items,[]);
  assert.equal((await search('unsupported')).error,'INVALID_FILTER');
  const before=await sourceFingerprint(f.sources.get('fixture-a'));
  f.sources.get('fixture-a').materialType='ai-guide';
  assert.notEqual(await sourceFingerprint(f.sources.get('fixture-a')),before);
  assert.equal((await search('research')).error,'INDEX_SOURCE_CHANGED');
});
test('library offers the unified entry only when its live handler is configured; existing catalogue routes stay linked',async()=>{
  const req=new Request('https://dharmagate.us/zh/library');
  const f=await fixture();
  for(const enabled of [false,true]){
    const portal=createPublicPortalApplication({evidenceSearch:createEvidenceSearchHandler({enabled,service:f.service})});
    const html=await (await portal.fetch(req)).text();
    assert.equal(html.includes('href="/resources/search"'),enabled);
    for(const path of ['/canon','/canon/originals','/explore/research','/zh/articles'])assert.ok(html.includes('href="'+path+'"'));
  }
});
