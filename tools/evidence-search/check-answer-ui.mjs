// Local browser and model adapter only. No external provider, C1 bytes or production account.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fixture} from '../../apps/web/test/evidence-search-synthetic-fixture.mjs';
import {createAnswerBudget} from '../../apps/web/src/evidence-search/answer-budget.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';

const out=process.argv[2];if(!out)throw Error('Usage: node check-answer-ui.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const db=new DatabaseSync(':memory:'),budget=createAnswerBudget({db,tenantId:'test',maxCalls:50});
const f=await fixture({budget,answerCacheTTL:0}),app=createEvidenceSearchHandler({service:f.service,enabled:true,
  citationLocations:sqliteCitationLocations(db),scopeLabel:'本机合成资料，单独授权开发检索与问答。'});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
  const page=await browser.newPage(),origin='https://dharmagate.us',requests=[];
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),headers=await req.allHeaders();
    assert.equal(u.origin,origin);
    if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const res=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}));
    if(res)return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    return route.fulfill(u.pathname===SITE_NAV_STYLE_PATH?{contentType:'text/css',body:SITE_NAV_CSS}:{status:404,body:''});
  });
  async function ask(question){
    await page.goto(origin+'/resources/search');
    await page.locator('#external-answer input[name=question]').fill(question);
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/evidence-search/answer');
    await page.getByRole('button',{name:'查证回答'}).click();
    const res=await response,data=await res.json();
    await page.waitForFunction(()=>!document.querySelector('#external-answer button').disabled);
    requests.push({question,status:res.status(),kind:data.kind??null,error:data.error??null,modelVersion:data.modelVersion??null,indexVersion:data.indexVersion??null});
    return data;
  }
  f.state.draft={claims:[{text:'《虚构测试经》第九百页说：虚构句。',evidence:[{id:'E1',quote:'每天阅读'}]}]};
  const a=await ask('每天阅读');
  assert.equal(a.kind,'evidence-draft');
  const shown=await page.locator('#answer-claims').innerText();
  for(const label of ['来源引文','证据范围内的解释','阅读建议',a.modelVersion,a.indexVersion])assert.ok(shown.includes(label));
  assert.doesNotMatch(JSON.stringify(a),/虚构测试经|第九百页/);
  assert.equal(await page.locator('#answer-claims blockquote').innerText(),'每天阅读');
  const usage=budget.usage(f.state.actor,a.taskId);
  assert.equal(usage.attempts[0].modelVersion,a.modelVersion);
  assert.equal(usage.attempts[0].indexVersion,a.indexVersion);
  await page.screenshot({path:join(out,'grounded.png'),fullPage:true});
  await page.getByText('回到引用片段').click();
  assert.match(await page.locator('blockquote').innerText(),/每天阅读/);
  f.state.draft={claims:[{text:'unsupported',evidence:[{id:'E1',quote:'不存在的经文和页码'}]}]};
  const bad=await ask('每天阅读');
  assert.equal(bad.error,'MODEL_CITATION_INVALID');
  assert.match(await page.locator('#answer-status').innerText(),/不提供回答/);
  assert.equal(await page.locator('#answer-claims blockquote').count(),0);
  f.state.draft={status:'insufficient',claims:[]};
  const narrowed=await ask('每天阅读');
  assert.equal(narrowed.kind,'no-evidence');
  assert.equal(narrowed.modelVersion,'synthetic-model-v1');
  assert.equal(await page.locator('#answer-claims blockquote').count(),0);
  const before=f.state.modelCalls;
  for(const doc of f.sources.values())doc.rights.rag=false;
  const none=await ask('每天阅读');
  assert.equal(none.kind,'no-evidence');assert.equal(f.state.modelCalls,before);
  assert.match(await page.locator('#answer-claims').innerText(),/模型：未调用/);
  await page.screenshot({path:join(out,'no-evidence.png'),fullPage:true});
  await writeFile(join(out,'answers.json'),JSON.stringify({synthetic:true,externalModel:false,requests,
    pinnedSourceOpened:true,receipt:usage.attempts[0],noRagGrantModelCalls:f.state.modelCalls-before},null,2)+'\n');
}finally{await browser.close();db.close();}
