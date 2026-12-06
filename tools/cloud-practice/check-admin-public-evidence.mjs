import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {startStewardPreview} from './steward-preview.mjs';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';

const dir=await mkdtemp(join(tmpdir(),'ops-public-')),keys=join(dir,'keys'),database=join(dir,'state.db');
let browser,host,db;
try{
  await provisionDevelopmentAccounts(keys);
  host=await startStewardPreview({database,credentialFile:join(keys,'bindings.json')});
  db=new DatabaseSync(database,{readOnly:true});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const reviewer=await browser.newPage(),member=await browser.newPage();
  const open=async(page,subject)=>{
    await page.goto(host.origin+'/zh/login');
    await page.getByLabel('账户凭据').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button',{name:'登录',exact:true}).click();
    await page.getByText('已登录。',{exact:false}).waitFor();
  };
  await open(reviewer,'local-reviewer');
  await reviewer.getByRole('link',{name:'进入运营后台'}).click();
  const nav=reviewer.getByRole('navigation',{name:'运营模块'});
  const modules=await nav.getByRole('link').evaluateAll(links=>links.map(link=>link.pathname));
  await reviewer.locator('details summary').click();
  const [version,locator,proof,proofLocator]=await reviewer.locator('details dd code').allTextContents();
  const issue=reviewer.locator('#submit-task');
  for(const [name,value] of Object.entries({title:'核对《念处经》定位',description:'请复核固定译本的段落定位。',versionId:version,locator:'unknown segment'}))
    await issue.locator('[name='+name+']').fill(value);
  const submit=async(page,form)=>{const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/operations/tasks'&&r.request().method()==='POST');await form.locator('button').click();return (await pending).status();};
  assert.equal(await submit(reviewer,issue),409);await issue.locator('[name=locator]').fill(locator);
  assert.equal(await submit(reviewer,issue),201);
  await open(member,'local-demo');assert.equal((await member.goto(host.origin+'/admin')).status(),403);
  await member.goto(host.origin+'/institutions/submit');
  const form=member.locator('#institution-form');
  for(const [name,value] of Object.entries({name:'本地开发资料登记',title:'Bilara 译本许可复核',description:'引用公开登记的 CC0 声明。',assetId:'bilara-mn10',versionId:proof,locator:proofLocator,agreement:'复核上游公开说明。',reviewOn:'2030-03-01'}))
    await form.locator('[name='+name+']').fill(value);
  assert.equal(await submit(member,form),201);
  await member.getByText('已提交审核，任务编号',{exact:false}).waitFor();
  await reviewer.reload();
  await reviewer.getByRole('heading',{name:'Bilara 译本许可复核'}).waitFor();
  const rows=db.prepare('SELECT owner, json_extract(payload,\'$.evidence.contentSha256\') AS digest FROM dg_ops_tasks ORDER BY owner').all();
  assert.equal(rows.length,2);assert.equal(new Set(rows.map(row=>row.digest)).size,2);
  console.log(JSON.stringify({modules,unknownLocator:409,issueSubmitted:201,metadataIntakeSubmitted:201,memberAdmin:403,rows,externalPublication:false}));
}finally{await browser?.close();db?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
