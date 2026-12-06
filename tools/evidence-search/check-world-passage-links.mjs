// Use the real pinned premodern source files; authorization, comparison records and user are local fixtures.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {createEvidenceSearch,createLexicalRepository,sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createCanonAlignment} from '../../apps/web/src/canon-alignment.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createWorldPassageLinks,pureLandRevision,pureLandSourceHash} from '../../apps/web/src/earth/world-passage-links.mjs';
import {observations,pureLandPath} from '../../apps/web/src/earth/pure-land-observations.mjs';

const [fileA,fileB,out]=process.argv.slice(2);
if(!out)throw Error('Usage: node check-world-passage-links.mjs T12n0366.xml T12n0367.xml OUTPUT');
await mkdir(out,{recursive:true});
const db=new DatabaseSync(':memory:'),origin='https://dharmagate.us';
const ranges={net:['0347a21-0347a22','0349b16-0349b17'],trees:['0346c14-0346c15','0348c17-0348c19'],lotuses:['0347a04-0347a05','0349a05-0349a08']};
const records=[],versions=['T12n0366','T12n0367'];
for(const [i,filename] of [fileA,fileB].entries()){
  const xml=await readFile(filename,'utf8'),sourceSha256=await sha256(xml),editionId=versions[i];
  assert.equal(sourceSha256,[pureLandSourceHash,'8aa23893d598e45158fdd9a55dc2a9bdb581c1118b21a7755e88b987a09fd04a'][i]);
  const lines=xml.split('\n');
  for(const observation of observations){
    const segmentId=ranges[observation.id][i],positions=segmentId.split('-').map(address=>lines.findIndex(line=>line.startsWith('<lb ')&&line.includes('n="'+address+'"')));
    assert.ok(positions[0]>=0&&positions[1]>=positions[0]);
    const text=lines.slice(positions[0],positions[1]+1).join('').replace(/<[^>]*>/g,'');
    if(!i)assert.ok(text.includes(observation.quote));
    records.push({editionId,segmentId,sourceCommit:pureLandRevision,version:pureLandRevision,sourceSha256,text,segmentSha256:await sha256(text),language:'lzh',collection:'CBETA',title:editionId,
      locator:editionId+' '+segmentId,sourceURL:'https://github.com/cbeta-org/xml-p5/blob/'+pureLandRevision+'/T/T12/'+editionId+'.xml#L'+(positions[0]+1)+'-L'+(positions[1]+1),
      readURL:'/canon/zh?unit='+editionId+'&page=1#'+segmentId,rights:{status:'active',revision:'local-dev',display:true,search:true}});
  }
}
const lookup=({editionId,segmentId})=>records.find(r=>r.editionId===editionId&&r.segmentId===segmentId);
const withdrawn=new Set(),changed=new Set();
const service=createEvidenceSearch({enabled:true,authorizeRequest:async()=>({allow:true,principalId:'local-reader',revision:'1',resourceAuthorized:true}),
  citationMetadataBridge:{resolve:async({citation})=>withdrawn.has(citation.segmentId)?{status:'withdrawn',code:'RESOURCE_WITHDRAWN'}:changed.has(citation.segmentId)?{status:'historical',bytesVerified:false,rightsGranted:false,consistency:'metadata-reference-pins-only',
      descriptor:Object.fromEntries(['editionId','segmentId','version','sourceCommit','sourceSha256','segmentSha256'].map(k=>[k,citation[k]]))}:{status:'unavailable',code:'REFERENCE_UNAVAILABLE'}},
  repository:createLexicalRepository({records,revision:'dev-index',readCurrent:async handle=>{const r=structuredClone(lookup(handle));if(r&&withdrawn.has(r.segmentId))r.rights.status='withdrawn';if(r&&changed.has(r.segmentId))r.version='superseding-local-version';return r;}})});
const store=sqliteCitationLocations(db),search=createEvidenceSearchHandler({enabled:true,service,citationLocations:store});
const compare=createCanonAlignment({db,books:[],editions:versions.map(id=>({id,revision:pureLandRevision,workId:'shorter-sukhavati',label:id,institution:'CBETA',attribution:id===versions[0]?'鳩摩羅什':'玄奘',licenseLabel:'本地开发资料'})),
  authorizeEditor:()=>({allowed:true,action:'canon.align',subject:'local-development-editor',sessionRevision:'1',expiresAt:Date.now()+600000}),
  resolveSegment:async({workId,editionId,editionRevision,segmentId})=>{const r=lookup({editionId,segmentId});if(!r||withdrawn.has(segmentId))return null;
    return {workId,editionId,editionRevision,segmentId,display:true,compare:true,sha256:r.segmentSha256,readerPage:1,locator:r.locator,text:r.text,readURL:r.readURL};}});
const study=createPrivateStudyApplication({enabled:true,db,tenantId:'local',identity:createIdentityBoundary({
  readLegacySession:req=>req.headers.get('cookie')==='session=dev'?{user:{id:'local-reader'},expires:new Date(Date.now()+600000).toISOString()}:null,
  lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})}),
  resolveCitation:({versionId,segmentKey})=>{const r=lookup({editionId:versionId,segmentId:segmentKey});return r&&!withdrawn.has(segmentKey)?{segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:r.sourceSha256}:null;}});
