// Development-only replay of the main entrance with and without a bound reading source.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startStewardPreview} from './steward-preview.mjs';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';

const [studyTranslationFile,out]=process.argv.slice(2);
assert.ok(studyTranslationFile&&out,'Supply fixed Bilara MN10 file and output JSON path');
const dir=await mkdtemp(join(tmpdir(),'dg-portal-')),keys=join(dir,'credentials');
let host,browser;
try {
  await provisionDevelopmentAccounts(keys);
  const start=async study=>startStewardPreview({credentialFile:join(keys,'bindings.json'),studyTranslationFile:study});
  host=await start();
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const localOrigins=new Set();
  await page.route('**/*',route=>{
    const origin=new URL(route.request().url()).origin;
    if(origin!==host.origin)return route.abort();
    localOrigins.add(origin);
    return route.continue();
  });
  await page.goto(host.origin);
  await page.getByRole('link',{name:'念佛练习',exact:true}).click();
  await page.locator('a[href="/zh/practice"]:visible').first().click();
  await page.getByRole('link',{name:/打开播放器/}).click();
  const recordings=page.locator('main li a[href^="/practice/media/"]');
  const count=await recordings.count();assert.equal(count,6);
  await recordings.first().click();
  const src=await page.locator('audio#player').getAttribute('src');
  const bytes=await page.request.get(new URL(src,host.origin).href,{headers:{Range:'bytes=0-7'}});
  assert.equal(bytes.status(),206);assert.equal((await bytes.body()).length,8);
  await page.getByRole('link',{name:'返回声音体验'}).click();
  await page.locator('a[href="/zh/practice"]:visible').first().click();
  await page.getByRole('link',{name:/进入计时/}).click();
  await page.locator('#start').waitFor();
  await page.goto(host.origin);
  await page.getByRole('link',{name:'资料库',exact:true}).click();
  assert.equal(await page.locator('a[href="/study"],a[href="/resources/search"]').count(),0);
  await page.getByRole('link',{name:/打开原本影像/}).click();await page.locator('h1').waitFor();
  const publicOnly={};for(const path of ['/practice','/study','/resources/search']){
    publicOnly[path]=(await page.request.get(host.origin+path)).status();
  }
  assert.deepEqual(publicOnly,{'/practice':200,'/study':404,'/resources/search':404});
  await host.close();host=await start(studyTranslationFile);
  await page.goto(host.origin);
  await page.getByRole('link',{name:'资料库',exact:true}).click();
  await page.locator('a[href="/resources/search"]').first().click();
  await page.locator('#query').waitFor();
  await page.goto(host.origin+'/zh/practice');
  await page.locator('a[href="/study"]').first().click();
  await page.getByRole('heading',{name:'登录私人书房'}).waitFor();
  const popup=page.waitForEvent('popup');await page.getByText('打开登录').click();
  const auth=await popup;
  await auth.getByLabel('账户凭据').fill((await readFile(join(keys,'local-demo.key'),'utf8')).trim());
  await auth.getByRole('button',{name:'登录',exact:true}).click();
  await auth.getByText('已登录。',{exact:false}).waitFor();await auth.close();
  await page.getByText('登录后重新读取').click();
  await page.getByRole('link',{name:/打开固定版本/}).click();
  await page.locator('p').filter({hasText:'When standing'}).first().waitFor();
  await writeFile(out,JSON.stringify({scope:'local credential-bound development host, synthetic accounts, mobile Chromium viewport',
    width:390,height:844,hosts:localOrigins.size,publicOnly,recordings:count,rangeStatus:206,rangeBytes:8,
    combinedStudySearch:true,studyDestination: new URL(page.url()).pathname},null,2)+'\n');
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
