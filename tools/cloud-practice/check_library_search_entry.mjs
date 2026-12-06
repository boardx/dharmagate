// Replay the credential-bound library in two isolated Chromium contexts. Use only registered local source files.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {copyFile,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';

const [registeredTranslation,studyMullerFile,output,priorRoot]=process.argv.slice(2);
assert.ok(output,'Supply the pinned MN10 translation, Müller original and output path');
const {startStewardPreview}=await import(priorRoot
  ?pathToFileURL(resolve(priorRoot,'tools/cloud-practice/steward-preview.mjs')).href:'./steward-preview.mjs');
const directory=await mkdtemp(join(tmpdir(),'dg-library-search-'));
const keys=join(directory,'keys'),credentialFile=join(keys,'bindings.json');
const studyTranslationFile=join(directory,'mn10.json');
let browser,host,plain,single;
try{
 await copyFile(registeredTranslation,studyTranslationFile);
 await provisionDevelopmentAccounts(keys,{withSecondApplicant:true});
 host=await startStewardPreview({credentialFile,studyTranslationFile,studyMullerFile});
 plain=await startStewardPreview({credentialFile});
 single=await startStewardPreview({credentialFile,studyTranslationFile});
 browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 const results={sessions:[],oldTargets:{}};
 const request=await browser.newContext();
 const libraryHref='/resources/search';
 assert.equal((await request.request.get(plain.origin+libraryHref)).status(),404);
 assert.equal((await (await request.request.get(plain.origin+'/zh/library')).text()).includes('href="'+libraryHref+'"'),false);
 for(const path of ['/','/#experience','/canon','/chatrooms','/en','/explore','/explore/research','/explore?kind=school','/whitepaper','/zh','/zh#agents','/zh/articles','/zh/login']){
   const response=await request.request.get(host.origin+path);
   const fragment=new URL(path,host.origin).hash.slice(1);
   const body=await response.text();
   results.oldTargets[path]={http:response.status(),finalPath:new URL(response.url()).pathname,
    available:response.ok()&&(!fragment||body.includes('id="'+fragment+'"'))};
 }
 results.installedDestinations={};
 for(const path of ['/films','/videos','/practice/sounds']){
   const response=await request.request.get(host.origin+path);
   assert.equal(response.status(),200,path);
   results.installedDestinations[path]=response.status();
 }
 await request.close();
 for(const [name,touch] of [['local-demo',false],['local-second',true]]){
   const ctx=await browser.newContext({viewport:{width:touch?390:1100,height:780},hasTouch:touch,isMobile:touch});
   const page=await ctx.newPage();
   const act=control=>touch?control.tap():control.press('Enter');
   await page.goto(host.origin+'/zh');
   await act(page.locator('a[href="/zh/login"]'));
   await page.locator('input[type=password]').fill((await readFile(join(keys,name+'.key'),'utf8')).trim());
   await act(page.locator('form button'));
   await act(page.getByRole('link',{name:'返回主站'}));
   await act(page.locator('a[href="/zh/library"]'));
   const entry=page.locator('main a[href="'+libraryHref+'"]');
   if(priorRoot){
     assert.equal((await ctx.request.get(host.origin+libraryHref)).status(),200);
     if(!await entry.count())results.blocker='Library lacks a link to its configured evidence search';
     else{
       await act(entry);
       await page.locator('#query').fill('mendicant');
       await act(page.locator('#search-submit'));
       await page.getByText(/没有找到当前可展示的匹配/).waitFor();
       const available=await ctx.request.get(host.origin+'/study/reading');
       assert.match(await available.text(),/when a mendicant is walking/);
       assert.equal((await ctx.request.get(single.origin+libraryHref)).status(),404);
       results.blocker='The installed MN10 reader works, but its segment is missing from library search';
     }
     await ctx.close();break;
   }
   await act(entry);
   await page.locator('#query').fill("purify one's mind");
   await act(page.locator('#search-submit'));
   const row=page.locator('.result').filter({hasText:'法句 · 183'});
   await row.waitFor();
   await act(page.locator('#search-filters summary'));
   const select=page.locator('#material-type');
   const labels=await select.locator('option').allTextContents();
   for(const label of ['经典原文','人工译文','讲解','研究资料','AI 导读'])assert.ok(labels.includes(label));
   await select.selectOption('research');await act(page.locator('#search-filters button[type=submit]'));
   await page.getByText(/没有找到当前可展示的匹配/).waitFor();
   assert.equal(await page.locator('.result').count(),0);
   await select.selectOption('canon');await act(page.locator('#search-filters button[type=submit]'));
   await page.getByText(/没有找到当前可展示的匹配/).waitFor();
   assert.equal(await page.locator('.result').count(),0);
   await select.selectOption('human-translation');await page.locator('#language').fill('en');
   await act(page.locator('#search-filters button[type=submit]'));await row.waitFor();
   await act(row.getByText('打开固定引用 →'));
   await act(page.getByText('阅读该版本片段'));
   const excerpt=await page.locator('#dhp183').innerText();
   assert.match(excerpt,/purify one's mind/i);
   assert.equal(new URL(page.url()).origin,host.origin);
   const mullerPath=new URL(page.url());
   async function findPostures(origin){
     await page.goto(origin+'/zh/library');
     await act(page.locator('main a[href="'+libraryHref+'"]'));
     await page.locator('#query').fill('when a mendicant is walking');
     await page.locator('#search-mode').selectOption('phrase');
     await act(page.locator('#search-submit'));
     const record=page.locator('.result').filter({hasText:'MN 10:6.1'});
     await record.getByText('人工译文',{exact:true}).waitFor();
     await act(record.getByText('打开固定引用 →'));
     await act(page.getByText('阅读该版本片段'));
     assert.match(await page.locator('#passage').innerText(),/I am walking/);
     return new URL(page.url()).pathname;
   }
   const postures=await findPostures(host.origin);
   await page.goto(single.origin+'/zh/login');
   await page.locator('input[type=password]').fill((await readFile(join(keys,name+'.key'),'utf8')).trim());
   await act(page.locator('form button'));
   await page.getByRole('link',{name:'返回主站'}).waitFor();
   assert.equal(await findPostures(single.origin),postures);
   if(touch){
     // Change only this replay's temporary source copy, after both authenticated readers used it.
     await writeFile(studyTranslationFile,'{}');
     assert.equal((await ctx.request.get(single.origin+postures)).status(),404);
     // Both local hosts use 127.0.0.1; the single-source login replaced the host-only cookie.
     await page.goto(host.origin+'/zh/login');
     await page.locator('input[type=password]').fill((await readFile(join(keys,name+'.key'),'utf8')).trim());
     await act(page.locator('form button'));await page.getByRole('link',{name:'返回主站'}).waitFor();
     await page.goto(host.origin+libraryHref);
     await page.locator('#query').fill('mendicant');await act(page.locator('#search-submit'));
     await page.getByText(/没有找到当前可展示的匹配/).waitFor();
     assert.equal(await page.locator('.result').count(),0);
     await page.locator('#query').fill("purify one's mind");await act(page.locator('#search-submit'));
     await row.waitFor();results.changedFile={reader:404,searchMatches:0,otherEditionReachable:true};
   }
   results.sessions.push({device:touch?'390px touch':'1100px keyboard',credentialLogin:true,
    fromLibrary:true,researchMatches:0,originalOnlyMatches:0,translationLanguage:'en',postures,singleSourcePostures:postures,verifiedVerse:'Dhammapada 183',materialLabels:labels,
    opened:mullerPath.pathname+mullerPath.search+mullerPath.hash});
   await ctx.close();
 }
 results.noSearchBinding={entry:false,target:404};
 await writeFile(output,JSON.stringify(results,null,2)+'\n');
 console.log(JSON.stringify(results));
}finally{
 await browser?.close();await plain?.close();await single?.close();await host?.close();await rm(directory,{recursive:true,force:true});
}