const bindings=[];
for(const o of observations){
  const [left,right]=ranges[o.id].map((segmentId,i)=>lookup({editionId:versions[i],segmentId}));
  const headers={origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-dg-evidence-request':'1'};
  const found=await (await search.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers,body:JSON.stringify({query:o.quote.slice(0,4),filters:{editionId:left.editionId}})}))).json();
  const key=found.items.find(x=>x.citation.segmentId===left.segmentId).citationLocation.split('/').at(-1);
  const peerFound=await (await search.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers,body:JSON.stringify({query:right.text.slice(2,8),filters:{editionId:right.editionId}})}))).json();
  const comparisonKey=peerFound.items.find(x=>x.citation.segmentId===right.segmentId).citationLocation.split('/').at(-1);
  const record='dev-'+o.id;
  const created=await compare(new Request(origin+'/canon/originals/compare/edit',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin'},body:new URLSearchParams({
    left:left.editionId,right:right.editionId,a:left.segmentId,b:right.segmentId,leftHash:left.segmentSha256,rightHash:right.segmentSha256,revision:'0',reason:'本地开发主题对读',action:'confirm',requestId:record})}));
  assert.equal(created.status,303);
  bindings.push({stop:o.id,key,comparisonRecord:record,comparisonKey,privateReport:true});
}
const worldPassages=createWorldPassageLinks({store,service,bindings});
const netBinding=bindings.find(b=>b.stop==='net');
const wrongBinding=createWorldPassageLinks({store,service,bindings:[{...netBinding,stop:'trees'}]});
assert.equal((await wrongBinding(new Request(origin),observations.find(o=>o.id==='trees'))).status,'unavailable');
const site=createMonasteryEntry({async fetch(req){return await search.fetch(req)||await compare(req)||await study.fetch(req)||new Response(null,{status:404});}},{enabled:true,worldPassages});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
  const ctx=await browser.newContext(),page=await ctx.newPage(),cases=[];
  await ctx.addCookies([{name:'session',value:'dev',url:origin}]);
  await ctx.route('**/*',async route=>{
    const req=route.request();assert.equal(new URL(req.url()).origin,origin);const headers=await req.allHeaders();if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const res=await site.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}),{});
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  for(const lang of ['zh','en'])for(const o of observations){
    const [left,right]=ranges[o.id].map((segmentId,i)=>lookup({editionId:versions[i],segmentId}));
    await page.goto(origin+pureLandPath+'?lang='+lang+'#'+o.id);await page.locator('#'+o.id).click();
    const original=page.url();
    async function open(prefix){
      const link=page.locator('[data-world-passage] a[href^="'+prefix+'"]');const ready=ctx.waitForEvent('page');await link.click();const tab=await ready;await tab.waitForLoadState();return tab;
    }
    let tab=await open('/resources');await tab.getByText(left.text,{exact:true}).waitFor();await tab.close();
    tab=await open('/canon');await tab.getByText(right.text,{exact:true}).waitFor();await tab.close();
    tab=await open('/study');await tab.waitForFunction(s=>document.querySelector('#segment')?.value===s,left.segmentId);
    assert.equal(await tab.locator('#version').inputValue(),versions[0]);
    await tab.locator('#complaint').fill('本地开发定位复核 '+o.id);await tab.locator('#report-submit').click();await tab.getByText(/报告已私存/).waitFor();await tab.close();
    assert.equal(page.url(),original);
    if(lang==='zh'&&o.id==='lotuses')await page.screenshot({path:join(out,'active-card.png')});
    await page.locator('[data-return]').click();assert.equal(new URL(page.url()).hash,'#'+o.id);
    cases.push({lang,stop:o.id,left:left.locator,right:right.locator,report:'private',returned:page.url()});
  }
  withdrawn.add(ranges.lotuses[1]);
  await page.goto(origin+pureLandPath+'?lang=en&observation=lotuses#passage');
  await page.getByText('The comparison source has changed or is unavailable.').waitFor();
  assert.equal(await page.locator('[data-world-passage] a[href^="/canon"]').count(),0);
  assert.equal(await page.locator('[data-world-passage] a[href^="/resources"]').count(),1);
  const key=ranges.net[0];await page.goto(origin+pureLandPath+'?lang=en&observation=net#passage');
  withdrawn.add(key);await page.reload();
  await page.getByText('The source has been withdrawn.').waitFor();assert.equal(await page.locator('blockquote,[data-world-passage] a').count(),0);
  const denied=await service.readCitationSegment({request:new Request(origin),citation:store.get(bindings.find(x=>x.stop==='net').key)});assert.equal(denied.ok,false);
  await page.screenshot({path:join(out,'withdrawn.png')});
  changed.add(ranges.trees[0]);
  await page.goto(origin+pureLandPath+'?lang=zh&observation=trees#passage');
  await page.getByText('该出处版本已变更。').waitFor();assert.equal(await page.locator('blockquote,[data-world-passage] a').count(),0);
  const privateReports=db.prepare('SELECT version_id,segment_key,status FROM study_reports').all();
  assert.equal(privateReports.length,6);
  await writeFile(join(out,'world-passages.json'),JSON.stringify({development:true,revision:pureLandRevision,cases,withdrawn:key,historical:ranges.trees[0],wrongObservationBinding:'unavailable',peerWithdrawn:ranges.lotuses[1],privateReports},null,2)+'\n');
}finally{await browser.close();db.close();}
