import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createOriginalsApplication} from '../src/originals-application.mjs';
import {BOOKS} from './originals-synthetic-fixture.mjs';
const root='/canon/originals/compare',origin='https://dharmagate.us';
async function saveEvidence(name,html){
  if(process.env.DG033_EVIDENCE_DIR)await writeFile(join(process.env.DG033_EVIDENCE_DIR,name+'.html'),html);
}
const hash=s=>createHash('sha256').update(s).digest('hex');
const editions=['a','b','c'].map(id=>({id,revision:'v1',label:'测试版本 '+id,institution:'测试馆',attribution:'合成资料编写者',
  licenseLabel:'本地对读测试授权',workId:id==='c'?'other':'work',readerId:id}));
const text=(id,segment)=>'合成资料 '+id+' '+segment;
function fixture(t,{useImages=false,machineSuggestions}={}){
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const state={editor:true,compare:true,changed:false,wrongURL:false};
  const sources=editions.map((e,i)=>({...e,readerId:useImages&&i<2?BOOKS[i].id:e.readerId}));
  const app=createOriginalsApplication({books:BOOKS.map(b=>({...b,workReference:'synthetic-shared-work',title:'测试作品 · '+b.id,licenseUrl:b.licenseUrl??'https://example.org/test-permission'})),alignment:{db,editions:sources,machineSuggestions,
    authorizeEditor:async()=>({action:'canon.align',subject:'fixture-editor',sessionRevision:'s1',expiresAt:Date.now()+30000,allowed:state.editor}),
    resolveSegment:async ({workId,editionId,editionRevision,segmentId})=>{
      if(!['line1','line2'].includes(segmentId))return null;
      const value=text(editionId,segmentId)+(state.changed?' changed':'');
      return {workId,editionId,editionRevision,segmentId,display:true,compare:state.compare,sha256:hash(value),
        readerPage:1,locator:'段 '+segmentId,text:value,readURL:useImages
        ?'/canon/originals/'+sources.find(e=>e.id===editionId).readerId+'?page=1'
        :'/canon/zh?unit='+editionId+'&page=1#'+(state.wrongURL?'other':segmentId)};
    }}});
  async function send(path,body,csrf=true){
    const res=await app.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:body?{origin:csrf?origin:'https://example.org','sec-fetch-site':'same-origin'}:{},body:body?new URLSearchParams(body):undefined}));
    return {status:res.status,html:await res.text(),location:res.headers.get('location'),referrerPolicy:res.headers.get('referrer-policy')};
  }
  return {state,send,db};
}
const create={left:'a',right:'b',a:'line1',b:'line1',leftHash:hash(text('a','line1')),rightHash:hash(text('b','line1')),
  revision:'0',reason:'两处合成句意义相同',action:'confirm',requestId:'alignment-1'};
