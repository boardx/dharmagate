import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createEvidenceSearch,createLexicalRepository,sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createCanonAlignment} from '../../apps/web/src/canon-alignment.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createCampusClues} from '../../apps/web/src/earth/campus-clues.mjs';
import {campusPath} from '../../apps/web/src/earth/nalanda-campus-model.mjs';

const out=process.argv[2];if(!out)throw Error('Usage: node check-scene-reading-return.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)('playwright'),origin='https://dharmagate.us',db=new DatabaseSync(':memory:');
const text='合成版本甲：纸签留在木架上。',segment='mn2:1.1',otherText='合成版本乙：木架上留有纸签。',hash=await sha256(text);
const ref={editionId:'dev-a',segmentId:segment,title:'开发用合成片段',text,language:'zh',collection:'local-dev',version:'v1',
  sourceSha256:hash,segmentSha256:hash,sourceCommit:'a'.repeat(40),locator:'合成页 1',sourceURL:'https://example.org/dev',
  readURL:'/canon/zh?unit=dev-a&page=1#'+segment,rights:{status:'active',revision:'dev',display:true,search:true}};
const service=createEvidenceSearch({enabled:true,authorizeRequest:async()=>({allow:true,principalId:'dev',revision:'1',resourceAuthorized:true}),
  repository:createLexicalRepository({records:[ref],revision:'1',readCurrent:async()=>structuredClone(ref)})});
const store=sqliteCitationLocations(db),search=createEvidenceSearchHandler({enabled:true,service,citationLocations:store});
const headers={origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-dg-evidence-request':'1'};
const hits=await (await search.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers,body:JSON.stringify({query:'纸签'})}))).json();
const key=hits.items[0].citationLocation.split('/').at(-1),stop='m9-court';
const study=createPrivateStudyApplication({enabled:true,db,tenantId:'dev',identity:createIdentityBoundary({
  readLegacySession:req=>req.headers.get('cookie')==='session=dev'?{user:{id:'fixture-reader'},expires:new Date(Date.now()+600000).toISOString()}:null,
  lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})
}),resolveCitation:({versionId,segmentKey})=>versionId===ref.editionId&&segmentKey===segment?{segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:hash}:null});
const compare=createCanonAlignment({db,books:[],editions:['dev-a','dev-b'].map(id=>({id,revision:'v1',workId:'fixture',label:id,institution:'合成馆',attribution:'自撰材料',licenseLabel:'仅供开发'})),
  authorizeEditor:()=>({allowed:true,action:'canon.align',subject:'local-editor',sessionRevision:'s1',expiresAt:Date.now()+600000}),
  resolveSegment:async({workId,editionId,editionRevision,segmentId})=>{
    const body=editionId==='dev-a'?text:otherText;
    return {workId,editionId,editionRevision,segmentId,display:true,compare:true,sha256:await sha256(body),readerPage:1,
      locator:'合成页 1',text:body,readURL:'/canon/zh?unit='+editionId+'&page=1#'+segmentId};
  }});
const row='local-pair';
const created=await compare(new Request(origin+'/canon/originals/compare/edit',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin'},body:new URLSearchParams({
  left:'dev-a',right:'dev-b',a:segment,b:'pair2',leftHash:hash,rightHash:await sha256(otherText),revision:'0',reason:'开发样本',action:'confirm',requestId:row})}));
assert.equal(created.status,303);
const campusClues=createCampusClues({store,service,bindings:[{stop,key,studyCorrection:true,comparison:{record:row,right:'dev-b'}}]});
const site=createMonasteryEntry({async fetch(req){return await search.fetch(req)||await compare(req)||await study.fetch(req)||new Response(null,{status:404});}},{enabled:true,campusClues});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const c=await browser.newContext(),page=await c.newPage();page.setDefaultTimeout(20000);
  await c.addCookies([{name:'session',value:'dev',url:origin}]);
  await c.route('**/*',async route=>{
    const r=route.request();assert.equal(new URL(r.url()).origin,origin);const h=await r.allHeaders();if(r.method()==='POST')h['sec-fetch-site']??='same-origin';
    const res=await site.fetch(new Request(r.url(),{method:r.method(),headers:h,body:r.postData()??undefined}),{});
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(origin+campusPath+'?lang=zh#stop-'+stop);
  await page.locator('#campus-start').click();
  const canvas=page.locator('#campus-canvas'),pose=()=>canvas.evaluate(c=>['x','z','yaw','pitch'].map(k=>Number(c.dataset[k])));
  const entry=await pose();await canvas.focus();await page.keyboard.down('e');
  await page.waitForFunction(yaw=>Math.abs(Number(document.getElementById('campus-canvas').dataset.yaw)-yaw)>.12,entry[2]);
  await page.keyboard.up('e');
  const before=await pose();assert.ok(before.every(Number.isFinite));
  await page.getByText('停点与出处线索图',{exact:true}).click();await page.getByRole('button',{name:'继续刚才的步行',exact:true}).waitFor();
  async function target(label){const popup=c.waitForEvent('page');await page.getByText(label,{exact:true}).click();const tab=await popup;await tab.waitForLoadState();return tab;}
  let tab=await target('打开此版本片段');await tab.getByText(text,{exact:true}).waitFor();await tab.close();
  tab=await target('对读此段');await tab.getByText(otherText,{exact:true}).waitFor();await tab.close();
  tab=await target('私下报告此段问题');await tab.waitForFunction(s=>document.querySelector('#segment')?.value===s,segment);
  assert.equal(await tab.locator('#version').inputValue(),ref.editionId);
  await tab.locator('#complaint').fill('仅供开发的私存报告');await tab.locator('#report-submit').click();await tab.getByText(/报告已私存/).waitFor();await tab.close();
  await page.getByRole('button',{name:'继续刚才的步行',exact:true}).click();await canvas.waitFor({state:'visible'});
  assert.deepEqual(await pose(),before);
  await writeFile(join(out,'scene-return.json'),JSON.stringify({source:'synthetic only',stop,entryPose:entry,positionBefore:before,positionAfter:await pose(),
    segment,comparisonRecord:row,report:db.prepare('SELECT status,version_id,segment_key FROM study_reports').get()},null,2)+'\n');
}finally{await browser.close();db.close();}
