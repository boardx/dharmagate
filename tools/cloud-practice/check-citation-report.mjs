import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,copyFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {mullerEdition} from '../../apps/web/src/evidence-search/dhammapada-answer.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const [original]=process.argv.slice(2);
if(!original)throw Error('Provide the registered Müller original');
const dir=await mkdtemp(join(tmpdir(),'citation-report-')),keys=join(dir,'keys'),input=join(dir,'edition.txt');
let host,browser;
try{
  await copyFile(original,input);await provisionDevelopmentAccounts(keys);
  const quoteGrantFile=join(dir,'grant.json');
  const grant={editionId:mullerEdition.id,sourceCommit:mullerEdition.commit,sourceSha256:mullerEdition.sha256,
    proofSha256:mullerEdition.rightsExcerptSha256,scope:'US-public-domain-unbranded-text',revision:'dev-us-public-domain-muller-v1',
    status:'active',display:true,search:true,rag:true};
  await writeFile(quoteGrantFile,JSON.stringify(grant));
  host=await startStewardPreview({database:join(dir,'study.sqlite'),credentialFile:join(keys,'bindings.json'),
    studyTranslationFile:new URL('baselines/development-r105/DG-024/mn10_translation-en-sujato.json',import.meta.url),studyMullerFile:input,studyQuoteGrantFile:quoteGrantFile});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  async function signedIn(id){
    const page=await browser.newPage();await page.goto(host.origin+'/zh/login');
    await page.getByLabel('账户凭据').fill((await readFile(join(keys,id+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByText('已登录。',{exact:false}).waitFor();
    return page;
  }
  const owner=await signedIn('local-demo'),staff=await signedIn('local-reviewer');
  const oldLinks=[];
  for(const [hub,destination] of [['/zh/library','/films'],['/zh/library','/videos'],['/zh/library','/canon/originals'],
                                  ['/zh/practice','/practice/timer'],['/zh/practice','/practice/history']]){
    await owner.goto(host.origin+hub);
    await Promise.all([owner.waitForURL(host.origin+destination),owner.locator('a[href="'+destination+'"]').first().click()]);
    const heading=await owner.locator('h1').first().innerText();
    const head=await owner.request.head(owner.url());
    assert.equal(head.status(),200);assert.ok(heading.trim());
    await owner.goBack();assert.equal(new URL(owner.url()).pathname,hub);
    oldLinks.push({hub,destination,heading,status:head.status(),back:hub});
  }
  await owner.goto(host.origin+'/');await owner.getByRole('link',{name:'原文检索'}).click();
  await owner.locator('#query').fill("purify one's mind");await owner.locator('#search-submit').click();
  await owner.locator('.result').filter({hasText:'法句 · 183'}).waitFor();
  const question="哪一偈含有「purify one's mind」？";
  async function ask(page=owner,asked=question){
    await page.locator('#external-answer input[name=question]').fill(asked);
    const pending=page.waitForResponse(r=>r.url().endsWith('/api/evidence-search/answer'));
    await page.getByRole('button',{name:'查证回答'}).click();return (await pending).json();
  }
  const checkedLocations=[];
  for(const [asked,kind] of [
    ["第184偈是否有「purify one's mind」？",'no-evidence'],
    ["Does printed page 999 contain “purify one's mind”?","no-evidence"],
    ["第183偈是否有「purify one's mind」？",'verified-excerpts']
  ]){
    const response=await ask(owner,asked);
    assert.equal(response.kind,kind);
    const segments=response.citations.map(c=>c.segmentId);
    assert.deepEqual(segments,kind==='no-evidence'?[]:['dhp183']);
    checkedLocations.push({question:asked,kind,segments,indexVersion:response.indexVersion,modelVersion:response.modelVersion});
  }
  const answer=await ask();assert.equal(answer.kind,'verified-excerpts');assert.equal(answer.modelVersion,null);
  assert.equal(answer.claims[0].evidence[0].citation.segmentId,'dhp183');
  await owner.getByText('回到引用片段').click();
  const cited=owner.url();await owner.getByText('阅读该版本片段').click();
  const reader=owner.url();await owner.locator('#dhp183').waitFor();
  await owner.getByRole('link',{name:'收藏到私人书房'}).click();
  await owner.waitForFunction(()=>document.querySelector('#bookmarked').checked);
  await owner.locator('#save').click();await owner.getByText(/服务器已返回保存回执/).waitFor();
  await owner.goto(reader);await owner.getByRole('link',{name:'报告此处的问题'}).click();
  await owner.waitForFunction(()=>document.querySelector('#segment').value==='dhp183');
  const reportURL=owner.url(),complaint='开发核对：请复核该固定转录的标点。';
  await owner.locator('#complaint').fill(complaint);await owner.locator('#report-submit').click();
  await owner.getByText(/报告已私存/).waitFor();
  await staff.goto(host.origin+'/study');await staff.getByText('进入资料纠错审核').click();
  await staff.getByText(/没有待处理|没有待审|当前无|暂无/).first().waitFor();
  assert.equal(await staff.getByText(complaint,{exact:true}).count(),0);
  await owner.locator('#refresh').click();await owner.getByRole('button',{name:/将此报告原文送交/}).click();
  await owner.getByText(/已送审/).first().waitFor();
  await staff.reload();await staff.getByRole('button',{name:'受理',exact:true}).click();
  await staff.getByLabel(/处理理由/).fill('样本未提供支持改动的依据。');
  await staff.getByRole('button',{name:'审核后不更改'}).click();await staff.getByText('处理已保存。').waitFor();
  await owner.locator('#refresh').click();await owner.getByText(/审核后不更改/).first().waitFor();
  await owner.getByText('处理理由：样本未提供支持改动的依据。',{exact:true}).waitFor();
  const reportedVersion=await owner.locator('#version').inputValue();
  await owner.goto(host.origin+'/resources/search');
  await staff.goto(host.origin+'/resources/search');
  const separate=await ask(staff);assert.equal(separate.kind,'verified-excerpts');assert.equal(separate.cacheHit,false);
  const warm=await ask();assert.equal(warm.kind,'verified-excerpts');
  const hit=await ask();assert.equal(hit.cacheHit,true);assert.equal(hit.modelVersion,null);
  assert.deepEqual(hit.citations,answer.citations);assert.notEqual(hit.taskId,warm.taskId);
  const receipts=new DatabaseSync(join(dir,'study.sqlite'),{readOnly:true});
  try{
    const query=receipts.prepare('SELECT owner,payload FROM dev_muller_reading_receipts WHERE task=?');
    const cachedReceipt=query.get(hit.taskId),first=query.get(warm.taskId),other=query.get(separate.taskId);
    assert.equal(cachedReceipt.owner,first.owner);assert.notEqual(cachedReceipt.owner,other.owner);
    assert.deepEqual(JSON.parse(cachedReceipt.payload).references,JSON.parse(first.payload).references);
    assert.ok(!cachedReceipt.payload.includes("purify one's mind"));
  }finally{receipts.close();}
  await writeFile(quoteGrantFile,JSON.stringify({...grant,status:'withdrawn',revision:'withdrawn'}));
  assert.deepEqual(await readFile(input),await readFile(original));
  assert.equal((await owner.request.get(reader)).status(),404);
  const anonymous=await browser.newContext();
  try{
    const publicRead=await anonymous.request.get(reader);
    assert.ok([403,404].includes(publicRead.status()));assert.ok(!(await publicRead.text()).includes("purify one's mind"));
  }finally{await anonymous.close();}
  const obsolete=await owner.request.get(cited);assert.ok([404,410].includes(obsolete.status()));
  const blocked=await ask();assert.equal(blocked.kind,'no-evidence');assert.equal(blocked.cacheHit,false);
  assert.deepEqual(blocked.claims,[]);assert.deepEqual(blocked.citations,[]);
  const oldIndex=await owner.request.post(host.origin+'/api/evidence-search/search',{
    headers:{origin:host.origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1'},data:{query:"purify one's mind"}});
  assert.equal(oldIndex.status(),200);assert.deepEqual((await oldIndex.json()).items,[]);
  await owner.goto(reportURL);await owner.locator('#complaint').fill('second check');
  const result=owner.waitForResponse(r=>new URL(r.url()).pathname==='/api/study/reports'&&r.request().method()==='POST');
  await owner.locator('#report-submit').click();assert.equal((await result).status(),403);
  await owner.goto(host.origin+'/resources/search');
  const after=await ask();assert.equal(after.kind,'no-evidence');assert.deepEqual(after.citations,[]);
  await host.close();
  host=await startStewardPreview({database:join(dir,'study.sqlite'),credentialFile:join(keys,'bindings.json'),
    studyTranslationFile:new URL('baselines/development-r105/DG-024/mn10_translation-en-sujato.json',import.meta.url),studyMullerFile:input});
  const renewed=await signedIn('local-demo');
  assert.equal((await renewed.request.get(host.origin+new URL(reader).pathname+new URL(reader).search)).status(),404);
  console.log(JSON.stringify({checkedLocations,oldLinks,verifiedExcerptCacheHit:hit.cacheHit,otherAccountCacheHit:separate.cacheHit,separateOwnerReceipts:true,modelCacheUsed:false,staleAnswerCache:blocked.kind,staleIndexRows:0,grantOmittedAfterRestart:404,answer:answer.kind,modelCalls:0,sameQueryAfterWithdrawal:after.kind,unchangedOriginal:true,source:'Müller Dhammapada 183',version:reportedVersion,bookmarkSaved:true,
    originalRead:true,reportPrivateBeforeSharing:true,independentReview:'declined',staleReader:404,anonymousReadDenied:true,staleCitation:obsolete.status(),staleReport:403}));
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