test('real institutional records show attributed catalogue relationships and pending alignment only',async()=>{
  const books=JSON.parse(await readFile(new URL('../data/originals-catalogue.json',import.meta.url)));
  const app=createOriginalsApplication({books});
  for(const path of ['/canon/originals','/canon/originals/'+books[0].id]){
    assert.match(await(await app.fetch(new Request(origin+path))).text(),/href="\/canon\/originals\/compare"/);
  }
  const html=await(await app.fetch(new Request(origin+root))).text();
  await saveEvidence('institutional-catalogue',html);
  for(const book of books){for(const value of [book.title,book.institution,book.versionLabel,book.workReference,book.sourceUrl])assert.ok(html.includes(value));}
  assert.match(html,/段落待校/);assert.doesNotMatch(html,/<blockquote>|人工对照 · 修订/);
});
test('authorized comparison can be previewed, confirmed in either reading order, corrected and withdrawn with history',async t=>{
  const {send,db}=fixture(t);
  assert.match((await send(root+'?left=a&right=b')).html,/暂无/);
  const preview=await send(root+'/edit?left=a&right=b&a=line1&b=line1');
  assert.equal(preview.referrerPolicy,'same-origin');
  assert.equal(preview.status,200);assert.ok(preview.html.includes(create.leftHash));assert.match(preview.html,/回读此段来源/);
  assert.equal((await send(root+'/edit',create)).status,303);
  assert.equal((await send(root+'/edit',create)).status,303);
  const rev=await send(root+'?left=b&right=a');assert.ok(rev.html.indexOf(text('b','line1'))<rev.html.indexOf(text('a','line1')));
  assert.match(rev.html,/href="\/canon\/zh\?unit=b&amp;page=1#line1"/);
  const update={...create,id:'alignment-1',revision:'1',requestId:'edit2',b:'line2',rightHash:hash(text('b','line2'))};
  assert.equal((await send(root+'/edit',update)).status,303);
  assert.equal((await send(root+'/edit',{...update,requestId:'stale'})).status,409);
  const confirmed=(await send(root+'?left=a&right=b')).html;assert.ok(confirmed.includes(text('b','line2')));assert.ok(!confirmed.includes(text('b','line1')));
  const withdraw={left:'a',right:'b',id:'alignment-1',revision:'2',requestId:'remove',action:'withdraw',reason:'段落编号需重新核实'};
  assert.equal((await send(root+'/edit',withdraw)).status,303);
  assert.equal((await send(root+'/edit',withdraw)).status,303);
  assert.doesNotMatch((await send(root+'?left=a&right=b')).html,/<blockquote>/);
  assert.match((await send(root+'/edit?left=a&right=b&id=alignment-1')).html,/修订 3 · 撤回/);
  const saved=db.prepare('SELECT payload FROM dg_canon_alignment').all();assert.equal(saved.length,3);
  for(const row of saved)assert.ok(!row.payload.includes('合成资料 a'));
});
test('cross-work selection, changed source, revoked use or mismatched source URL cannot present an old pair',async t=>{
  const {send,state}=fixture(t);
  assert.equal((await send(root+'?left=a&right=c')).status,400);
  assert.equal((await send(root+'/edit',create,false)).status,403);
  state.editor=false;assert.equal((await send(root+'/edit',create)).status,403);
  state.editor=true;state.changed=true;
  assert.equal((await send(root+'/edit',create)).status,409);
  state.changed=false;assert.equal((await send(root+'/edit',create)).status,303);
  for(const option of ['changed','compare','wrongURL']){
    state[option]=!state[option];assert.doesNotMatch((await send(root+'?left=a&right=b')).html,/<blockquote>/);
    state[option]=!state[option];
  }
});

test('an explicitly permitted transcription pair links back to each selected institutional image in the same application',async t=>{
  const {send}=fixture(t,{useImages:true});
  assert.equal((await send(root+'/edit',create)).status,303);
  const {html}=await send(root+'?left=a&right=b');
  const links=[...html.matchAll(/href="([^"]+)">回读此段来源/g)].map(match=>match[1]);
  assert.deepEqual(links,BOOKS.map(b=>'/canon/originals/'+b.id+'?page=1'));
  for(const [index,path] of links.entries()){
    const page=await send(path);
    assert.equal(page.status,200);
    assert.ok(page.html.includes(BOOKS[index].frames[0].imageUrl));
    assert.ok(page.html.includes(BOOKS[index].institution));
  }
});

