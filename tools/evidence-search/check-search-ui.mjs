// Offline development benchmark over newly authored fixture prose. Browser
// requests are routed to the real page/asset/API handler without network.
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {DatabaseSync} from 'node:sqlite';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createEvidenceSearch,createLexicalRepository,sha256,sourceFingerprint} from '../../apps/web/src/evidence-search/index.mjs';
import {createPhraseSearch} from '../../apps/web/src/evidence-search/phrase-search.mjs';
import {selectSearchModes} from '../../apps/web/src/evidence-search/select-mode.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const out=process.argv[2];
if(!out)throw Error('Usage: node check-search-ui.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const raw=await readFile(new URL('./original-query-set.json',import.meta.url),'utf8');
const fixture=JSON.parse(raw), corpusPin=await sha256(raw);
const origin='https://dharmagate.us', records=[];
for(const row of fixture.records){
  const route='/explore/research/local-search-fixture/'+row.id;
  records.push({...row,materialType:'research',editionId:row.id,segmentId:'p1',version:'local-query-set-v1',
    // Synthetic identifier for the fixture revision. Both hashes below are full SHA-256.
    sourceCommit:corpusPin.slice(0,40),sourceSha256:corpusPin,segmentSha256:await sha256(row.text),
    locator:'自撰资料 '+row.id+' 第1段',sourceURL:origin+route,readURL:route+'#p1',
    rights:{status:'active',revision:'local-fixture-v1',display:true,search:true,embedding:true,rag:false}});
}
const readCurrent=async({editionId,segmentId})=>structuredClone(records.find(r=>r.editionId===editionId&&segmentId===r.segmentId));
const authorizeRequest=async()=>({allow:true,principalId:'fixture',revision:'local',resourceAuthorized:true});
const common={records,readCurrent,revision:'local-fixture-v1'};
const semanticProvider={version:'local-authored-concept-label-v1',processingLocation:'local',scopedRetrieval:true,
  async search({query,filters,isEligible}){
    const matches=[];
    for(const row of records){
      if(!row.concept || query!==row.concept || Object.entries(filters).some(([key,value])=>row[key]!==value))continue;
      const handle={editionId:row.editionId,segmentId:row.segmentId,sourceFingerprint:await sourceFingerprint(row),score:1};
      if(await isEligible(handle))matches.push(handle);
    }
    return matches;
  }};
const lexical=createEvidenceSearch({enabled:true,repository:createLexicalRepository(common),authorizeRequest,semanticProvider});
const service=selectSearchModes(lexical,createPhraseSearch({...common,authorizeRequest,scope:{unit:'local-fixture'}}));
const handler=createEvidenceSearchHandler({service,enabled:true,scopeLabel:fixture.scope});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const results=[],network=[];
try{
  const page=await browser.newPage({viewport:{width:1000,height:860}});
  const serve=async (route,app)=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    assert.equal(new URL(req.url()).origin,origin);
    const headers=await req.allHeaders();
    if(req.method()==='POST'){
      assert.equal(headers.origin,origin);
      // Chromium omits Fetch Metadata in Playwright interception on some builds.
      headers['sec-fetch-site']??='same-origin';
    }
    const response=await app.fetch(new Request(req.url(),{headers,method:req.method(),body:req.postData()??undefined}));
    if(response){
      network.push({path,status:response.status});
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    }
    if(path===SITE_NAV_STYLE_PATH)return route.fulfill({contentType:'text/css',body:SITE_NAV_CSS});
    const record=records.find(r=>new URL(r.sourceURL).pathname===path);
    if(record)return route.fulfill({contentType:'text/plain;charset=utf-8',body:record.text});
    return route.fulfill({status:404,body:''});
  };
  await page.route('**/*',route=>serve(route,handler));
  await page.goto(origin+'/resources/search');
  await page.locator('#search-form details summary').click();
  for(const q of fixture.queries){
    await page.locator('#query').fill(q.query);
    await page.locator('#search-mode').selectOption(q.mode);
    await page.locator('#collection').fill(q.collection??'');
    await page.locator('#language').fill(q.language??'');
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/evidence-search/search');
    await page.locator('#search-submit').click();
    const api=await response;
    assert.equal(api.status(),200);
    await page.waitForFunction(()=>document.querySelector('#results').getAttribute('aria-busy')==='false');
    const visible=await page.locator('#results h2 a').evaluateAll(links=>links.map(a=>new URL(a.href).pathname.split('/').at(-1)));
    const status=await page.locator('#search-status').innerText();
    if(!visible.length)assert.match(status,/没有找到当前可展示的匹配/);
    if(q.collection)assert.ok(status.includes('资料集 '+q.collection));
    if(q.language)assert.ok(status.includes('语言 '+q.language));
    if(q.mode==='hybrid'&&visible.length)assert.match(await page.locator('#results').innerText(),/匹配依据：含本地语义候选/);
    if(q.id==='phrase'){
      await page.getByRole('button',{name:'核对引用位置'}).first().click();
      await page.getByText('位置与当前版本已核对',{exact:false}).waitFor();
    }
    if(['phrase','hybrid','filtered-zero'].includes(q.id))await page.screenshot({path:join(out,q.id+'.png')});
    const recall=k=>q.gold.length?q.gold.filter(id=>visible.slice(0,k).includes(id)).length/q.gold.length:null;
    results.push({...q,visible,status,recallAt1:recall(1),recallAt3:recall(3)});
  }
 const db=new DatabaseSync(':memory:'),journeys=[];
 try{
  const locationHandler=createEvidenceSearchHandler({service,enabled:true,scopeLabel:fixture.scope,citationLocations:sqliteCitationLocations(db)});
  const portal=createPublicPortalApplication({evidenceSearch:locationHandler});
  for(const touch of [false,true]){
   const screen=await browser.newPage({viewport:{width:touch?320:1200,height:800},hasTouch:touch,isMobile:touch});
   try{
    await screen.route('**/*',route=>serve(route,portal));
    await screen.goto(origin+'/zh/library');
    async function activate(control){
     if(touch){await control.tap();return;}
     for(let n=0;n<100;n++){
      if(await control.evaluate(e=>e===document.activeElement))break;
      await screen.keyboard.press('Tab');
     }
     assert(await control.evaluate(e=>e===document.activeElement));await screen.keyboard.press('Enter');
    }
    await activate(screen.locator('a[href="/resources/search"]').first());
    await screen.waitForURL('**/resources/search');
    await screen.locator('#query').fill('青瓷杯');
    await activate(screen.locator('#search-filters summary'));
    await screen.locator('#material-type').selectOption('ai-guide');
    const run=async control=>{
     const pending=screen.waitForResponse(r=>new URL(r.url()).pathname==='/api/evidence-search/search');
     await activate(control);assert.equal((await pending).status(),200);
     await screen.waitForFunction(()=>document.querySelector('#results').getAttribute('aria-busy')==='false');
    };
    await run(screen.locator('#search-filters button[type=submit]'));
    assert.equal(await screen.locator('#results article').count(),0);
    assert.match(await screen.locator('#search-status').innerText(),/AI 导读/);
    await activate(screen.locator('#edit-search-filters'));
    assert(await screen.locator('#material-type').evaluate(e=>e===document.activeElement));
    await run(screen.locator('#clear-search-filters'));
    assert.equal(await screen.locator('#query').inputValue(),'青瓷杯');
    assert.equal(await screen.locator('#material-type').inputValue(),'');
    // Keep the next response in flight so stale results cannot evade the check on fast machines.
    assert(await screen.locator('#results h2 a').count()>0);
    await screen.locator('#material-type').selectOption('research');
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await screen.route('**/api/evidence-search/search',async route=>{await gate;await route.fallback();},{times:1});
    const sent=screen.waitForRequest(req=>new URL(req.url()).pathname==='/api/evidence-search/search');
    const updated=screen.waitForResponse(res=>new URL(res.url()).pathname==='/api/evidence-search/search');
    try{
     await activate(screen.locator('#search-filters button[type=submit]'));
     await sent;
     assert.equal(await screen.locator('#results').getAttribute('aria-busy'),'true');
     assert.equal(await screen.locator('#results article').count(),0,'Previous results must not open while the new filter is being checked');
    }finally{release();assert.equal((await updated).status(),200);}
    await screen.waitForFunction(()=>document.querySelector('#results').getAttribute('aria-busy')==='false');
    assert.match(await screen.locator('#search-status').innerText(),/研究资料/);
    const first=screen.locator('#results h2 a').first();
    assert.match(new URL(await first.getAttribute('href'),origin).pathname,/^\/resources\/search\/citation\/[a-f0-9]{64}$/);
    assert.match(await screen.locator('#results article').first().innerText(),/研究资料/);
    assert(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await activate(first);
    await screen.waitForURL('**/citation/*');
    assert.match(await screen.locator('main').innerText(),/青瓷杯/);
    assert(!screen.url().includes(encodeURIComponent('青瓷杯')));
    journeys.push({viewport:touch?320:1200,input:touch?'simulated-touch':'keyboard',emptyFilter:'ai-guide',
      restoredQuery:true,staleResultsWhileFiltering:0,positiveFilter:'research',opened:screen.url().slice(origin.length),resultType:'research'});
   }finally{await screen.close();}
  }
  await writeFile(join(out,'filter-journeys.json'),JSON.stringify(journeys,null,2)+'\n');
 }finally{db.close();}
}finally{await browser.close();}
const positive=results.filter(r=>r.gold.length);
const mean=key=>positive.reduce((sum,r)=>sum+r[key],0)/positive.length;
const report={type:'local-development-browser-benchmark',scope:fixture.scope,querySetSha256:corpusPin,
  rankings:'实际页面显示顺序；每条有相关目标的查询等权宏平均。空目标查询另计。',
  semanticProvider:'本机测试用预标概念候选，未使用语义模型。',positiveQueries:positive.length,
  recallAt1:mean('recallAt1'),recallAt3:mean('recallAt3'),emptyCases:results.filter(r=>!r.gold.length).length,
  emptyCorrect:results.filter(r=>!r.gold.length&&!r.visible.length).length,
  missAt3:positive.filter(r=>r.recallAt3<1).map(r=>r.id),results,network};
await writeFile(join(out,'recall.json'),JSON.stringify(report,null,2)+'\n');
for(const id of ['title','person','phrase','hybrid','filtered'])assert.equal(results.find(r=>r.id===id).recallAt3,1,id);
assert.equal(report.emptyCorrect,report.emptyCases);
assert.equal(network.filter(n=>n.path.includes('/answer')).length,0);
console.log(JSON.stringify({positiveQueries:report.positiveQueries,recallAt1:report.recallAt1,recallAt3:report.recallAt3,missAt3:report.missAt3}));
