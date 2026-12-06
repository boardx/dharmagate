import test from 'node:test';
import assert from 'node:assert/strict';
import {createM9QuestionAnchors} from '../src/earth/m9-question-anchor.mjs';
import {attachCitationLocations} from '../src/evidence-search/citation-locations.mjs';

async function fixture() {
  const hash = 'a'.repeat(64);
  const citation = {editionId:'fixture-edition', segmentId:'fixture-p1', version:'1', sourceSha256:hash,
    segmentSha256:'b'.repeat(64), locator:'p1', sourceCommit:'fixture', rightsRevision:'1',
    sourceURL:'https://example.invalid', readURL:'https://example.invalid'};
  const records = new Map(), store = {get:key => records.get(key), put:(key,ref) => records.set(key,ref)};
  const indexed = await attachCitationLocations({ok:true, items:[{citation}]},store);
  const citationKey = indexed.items[0].citationLocation.split('/').pop();
  const grants = {court:{kind:'observation', stop:'m9-court'}, text:{kind:'passage', citationKey}};
  const state = {admitted:true, sharing:true, readable:true};
  const api = createM9QuestionAnchors({
    admission: () => state.admitted && {subject:'fixture-member'},
    authorizeCard: ({event,card,purpose}) => event === 'demo' && purpose === 'anchored-question' && grants[card] &&
      {event,card,allowQuestionSharing:state.sharing,sourceSha256:hash,...grants[card]},
    store, service:{validateCitation:({citation}) => ({ok:state.readable,citation})}
  });
  return {api, grants, state, records, citationKey, input:{event:'demo', request:new Request('https://example.invalid')}};
}

test('both approved fixture targets reopen exactly and return to the originating event mode', async () => {
  const {api,input,citationKey} = await fixture();
  for (const [card,target] of [['court','/world/events/demo?lang=en&view=room&mode=3d#stop-m9-court'],
    ['text','/resources/search/citation/'+citationKey]]) {
    const args = {...input,card,mode:'light',lang:'en',href:'https://example.invalid/override'};
    const result = await api.capture(args);
    assert.equal(result.status,'current');
    assert.equal(result.href,target);
    assert.equal(result.returnHref,'/world/events/demo?lang=en&view=room&mode=light#m9-event');
    const reread = await api.reopen({...args,anchor:JSON.parse(JSON.stringify(result.anchor)),mode:'3d'});
    assert.equal(reread.href,target);
    assert.match(reread.returnHref, /3d#stop-m9-court$/);
    assert.equal((await api.reopen({...args,event:'other',anchor:result.anchor})).status,'unavailable');
  }
});

test('source changes, withdrawn sharing, lost access and corrupt pins remove both links', async () => {
  const {api,input,state,grants,records,citationKey} = await fixture();
  const empty = {status:'unavailable'};
  const court = await api.capture({...input,card:'court'});
  const text = await api.capture({...input,card:'text'});
  grants.court.sourceSha256 = 'c'.repeat(64);
  assert.deepEqual(await api.reopen({...input,anchor:court.anchor}),empty);
  state.sharing = false;
  assert.deepEqual(await api.reopen({...input,anchor:text.anchor}),empty);
  state.sharing = true;
  state.admitted = false;
  assert.deepEqual(await api.reopen({...input,anchor:text.anchor}),empty);
  state.admitted = true;
  state.readable = false;
  assert.deepEqual(await api.reopen({...input,anchor:text.anchor}),empty);
  state.readable = true;
  records.get(citationKey).segmentId = 'different';
  assert.deepEqual(await api.reopen({...input,anchor:text.anchor}),empty);
  assert.deepEqual(await api.capture({...input,card:'https://example.invalid'}),empty);
});