test('editors revise work membership; correction gates all earlier segment revisions and stale previews',async t=>{
  const {send,state}=fixture(t);
  assert.match((await send(root)).html,/编校作品与段落关系/);
  assert.match((await send(root+'/edit?left=a&right=c')).html,/解除同作关系/);
  const work={left:'a',right:'c',revision:'0',reason:'合成来源编目记录',action:'work-same'};
  state.editor=false;
  assert.equal((await send(root+'/edit',work)).status,403);
  state.editor=true;
  assert.equal((await send(root+'/edit',work)).status,303);
  const align={...create,right:'c',rightHash:hash(text('c','line1')),workRevision:'1'};
  assert.equal((await send(root+'/edit',align)).status,303);
  assert.match((await send(root+'?left=c&right=a')).html,/合成资料 c line1/);
  const apart={...work,action:'work-apart',revision:'1',reason:'合成勘误'};
  assert.equal((await send(root+'/edit',apart)).status,303);
  assert.equal((await send(root+'?left=c&right=a')).status,400);
  assert.equal((await send(root+'/edit',{...work,revision:'2'})).status,303);
  assert.doesNotMatch((await send(root+'?left=a&right=c')).html,/<blockquote>/);
  assert.equal((await send(root+'/edit',{...align,id:create.requestId,revision:'1',requestId:'old-work'})).status,409);
  const history=await send(root+'/edit?left=a&right=c');
  assert.match(history.html,/作品关系修订 2 · 解除同作/);
  await saveEvidence('synthetic-work-history',history.html);
});

test('a deliberate gap changes sides on reversal, can be corrected, and is never inferred from failed reads',async t=>{
  const {send,state}=fixture(t);
  const preview=await send(root+'/edit?left=a&right=b&a=line1&b=');
  assert.match(preview.html,/value="gap-right"/);
  const gap={...create,b:'',rightHash:'',action:'gap-right'};
  assert.equal((await send(root+'/edit',{...gap,b:'not-available'})).status,409);
  assert.equal((await send(root+'/edit',gap)).status,303);
  const reversed=await send(root+'?left=b&right=a');
  await saveEvidence('synthetic-gap-reversed',reversed.html);
  assert.match(reversed.html,/测试版本 b · 此处缺段（人工标注）/);
  assert.match(reversed.html,/合成资料 a line1/);
  state.compare=false;
  assert.doesNotMatch((await send(root+'?left=b&right=a')).html,/此处缺段|<blockquote>/);
  state.compare=true;
  assert.equal((await send(root+'/edit',{...create,id:create.requestId,revision:'1',requestId:'filled'})).status,303);
  assert.doesNotMatch((await send(root+'?left=b&right=a')).html,/此处缺段/);
  assert.match((await send(root+'/edit?left=b&right=a&id=alignment-1')).html,/修订 1 · 标注缺段/);
});
test('machine suggestions stay distinct from confirmed records and require exact edition, revision and accessible text',async t=>{
  const candidate={left:'a',right:'b',leftRevision:'v1',rightRevision:'v1',a:'line1',b:'line2',
    leftHash:hash(text('a','line1')),rightHash:hash(text('b','line2'))};
  const {send,state,db}=fixture(t,{machineSuggestions:()=>[candidate,{...candidate,right:'c'},{...candidate,rightRevision:'stale'},{...candidate,rightHash:'0'.repeat(64)}]});
  const shown=await send(root+'?left=a&right=b');
  await saveEvidence('synthetic-machine-suggestion',shown.html);
  assert.equal((shown.html.match(/机器对齐建议 · 待人工复核/g)||[]).length,1);
  assert.doesNotMatch(shown.html,/人工对照 · 修订/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM dg_canon_alignment').get().n,0);
  assert.doesNotMatch((await send(root+'?left=b&right=a')).html,/机器对齐建议/);
  state.compare=false;
  assert.doesNotMatch((await send(root+'?left=a&right=b')).html,/机器对齐建议|<blockquote>/);
});

test('a scene comparison pins one specific current editorial record, version, segment and source text',async t=>{
  const f=fixture(t);
  assert.equal((await f.send(root+'/edit',create)).status,303);
  const params=new URLSearchParams({left:'a',right:'b',record:create.requestId,version:'v1',segment:create.a,hash:create.leftHash});
  const view=()=>f.send(root+'?'+params);
  assert.match((await view()).html,/人工对照 · 修订/);
  for(const [key,value] of [['version','v2'],['segment','line2'],['hash','0'.repeat(64)],['record','missing']]){
    const prev=params.get(key);params.set(key,value);assert.doesNotMatch((await view()).html,/<blockquote>/);params.set(key,prev);
  }
  f.state.compare=false;assert.doesNotMatch((await view()).html,/<blockquote>/);
});
