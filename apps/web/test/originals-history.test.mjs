import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {openHistory} from '../../../tools/canon/originals-history.mjs';
import {createOriginalsApplication} from '../src/originals-application.mjs';
import {fileURLToPath} from 'node:url';

const tool=fileURLToPath(new URL('../../../tools/canon/originals-history.mjs',import.meta.url));
const url=path=>new Request('https://local.invalid'+path);
test('local operator ingest, candidates, explicit links, correction and historical reader all survive restart',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'original-history-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'archive.db'), manifest=join(dir,'books.json');
  function cli(...args) {
    const result=spawnSync(process.execPath,[tool,file,...args],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout);
  }
  function frame(text) {
    const bytes=Buffer.from(text),sha256=createHash('sha256').update(bytes).digest('hex');
    writeFileSync(join(dir,sha256+'.jpg'),bytes);
    return {id:'sample',sha256,width:1,height:1,bytes:bytes.length,imageUrl:'/canon/originals/image/'+sha256+'.jpg',
      storageKey:'canon-originals/v1/'+sha256+'.jpg'};
  }
  const book=(id,translator)=>({id,title:'合成同一作品',workIdentity:{id:'demo',title:'合成同一作品',author:null,date:null},
    translator,sourceUrl:'https://example.invalid/'+id,licenseLabel:'本机合成样本',licenseUrl:'https://example.invalid/terms',
    attribution:'synthetic',processing:'合成字节，仅验证内容地址',frames:[frame('synthetic shared cover')]});
  const books=[book('nijl-200019041','甲'),book('kyoto-rb00009556','乙')];
  books[0].frames.push({...frame('synthetic edition a'),id:'text'});
  books[1].frames.push({...frame('synthetic edition b'),id:'text'});
  const ingest=value=>{writeFileSync(manifest,JSON.stringify(value)); return cli('ingest',manifest,dir);};
  ingest(books);
  ingest(books);
  let state=cli('inspect');
  assert.deepEqual([state.objects,state.pins,state.versions.length,state.groups.length],[3,4,2,2]);
  assert.equal(state.candidates[0].state,'candidate');
  const originalApp=createOriginalsApplication({books});
  const reader='/canon/originals/'+books[0].id+'?page=2';
  const extract=async app=>(await (await app.fetch(url(reader))).text()).match(/id="original-citation" href="([^"]+)"/)[1];
  const pin=await extract(originalApp);
  const initial=await (await originalApp.fetch(url(pin+'?format=json'))).json();
  const {reviewId}=cli('link',books[1].id,books[0].id,'合成编目员','错误归并样例');
  assert.equal(cli('inspect').groups.length,1);
  const revised=structuredClone(books);
  revised[0].frames[1]={...frame('corrected synthetic edition a'),id:'text'};
  ingest(revised);
  ingest(books);
  cli('undo',String(reviewId),'合成复核员','保留两个独立译本');
  state=cli('inspect');
  assert.deepEqual([state.objects,state.pins,state.versions.length,state.groups.length],[4,6,3,2]);
  assert.equal(state.reviews[0].revoked_by,'合成复核员');
  assert.equal(state.versions[2].previous_version,initial.edition.contentVersion);
  const store=openHistory(file);
  t.after(()=>store.close());
  let granted=true;
  const revisedApp=createOriginalsApplication({books:revised,citationHistory:store,
    allowHistoricalRead:({record})=>granted && record.edition.id===books[0].id});
  assert.notEqual(await extract(revisedApp),pin);
  const historic=await (await revisedApp.fetch(url(pin+'?format=json'))).json();
  const {historicalAccess,...preserved}=historic;
  assert.deepEqual(preserved,initial);
  assert.equal(await (await revisedApp.fetch(url(historicalAccess.imageUrl))).text(),'synthetic edition a');
  assert.ok(!(await (await revisedApp.fetch(url(pin))).text()).includes('href="'+reader+'"'));
  granted=false;
  for(const path of [pin,historicalAccess.imageUrl]) assert.equal((await revisedApp.fetch(url(path))).status,404);
  const withdrawn=createOriginalsApplication({books:revised,citationHistory:store,
    allowHistoricalRead:()=>({status:'withdrawn',allowTombstone:true})});
  for(const path of [pin,pin+'?format=json',historicalAccess.imageUrl]){
    const response=await withdrawn.fetch(url(path));
    assert.equal(response.status,410);
    const body=await response.text();
    assert.match(body,/已撤回/);
    assert.doesNotMatch(body,/synthetic edition a|href=/);
  }
  const noGrant=createOriginalsApplication({books:revised,citationHistory:store});
  assert.equal((await noGrant.fetch(url(pin))).status,404);
  const broken=structuredClone(revised);
  broken[1].frames[1]={...frame('for rollback'),id:'text'};
  await assert.rejects(store.ingest(broken,()=>Buffer.from('wrong')),/do not match/);
  assert.deepEqual(JSON.parse(JSON.stringify(store.inspect())),state);
  if(process.env.DG015_EVIDENCE_DIR) writeFileSync(join(process.env.DG015_EVIDENCE_DIR,'synthetic-history.json'),
    JSON.stringify({developmentOnly:true,synthetic:true,state,priorCitation:pin,currentCitation:await extract(revisedApp),
      preservedHistoricalAccess:historicalAccess,readPriorBytes:'synthetic edition a'},null,2)+'\n');
});
