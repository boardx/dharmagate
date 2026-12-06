// Exercise the real browser search and stable landing pages, entirely offline.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixture} from '../../apps/web/test/evidence-search-synthetic-fixture.mjs';
import {createEvidenceSearch} from '../../apps/web/src/evidence-search/index.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {createVersionedCitationBridge} from '../../apps/web/src/evidence-search/versioned-citation-bridge.mjs';
import {canonReaderLink} from '../../apps/web/src/evidence-search/canon-reader-link.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';

const out=process.argv[2];
if(!out)throw Error('Usage: node check-citation-locations.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const origin='https://dharmagate.us',f=await fixture(), archived=new Map();
const initial=await f.service.search({request:f.request,query:'合成'});
for(const hit of initial.items)archived.set(hit.citation.editionId,hit.citation);
assert.equal(archived.size,2);
let grant='active';
const bridge=createVersionedCitationBridge({
  authorizeCurrent:async({reference})=>({principalId:'fixture',revision:'grant-v1',purpose:'view-version-metadata',
    status:grant==='withdrawn'?'withdrawn':'active',allowMetadata:grant==='active',allowTombstone:grant==='withdrawn',
    resource:{editionId:reference.editionId,version:reference.version}}),
  readVersionMetadata:async({editionId})=>{
    const ref=archived.get(editionId), d={source_id:editionId,work_id:'fixture-work',translation_id:editionId,version_id:ref.version,
      source_sha256:ref.sourceSha256,byte_length:100,source_revision:ref.sourceCommit,license_revision:'fixture-grant',provenance_ref:'local-fixture'};
    return {binding:{editionId,version:ref.version,sourceCommit:ref.sourceCommit,source_id:editionId,work_id:d.work_id,
      translation_id:d.translation_id,version_id:d.version_id,source_revision:d.source_revision},
      archive:{descriptor:d,predecessor:null,authorization:'not-granted-by-archive'},citation:ref};
  },
  readCurrentHead:async({editionId})=>{const source=f.sources.get(editionId);return {editionId,version:source.version,
    sourceCommit:source.sourceCommit,sourceSha256:source.sourceSha256,revision:'head-v2'};}
});
const service=createEvidenceSearch({...f.config,citationMetadataBridge:bridge});
const folder=await mkdtemp(join(tmpdir(),'dg-citation-')),file=join(folder,'history.sqlite');
let db=new DatabaseSync(file),handler;
function mount(){handler=createEvidenceSearchHandler({service,enabled:true,citationLocations:sqliteCitationLocations(db),scopeLabel:'本机合成片段，用于验证逐条引用。'});}
mount();
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
  const page=await browser.newPage(), checked=[];
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),headers=await req.allHeaders();
    assert.equal(url.origin,origin);
    if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const res=await handler.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}));
    if(res)return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    return route.fulfill(url.pathname===SITE_NAV_STYLE_PATH?{contentType:'text/css',body:SITE_NAV_CSS}:{status:404,body:''});
  });
  await page.goto(origin+'/resources/search');
  await page.locator('#query').fill('合成');
  await page.locator('#search-submit').click();
  await page.locator('#results .result').first().waitFor();
  const links=await page.locator('#results h2 a').evaluateAll(nodes=>nodes.map(a=>a.href));
  assert.equal(new Set(links).size,2);
  for(const link of links){
    const response=await page.goto(link);
    assert.equal(response.status(),200);
    const text=await page.locator('blockquote').innerText(), target=await page.getByText('阅读该版本片段').getAttribute('href');
    const citation=[...archived.values()].find(c=>canonReaderLink(c)===target);
    assert.ok(citation,'The reader link must identify a citation returned by search');
    assert.equal(text,f.sources.get(citation.editionId).text);
    assert.match(await page.locator('main').innerText(),new RegExp(citation.segmentSha256));
    checked.push({link,editionId:citation.editionId,segmentId:citation.segmentId,version:citation.version,sha256:citation.segmentSha256,target});
  }
  db.close();db=new DatabaseSync(file);mount();
  const old=checked[0],source=f.sources.get(old.editionId);
  source.version='synthetic-v2';
  assert.equal((await page.goto(old.link)).status(),200);
  assert.match(await page.locator('main').innerText(),/历史版本 · synthetic-v1/);
  assert.equal(await page.locator('blockquote,a').count(),0);
  await page.screenshot({path:join(out,'historical.png')});
  source.rights.status='withdrawn';grant='withdrawn';
  assert.equal((await page.goto(old.link)).status(),410);
  assert.match(await page.locator('main').innerText(),/已撤回/);
  assert.equal(await page.locator('blockquote,a').count(),0);
  await page.screenshot({path:join(out,'withdrawn.png')});
  grant='unavailable';
  assert.equal((await page.goto(old.link)).status(),404);
  assert.doesNotMatch(await page.locator('main').innerText(),/已撤回|synthetic-v1/);
  assert.equal((await page.goto(checked[1].link)).status(),200);
  await writeFile(join(out,'locations.json'),JSON.stringify({synthetic:true,checked,reopenedSQLite:true,
    updated:'200 historical metadata only',withdrawn:'410 tombstone only',noDisclosure:'404',unrelatedPin:'200 current'},null,2)+'\n');
}finally{await browser.close();db.close();await rm(folder,{recursive:true,force:true});}
