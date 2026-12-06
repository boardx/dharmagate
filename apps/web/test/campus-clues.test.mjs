import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {fixture} from './evidence-search-synthetic-fixture.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {campusPath} from '../src/earth/nalanda-campus-model.mjs';
import {createCampusClues,campusCluesPath} from '../src/earth/campus-clues.mjs';
import {sqliteCitationLocations} from '../src/evidence-search/citation-locations.mjs';
import {createEvidenceSearchHandler} from '../src/evidence-search/http.mjs';

test('an approved development binding links a campus stop to a stable segment and updates the card on source withdrawal',async t=>{
  const origin='https://dharmagate.us',db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const store=sqliteCitationLocations(db);
  let historical=false;
  const f=await fixture({citationMetadataBridge:{async resolve({citation}){
    return historical?{status:'historical',consistency:'metadata-reference-pins-only',bytesVerified:false,rightsGranted:false,
      descriptor:Object.fromEntries(['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256'].map(k=>[k,citation[k]]))}:
      {status:'withdrawn',code:'RESOURCE_WITHDRAWN'};
  }}});
  const evidence=createEvidenceSearchHandler({enabled:true,service:f.service,citationLocations:store});
  const base={async fetch(req){return await evidence.fetch(req)??new Response(null,{status:404});}};
  const res=await base.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin',
    'content-type':'application/json','x-dg-evidence-request':'1'},body:JSON.stringify({query:'每天阅读'})}));
  assert.equal(res.status,200);const [hit]=(await res.json()).items,key=hit.citationLocation.split('/').at(-1);
  const stop='m9-court',bindings=[{stop,key}];
  const service=f.service;
  const clues=createCampusClues({bindings,store,service});
  const site=createMonasteryEntry(base,{enabled:true,campusClues:clues}),get=path=>site.fetch(new Request(origin+path),{});
  const noMap=createMonasteryEntry(base,{enabled:true,campusClues:null});
  assert.doesNotMatch(await(await noMap.fetch(new Request(origin+campusPath),{})).text(),/停点与出处线索图/);
  assert.match(await(await get(campusPath)).text(),/停点与出处线索图/);
  const html=await(await get(campusCluesPath)).text();
  assert.ok(html.includes('id="clue-'+stop+'-'+key+'"'));assert.ok(html.includes(hit.citation.segmentId));
  assert.ok(html.includes('href="'+hit.citationLocation+'"'));assert.ok(html.includes('#stop-'+stop));
  const target=await(await get(hit.citationLocation)).text();
  const link=target.match(/<a href="([^"]+)">阅读该版本片段<\/a>/);
  assert.ok(link);
  const reader=new URL(link[1].replaceAll('&amp;','&'),origin);
  assert.equal(reader.searchParams.get('sourceCommit'),hit.citation.sourceCommit);
  assert.equal(reader.searchParams.get('sourceSha'),hit.citation.sourceSha256);
  assert.equal(reader.searchParams.get('lineSha'),hit.citation.segmentSha256);
  for(const pin of ['sourceCommit','sourceSha','lineSha'])reader.searchParams.delete(pin);
  assert.equal(reader.href,new URL(hit.citation.readURL,origin).href);
  f.state.actor='synthetic-reader-b';
  const denied=await(await get(campusCluesPath)).text();assert.ok(!denied.includes(hit.citationLocation));assert.ok(!denied.includes(hit.title));
  f.state.actor='synthetic-reader-a';f.sources.get(hit.citation.editionId).rights.status='withdrawn';
  const withdrawn=await(await get(campusCluesPath)).text();
  assert.match(withdrawn,/出处已撤回/);assert.ok(!withdrawn.includes(hit.citationLocation));assert.ok(!withdrawn.includes(hit.snippet));
  assert.equal((await get(hit.citationLocation)).status,410);
  historical=true;const updated=await(await get(campusCluesPath)).text();
  assert.match(updated,/出处版本已变更/);assert.ok(!updated.includes(hit.citationLocation));
  db.prepare('UPDATE dg_search_citation_locations SET citation=? WHERE key=?').run(JSON.stringify({...hit.citation,version:'different'}),key);
  const changed=await(await get(campusCluesPath)).text();assert.match(changed,/出处当前不可读/);assert.ok(!changed.includes(hit.citationLocation));
  assert.throws(()=>createCampusClues({store,service,bindings:[{stop:'invented',key}]}));
});
