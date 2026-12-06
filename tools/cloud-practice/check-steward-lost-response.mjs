// Only the delivery of a completed POST's response is interrupted. All writes and reads use the original local host.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {ServerResponse} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';
const dir=await mkdtemp(join(tmpdir(),'steward-delivery-')),keys=join(dir,'keys'),database=join(dir,'site.sqlite');
let browser,host,db;
const writeHead=ServerResponse.prototype.writeHead;
try{
  await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database,{readOnly:true});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  async function device(subject){
    const page=await browser.newPage();
    await page.goto(host.origin+'/en/login');
    await page.getByLabel('Account credential').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'Sign in'}).click();await page.getByText('Signed in.',{exact:false}).waitFor();
    return page;
  }
  const first=await device('local-demo'),second=await device('local-second'),review=await device('local-reviewer');
  const site='DG-01',app='/monastery/earth/sites/'+site+'/steward?lang=en';
  const events=()=>db.prepare('SELECT count(*) AS n FROM dg_ops_events').get().n;
  await first.goto(host.origin+app);
  const statement='Private local plan to check the source history for this site.';
  await first.getByLabel('Application statement').fill(statement);
  const sent=[];
  first.on('request',request=>{
    if(request.method()==='POST'&&request.url()===host.origin+app)sent.push(request.postData());
  });
  let dropped=0,allowed=false,expectedEvents=1;
  ServerResponse.prototype.writeHead=function(status,...rest){
    if(!allowed && this.req.method==='POST' && this.req.url===app && status===303){
      assert.equal(events(),expectedEvents);
      dropped++;
      this.socket.destroy();
      return this;
    }
    return writeHead.call(this,status,...rest);
  };
  await first.waitForFunction(()=>!document.querySelector('main')?.hasAttribute('data-draft-key'));await first.getByRole('button',{name:'Submit application'}).click();
  await first.getByText('The submission result is unknown.',{exact:false}).waitFor();
  assert.equal(await first.getByLabel('Application statement').inputValue(),statement);
  assert.equal(await first.getByLabel('Application statement').isEditable(),false);
  await first.getByRole('link',{name:'Read current application status'}).waitFor();
  allowed=true;await first.getByRole('button',{name:'Retry the same submission'}).click();
  await first.getByText('Your application has been submitted and is awaiting review.',{exact:true}).waitFor();
  assert.ok(dropped);assert.equal(sent.length,2);assert.equal(sent[0],sent[1]);assert.equal(events(),1);
  await second.goto(host.origin+app);
  assert.equal(await second.getByLabel('Application statement').inputValue(),'');
  await second.getByLabel('Application statement').fill('A separate local plan to maintain independent site records.');
  const beforeDrop=dropped;
  allowed=false;expectedEvents=2;
  await second.getByRole('button',{name:'Submit application'}).click();
  await second.getByRole('link',{name:'Read current application status'}).waitFor();
  allowed=true;
  await second.getByRole('link',{name:'Read current application status'}).click();
  assert.ok(dropped>beforeDrop);
  await second.getByText('Your application has been submitted and is awaiting review.',{exact:true}).waitFor();
  const queue='/admin/stewards?site='+site+'&lang=en';
  await review.goto(host.origin+queue);
  const rows=review.locator('article[data-task]');await rows.nth(1).waitFor();assert.equal(await rows.count(),2);
  await rows.filter({hasText:statement}).getByRole('button',{name:'Approve',exact:true}).click();
  await review.getByRole('link',{name:'View the final decision'}).waitFor();
  await first.reload();await first.getByText('Your application has been approved.',{exact:true}).waitFor();
  await second.reload();await second.getByText('Your application has been submitted and is awaiting review.',{exact:true}).waitFor();
  assert.equal(db.prepare('SELECT count(*) AS n FROM dg_ops_tasks').get().n,2);assert.equal(events(),3);
  console.log(JSON.stringify({site,firstCommitStatus:303,responseDelivery:'socket closed after SQLite commit',secondRecoveredByReadingStatus:true,
    retriedIdenticalPayload:true,retryPreservedSingleEvent:true,applicants:2,queueBeforeDecision:2,first:'approved',second:'pending',historyEvents:events()}));
}finally{ServerResponse.prototype.writeHead=writeHead;await browser?.close();db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
