// Run against the local, credential-bound homepage and the project-owned art.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const root=await mkdtemp(join(tmpdir(),'dg-account-brand-')),keys=join(root,'credentials');
let host,browser;
try{
 await provisionDevelopmentAccounts(keys);
 const credentialFile=join(keys,'bindings.json');
 host=await startStewardPreview({credentialFile,brandEntry:true});
 const {chromium}=createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 const results=[];
 for(const [width,height,lang] of [[320,700,'zh'],[1024,768,'en']]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width===320});
  const page=await context.newPage();
  const url=host.origin+'/?lang='+lang;
  const home=await page.goto(url);
  assert.equal(home.headers()['cache-control'],'no-store');
  const nav=page.locator('nav[data-dg-brand-entry]');
  assert.equal(await nav.count(),1);
  const names=lang==='en'?['Explore the world','Visit the monasteries']:['进入世界','进入道场'];
  const paths=['/world','/monastery/earth'];
  for(let i=0;i<names.length;i++){
   await page.goto(url);
   const card=nav.getByRole('link',{name:new RegExp(names[i])});
   const image=card.locator('img');
   const size=await image.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]});
   assert.ok(size.every(n=>n>0));
   const bounds=await card.boundingBox();
   assert.ok(bounds.x>=0 && bounds.x+bounds.width<=width && bounds.y>=0 && bounds.y+bounds.height<height);
   for(let tab=0;tab<=i;tab++)await page.keyboard.press('Tab');
   assert.ok(await card.evaluate(a=>a.matches(':focus-visible')&&getComputedStyle(a).outlineStyle!=='none'));
   await page.keyboard.press('Enter');await page.waitForURL(u=>u.pathname===paths[i]&&u.searchParams.get('lang')===lang);
   await page.goBack();await nav.waitFor();
  }
  const signIn=lang==='en'?'Sign in':'登录';
  await page.getByRole('link',{name:signIn,exact:true}).click();
  await page.getByLabel(lang==='en'?'Account credential':'账户凭据').fill((await readFile(join(keys,'local-reviewer.key'),'utf8')).trim());
  await page.getByRole('button',{name:signIn,exact:true}).click();
  await page.getByRole('link',{name:lang==='en'?'Main site':'返回主站'}).click();
  assert.equal(await nav.getByRole('link').count(),2);
  if(process.argv[2]){
   await mkdir(process.argv[2],{recursive:true});
   await page.screenshot({path:join(process.argv[2],lang+'-'+width+'.png')});
  }
  const admin=page.getByRole('link',{name:lang==='en'?'Operations':'运营后台',exact:true});
  assert.equal(await admin.count(),1);await admin.click();
  assert.equal(new URL(page.url()).pathname,'/admin');
  results.push({width,height,lang,decodedCards:2,keyboardDestinations:paths,retainedReviewerRoute:'/admin'});
  await context.close();
 }
 await host.close();host=await startStewardPreview({credentialFile});
 const fallback=await(await fetch(host.origin+'/')).text();
 assert.ok(!fallback.includes('data-dg-brand-entry')&&fallback.includes('/zh/login'));
 console.log(JSON.stringify({views:results,disabledFallback:true,credentials:'local-development'}));
}finally{await browser?.close();await host?.close();await rm(root,{recursive:true,force:true});}
