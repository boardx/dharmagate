// Walk the actual loopback HTTP application. No mocked destinations or browser routing.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const [studyTranslationFile,studyMullerFile,output]=process.argv.slice(2);
assert.ok(output,'Supply MN10 JSON, registered Müller text and an output JSON path.');
const dir=await mkdtemp(join(tmpdir(),'credential-earth-'));
let host,browser;
try{
  const keys=join(dir,'keys');await provisionDevelopmentAccounts(keys);
  host=await startStewardPreview({credentialFile:join(keys,'bindings.json'),database:join(dir,'state.sqlite'),studyMullerFile,studyTranslationFile});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const cases=[];
  for(const [lang,subject] of [['zh','local-demo'],['en','local-reviewer']]){
    const context=await browser.newContext({viewport:{width:lang==='zh'?390:1024,height:800},hasTouch:lang==='zh'});
    const page=await context.newPage(),path=()=>new URL(page.url()).pathname,requests=[];
    page.on('response',response=>{
      if(response.request().isNavigationRequest()){
        const url=new URL(response.url());assert.equal(url.origin,host.origin);
        requests.push({route:url.pathname+url.search,status:response.status()});
      }
    });
    await page.goto(host.origin+'/?lang='+lang);
    await page.locator('a[href="/'+lang+'/login"]').click();
    await page.locator('input[name=credential]').fill((await readFile(join(keys,subject+'.key'),'utf8')).trim());
    await page.getByRole('button').click();
    await page.getByRole('link',{name:lang==='en'?'Main site':'返回主站'}).click();
    assert.equal(new URL(page.url()).searchParams.get('lang')||'zh',lang);
    await page.locator('a[href="/institutions/submit"]').waitFor();
    await page.locator('a[href="/zh/library"]').click();
    await page.locator('a[href="/canon/originals"]').first().click();
    const books=await page.locator('.book-card h2').allTextContents();
    assert.deepEqual(books,['勝鬘經義疏','顯戒論']);
    await page.goBack();assert.equal(path(),'/zh/library');
    await page.goBack();assert.equal(path(),'/');
    await page.locator('[data-monastery-entry]').click();
    await page.locator('#DG-23 [data-site-primary]').click();
    await page.locator('nav a[href*="#DG-23"]').first().click();
    assert.equal(new URL(page.url()).hash,'#DG-23');
    await page.locator('[data-main-site]').click();
    await page.locator('[data-world-entry]').click();
    await page.locator('[data-world-chapters]').click();
    await page.locator('#pure-land a').click();
    await page.locator('#trees').click();
    const passage=await page.locator('blockquote[lang=lzh]').innerText();
    assert.match(await page.locator('main').innerText(),/T12n0366 · 0346c14–15/);
    await page.locator('[data-return]').click();assert.equal(new URL(page.url()).hash,'#trees');
    await page.locator('[data-return]').click();assert.equal(new URL(page.url()).hash,'#pure-land');
    await page.locator('[data-main-return]').click();
    assert.equal(new URL(page.url()).searchParams.get('lang'),lang);
    await page.locator('a[href="/institutions/submit"]').waitFor();
    await page.locator('a[href="/zh/library"]').click();
    await page.getByText('我的私人书签、笔记与阅读位置').click();
    await page.getByText('尚无私人书签、笔记或阅读位置。').waitFor();
    assert.ok(requests.every(row=>row.status<400));
    cases.push({lang,developmentAccount:subject,books,site:'DG-23',passage,reference:'T12n0366 0346c14–15',sessionRecoveredInStudy:true,requests});
    await context.close();
  }
  await writeFile(output,JSON.stringify({scope:'credential-bound loopback development host; catalogue metadata only',cases},null,2)+'\n');
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
