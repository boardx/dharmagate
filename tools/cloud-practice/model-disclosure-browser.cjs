// Chromium uses a real loopback HTTP origin, with a local stand-in for the external model.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const {fixture}=await import('../../apps/web/test/evidence-search-synthetic-fixture.mjs');
  const {createEvidenceSearchHandler}=await import('../../apps/web/src/evidence-search/http.mjs');
  const {createAnswerBudget}=await import('../../apps/web/src/evidence-search/answer-budget.mjs');
  const db=new (require('node:sqlite').DatabaseSync)(':memory:');
  const budget=createAnswerBudget({db,tenantId:'dev',maxCalls:10});
  let failNext=false;const inputs=[];
  const f=await fixture({budget,modelProvider:{recipient:'Local test of external model',processingLocation:'external',version:'synthetic-v1',
    async generate(data){inputs.push(data);if(failNext){failNext=false;throw Error('synthetic outage');}const e=data.evidence[0];return {claims:[{text:'Synthetic reply',evidence:[{id:e.id,quote:e.text.slice(0,4)}]}]};}},
    privacyAudit:{record(){}}});
  const service=createEvidenceSearchHandler({service:f.service,enabled:true}),origin='https://dharmagate.us';
  let local;
  const server=require('node:http').createServer(async(req,res)=>{
    try{
      if(req.headers.host!==new URL(local).host)throw Error('INVALID_LOCAL_HOST');
      const headers=new Headers(req.headers);
      if(headers.get('origin')===local)headers.set('origin',origin);
      const init={method:req.method,headers};
      if(req.method==='POST'){init.body=req;init.duplex='half';}
      const response=await service.fetch(new Request(new URL(req.url,origin),init));
      if(!response){res.writeHead(404);res.end();return;}
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
    }catch{res.writeHead(500);res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));local='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||
    (require('node:fs').existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  try{
    const page=await browser.newPage();page.setDefaultTimeout(6000);
    await page.addInitScript(()=>Object.defineProperty(window,'crypto',{value:undefined,configurable:true}));
    await page.route('**/*',r=>new URL(r.request().url()).origin===local?r.continue():r.abort());
    await page.goto(local+'/resources/search');
    const form=page.locator('#external-answer'),question=form.locator('[name=question]'),consent=form.locator('[name=consent]');
    assert(await form.getByText(/Local test of external model/).isVisible());
    await question.fill('每天阅读');await form.locator('button').click();assert.equal(inputs.length,0);
    await consent.check();await question.fill('每天阅读？');assert.equal(await consent.isChecked(),false);
    await question.fill('每天阅读');await consent.check();await form.locator('button').click();await page.locator('#answer-claims blockquote').first().waitFor();
    assert.equal(inputs.length,1);assert.equal(await consent.isChecked(),false);
    assert.deepEqual(Object.keys(inputs[0].evidence[0]).sort(),['id','text']);
    await page.getByText('查询本人任务用量').click();await page.getByRole('button',{name:'读取用量'}).click();
    await page.locator('#usage-result').getByText(/模型调用 1 次/).waitFor();
    await question.fill('每天阅读。');failNext=true;await consent.check();await form.locator('button').click();
    await page.locator('#answer-status').getByText(/本次模型调用失败/).waitFor();
    assert.equal(inputs.length,2);const task=await page.locator('#answer-usage input').inputValue();
    await consent.check();await form.locator('button').click();await page.locator('#answer-claims blockquote').first().waitFor();
    assert.equal(await page.locator('#answer-usage input').inputValue(),task);
    await page.getByRole('button',{name:'读取用量'}).click();await page.locator('#usage-result').getByText(/模型调用 2 次/).waitFor();
    await question.fill('每天阅读！');
    const failed=[];
    for(let attempt=1;attempt<=3;attempt++){
      failNext=true;await consent.check();
      const reply=page.waitForResponse(r=>r.url().endsWith('/api/evidence-search/answer'));
      await form.locator('button').click();
      const response=await reply,data=await response.json();
      assert.equal(data.error,'MODEL_UNAVAILABLE');
      if(attempt<3){
        assert.equal(data.retryAfter,attempt);assert.equal(response.headers()['retry-after'],String(attempt));
        await page.locator('#answer-status').getByText(new RegExp(attempt+' 秒后')).waitFor();
      }else{
        assert.equal(data.retryExhausted,true);assert.equal(response.headers()['retry-after'],undefined);
        await page.locator('#answer-status').getByText(/失败.*已到重试上限/).waitFor();
        assert.equal(await form.locator('button').isDisabled(),true);
      }
      failed.push({attempt,delay:data.retryAfter??null,exhausted:!!data.retryExhausted});
    }
    await page.getByRole('button',{name:'读取用量'}).click();await page.locator('#usage-result').getByText(/模型调用 3 次/).waitFor();
    await question.fill('每天阅读？');assert.equal(await form.locator('button').isEnabled(),true);
    console.log(JSON.stringify({attempts:failed,taskCalls:3,newQuestionEnabled:true}));
    console.log('Disclosure, measured receipts, model outage, bounded manual retry and two-attempt accounting passed.');
  }finally{await browser.close();await new Promise(r=>server.close(r));db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
