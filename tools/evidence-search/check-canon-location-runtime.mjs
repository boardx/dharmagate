// Real pinned publisher bytes; in-process R2, independent local catalogue/rights,
// and temporary SQLite. No HTTP request leaves the browser route interceptor.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createCanonSearchRuntime} from '../../apps/web/src/evidence-search/r2-runtime.mjs';
import {createVersionedCitationBridge} from '../../apps/web/src/evidence-search/versioned-citation-bridge.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {readingModel} from '../../apps/web/src/tei-browser-reader.mjs';
import {sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';

const [oldFile,currentFile,out]=process.argv.slice(2);
if(!oldFile||!currentFile||!out)throw Error('Usage: node check-canon-location-runtime.mjs OLD_XML CURRENT_XML OUTPUT');
const unit='T08n0251',origin='https://dharmagate.us',approvalKey='canon/approvals/literal/'+unit+'.json';
const reader=fileURLToPath(new URL('../canon/tei-reader.py',import.meta.url));
async function snapshot(file,commit,hash){
  const raw=await readFile(file);assert.equal(createHash('sha256').update(raw).digest('hex'),hash);
  const blob=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
  const convert='import json,runpy,sys;print(json.dumps(runpy.run_path(sys.argv[1])["convert"](open(sys.argv[2],"rb").read(),"T/T08/T08n0251.xml",sys.argv[3],sys.argv[4]),ensure_ascii=False))';
  const doc=JSON.parse(execFileSync('python',['-c',convert,reader,file,blob,commit]));
  assert.deepEqual(doc.qualityWarnings,[]);
  const json=JSON.stringify(doc),prefix='canon/'+commit+'/'+unit+'/';
  const pin={id:unit,sourceCommit:commit,sourceSha256:hash,readingSha256:await sha256(JSON.stringify(readingModel(doc))),
    documentSha256:await sha256(json),rawKey:prefix+'source.xml',documentKey:prefix+'reading.json'};
  const approval={...pin,status:'active',revision:'local-public-v1',literalIndex:true,unchangedShortSnippet:true,
    nonCommercial:true,noticeAndVersionAccessible:true,license:'CC BY-NC-SA 4.0',rag:false,embedding:false,training:false};
  const byId=new Map(doc.lines.map(line=>[line.id,line]));
  return {pin,raw,json,approval,byId,version:commit+':'+hash};
}
const old=await snapshot(oldFile,'e936b9a05281ead232b273fd08aecd45ba61e49e','27f563e67dfbd155a48e514152432378b3880541ebcb88033c14f96f20de1860');
const current=await snapshot(currentFile,'8ebac86d00719479db5777dc6cd77ba111c3067a','f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761');
let head=old,mode='active',withdrawDuringCheck=false;
const archived=new Map(),sourceReads=[];
const bridge=createVersionedCitationBridge({
  async authorizeCurrent({reference}){
    const status=mode==='withdrawn'?'withdrawn':'active';
    return {principalId:'local-reader',revision:mode,purpose:'view-version-metadata',status,
      allowMetadata:mode==='active',allowTombstone:mode==='withdrawn',resource:{editionId:reference.editionId,version:reference.version}};
  },
  async readCurrentHead(){return {editionId:unit,version:head.version,sourceCommit:head.pin.sourceCommit,sourceSha256:head.pin.sourceSha256,revision:head.pin.sourceCommit};},
  async readVersionMetadata({editionId,version,segmentId}){
    const citation=archived.get(version+segmentId),snap=[old,current].find(s=>s.version===version),line=snap?.byId.get(segmentId);
    if(!citation||!line||editionId!==unit||await sha256(line.text)!==citation.segmentSha256)return null;
    const descriptor={source_id:unit,work_id:'heart-sutra',translation_id:unit,version_id:version,source_sha256:snap.pin.sourceSha256,
      byte_length:snap.raw.length,source_revision:snap.pin.sourceCommit,license_revision:snap.approval.revision,provenance_ref:'cbeta-publication-header'};
    return {binding:{editionId,version,sourceCommit:snap.pin.sourceCommit,source_id:unit,work_id:'heart-sutra',translation_id:unit,
      version_id:version,source_revision:snap.pin.sourceCommit},archive:{descriptor,predecessor:null,authorization:'not-granted-by-archive'},citation};
  }
});
const folder=await mkdtemp(join(tmpdir(),'dg018-')),file=join(folder,'pins.sqlite');
let db=new DatabaseSync(file),app,bucket;
function mount(){
  const snap=head;
  bucket={async get(key){
    let value;
    if(key===approvalKey)value=JSON.stringify(snap.approval);
    else if(key===snap.pin.rawKey)value=snap.raw;
    else if(key===snap.pin.documentKey)value=snap.json;
    else return null;
    sourceReads.push(key);
    if(withdrawDuringCheck&&key===snap.pin.rawKey){mode='withdrawn';withdrawDuringCheck=false;}
    const blob=new Blob([value]);return {size:blob.size,body:blob.stream()};
  }};
  app=createCanonSearchRuntime({edition:snap.pin,approvalKey,citationLocations:sqliteCitationLocations(db),citationMetadataBridge:bridge,
    verifyLegacyCatalogue:async()=>snap.pin.sourceCommit,artifactTTLms:0,
    currentWorker:{fetch(request){return new URL(request.url).pathname===SITE_NAV_STYLE_PATH?
      new Response(SITE_NAV_CSS,{headers:{'content-type':'text/css'}}):new Response(null,{status:404});}}});
}
mount();await mkdir(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
  const page=await browser.newPage(),results=[];
  await page.route('**/*',async route=>{
    const req=route.request(),headers=await req.allHeaders();
    assert.equal(new URL(req.url()).origin,origin);
    if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const response=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}),{CANON_STORAGE:bucket});
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  async function search(snap){
    await page.goto(origin+'/resources/search');
    await page.locator('#search-form details summary').click();
    await page.locator('#search-mode').selectOption('phrase');
    await page.locator('#query').fill('舍利子');
    const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/evidence-search/search');
    await page.locator('#search-submit').click();
    const api=await (await pending).json();assert.equal(api.items.length,2);
    await page.waitForFunction(()=>document.querySelector('#results').getAttribute('aria-busy')==='false');
    const links=await page.locator('#results h2 a').evaluateAll(nodes=>nodes.map(a=>new URL(a.href).pathname));
    assert.deepEqual(links,api.items.map(hit=>hit.citationLocation));
    for(const {citation,citationLocation} of api.items){
      assert.equal(citation.version,snap.version);
      archived.set(snap.version+citation.segmentId,citation);
      const line=snap.byId.get(citation.segmentId);
      assert.equal(await sha256(line.text),citation.segmentSha256);
      assert.equal((await page.goto(origin+citationLocation)).status(),200);
      const target=await page.getByRole('link',{name:'阅读该版本片段'}).getAttribute('href');
      assert.equal(decodeURIComponent(new URL(target,origin).hash.slice(1)),line.id);
      assert.ok((await page.locator('main').innerText()).includes(citation.segmentSha256));
      results.push({citation,citationLocation,target});
    }
    return links;
  }
  const prior=await search(old);
  db.close();db=new DatabaseSync(file);head=current;mount();
  const present=await search(current);
  assert.equal(new Set([...prior,...present]).size,4);
  for(const path of prior){
    assert.equal((await page.goto(origin+path)).status(),200);
    assert.match(await page.locator('main').innerText(),/历史版本/);
    assert.equal(await page.locator('blockquote,a').count(),0);
  }
  await page.screenshot({path:join(out,'historical.png')});
  const before=sourceReads.length;mode='withdrawn';current.approval.status='withdrawn';
  for(const path of [...prior,...present]){
    assert.equal((await page.goto(origin+path)).status(),410);
    assert.match(await page.locator('main').innerText(),/已撤回/);
    assert.equal(await page.locator('blockquote,a').count(),0);
    assert.doesNotMatch(await page.locator('main').innerText(),/舍利子|0848|T08n0251/);
  }
  assert.equal(sourceReads.length,before);
  await page.screenshot({path:join(out,'withdrawn.png')});
  const headResponse=await app.fetch(new Request(origin+present[0],{method:'HEAD'}),{CANON_STORAGE:bucket});
  assert.equal(headResponse.status,410);assert.equal(await headResponse.text(),'');
  assert.equal((await app.fetch(new Request(origin+present[0],{method:'POST'}),{CANON_STORAGE:bucket})).status,405);
  const query=await app.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',
    headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},
    body:JSON.stringify({query:'舍利子',mode:'phrase'})}),{CANON_STORAGE:bucket});
  assert.equal(query.status,503);assert.equal((await query.json()).items,undefined);
  mode='unavailable';assert.equal((await page.goto(origin+present[0])).status(),404);
  mode='active';current.approval.status='active';withdrawDuringCheck=true;
  assert.equal((await page.goto(origin+present[0])).status(),410);
  assert.equal(await page.locator('a,blockquote').count(),0);
  assert.equal((await page.goto(origin+'/resources/search/citation/'+'0'.repeat(64))).status(),404);
  await writeFile(join(out,'locations.json'),JSON.stringify({results,sqliteReopened:true,historical:2,withdrawn:4,withdrawnSourceReads:0,
    withdrawnSearch:503,withdrawnHead:410,wrongMethod:405,noMetadataGrant:404,withdrawDuringSourceCheck:410,unknown:404,scope:'real publisher XML; local metadata and R2 authorities'},null,2)+'\n');
  console.log('Two real revisions × two source lines: all four stable browser citations resolved; previous two traceable after SQLite reopen; all four withdrawn with zero source reads; midread withdrawal 410, undisclosed or unknown 404.');
}finally{await browser.close();db.close();await rm(folder,{recursive:true,force:true});}
