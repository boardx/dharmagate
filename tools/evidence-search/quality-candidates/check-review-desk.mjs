import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startStewardPreview} from '../../cloud-practice/steward-preview.mjs';
import {provisionDevelopmentAccounts} from '../../accounts/steward-development-credentials.mjs';
import {reviewPath} from './review-desk.mjs';

const [original,out]=process.argv.slice(2);
assert.ok(original&&out,'Supply the unannotated R109 batch and a report destination');
const root=await mkdtemp(join(tmpdir(),'dg021-review-')),keys=join(root,'keys');
let host,browser;
try{
  await provisionDevelopmentAccounts(keys);
  const settings={credentialFile:join(keys,'bindings.json'),database:join(root,'review.db'),
    answerReviews:{file:original,reviewers:['local-reviewer'],preparers:['local-demo']}};
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  async function restart(){
    await host?.close();host=undefined;
    host=await startStewardPreview(settings);
  }
  async function login(subject){
    const ctx=await browser.newContext(),page=await ctx.newPage();
    await page.goto(host.origin+'/');
    await page.getByRole('link',{name:'登录',exact:true}).click();
    await page.getByLabel('账户凭据').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'登录',exact:true}).click();
    await page.getByText('返回主站').click();return page;
  }
  async function report(page){
    const r=await page.request.get(host.origin+reviewPath+'?report');
    assert.equal(r.status(),200);return r.json();
  }
  await restart();
  const anonymous=await browser.newPage();
  assert.equal((await anonymous.request.get(host.origin+reviewPath+'?case=F01')).status(),401);
  const member=await login('local-demo');
  assert.equal(await member.locator('a[href="'+reviewPath+'"]').count(),0);
  assert.equal((await member.request.get(host.origin+reviewPath+'?report')).status(),403);
  const reviewer=await login('local-reviewer');
  await reviewer.getByRole('link',{name:'回答与引文审阅'}).click();
  await reviewer.getByRole('button',{name:'领取下一道未审题'}).click();
  assert.match(reviewer.url(),/case=F01$/);
  await reviewer.getByRole('heading',{name:'候选资料与权限探针'}).waitFor();
  const actual=await report(reviewer);assert.equal(actual.total,100);assert.equal(actual.reviewed,0);
  // Only this separate, explicitly synthetic QA batch gets automated annotations.
  const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const sample={id:'TEST',question:'开发测试样本',answer:{kind:'no-evidence'},sourceMaterials:[],privateProbe:null};
  const file=join(root,'fixture.json');
  await writeFile(file,JSON.stringify({suitePin:sha('synthetic controls'),review:[{...sample,sampleSha256:sha(sample),review:{reviewer:null}}]}));
  settings.answerReviews.file=file;await restart();
  let owner=await login('local-reviewer');
  await owner.getByRole('link',{name:'回答与引文审阅'}).click();
  await owner.getByRole('button',{name:'领取下一道未审题'}).click();
  assert.match(owner.url(),/case=TEST$/);
  await restart();
  const resumed=await login('local-reviewer');
  await resumed.getByRole('link',{name:'回答与引文审阅'}).click();
  await resumed.getByRole('link',{name:'继续已领取的题目 TEST'}).click();
  owner=resumed;
  const stale=await owner.context().newPage();await stale.goto(owner.url());
  async function fill(page,reason,issue='no'){
    await page.getByLabel('引文支持程度').selectOption('no-claim');
    await page.getByLabel('发现出处虚构或隐私泄漏').selectOption(issue);
    await page.getByLabel('判断依据').fill(reason);
    await page.getByLabel('本人独立于编题与样本准备').check();
  }
  await fill(stale,'合成并发控制');
  await fill(owner,'自动回放，仅针对合成样本','both');
  const saved=owner.waitForResponse(r=>r.request().method()==='POST');
  await owner.getByRole('button').click();
  assert.equal((await saved).status(),303);
  await owner.getByText(/第 1 版.*发现出处虚构或隐私泄漏（阻塞）.*自动回放/).waitFor();
  const list=await owner.context().newPage();await list.goto(host.origin+reviewPath);
  assert.equal(await list.getByRole('link',{name:'TEST · 待处理阻塞项'}).count(),1);
  assert.equal((await report(owner)).issues[0].blocking,true);
  assert.equal((await report(owner)).issues[0].issueKind,'both');
  await list.getByRole('button',{name:'领取下一道未审题'}).click();
  await list.getByText('当前没有可领取的未审题目。').waitFor();
  await list.goto(host.origin+reviewPath);
  const conflict=stale.waitForResponse(r=>r.request().method()==='POST');
  await stale.getByRole('button').click();assert.equal((await conflict).status(),409);
  await fill(owner,'合成修订回放');await owner.getByRole('button').click();
  await owner.getByText(/第 2 版.*未报告出处虚构或隐私泄漏.*合成修订回放/).waitFor();
  await list.reload();
  assert.equal(await list.getByRole('link',{name:'TEST · 待处理阻塞项'}).count(),0);
  await list.getByText('当前阻塞项 0').waitFor();
  host.setReviewAccess('local-reviewer',false);
  assert.equal((await owner.request.get(host.origin+reviewPath+'?report')).status(),403);
  host.setReviewAccess('local-reviewer',true);
  await restart();
  const fresh=await login('local-reviewer'),result=await report(fresh);
  await fresh.goto(host.origin+reviewPath+'?case=TEST');
  const historyText=await fresh.locator('main').innerText();
  assert.match(historyText,/第 1 版.*发现出处虚构或隐私泄漏（阻塞）/);
  assert.match(historyText,/第 2 版.*未报告出处虚构或隐私泄漏/);
  assert.equal(result.issues.length,0);
  assert.equal(result.reviewed,1);assert.deepEqual(result.attestedReviewers,['local-reviewer']);
  settings.answerReviews.preparers=['local-reviewer'];await restart();
  const preparer=await login('local-reviewer');
  assert.equal((await preparer.request.get(host.origin+reviewPath)).status(),403);
  await writeFile(out,JSON.stringify({originalBatch:{suite:actual.suitePin,total:actual.total,reviewed:actual.reviewed},
    syntheticControl:{blockingIssueKind:'both',claimSurvivedRestart:true,completedCaseSkipped:true,storedHistoryRevisions:2,priorRevisionBlocking:true,currentRevisionBlocking:false,reviewedAfterRestart:1,staleWrite:409,anonymousRead:401,
    ordinaryAccountRead:403,revokedReviewerRead:403,assignedReviewerAlsoPreparer:403},
    humanReviewCompleted:false,externalCalls:0},null,2)+'\n');
}finally{await browser?.close();await host?.close();await rm(root,{recursive:true,force:true});}
