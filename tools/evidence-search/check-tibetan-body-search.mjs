import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {startTibetanDevelopment} from './tibetan-development-host.mjs';
import {marpaVersion,marpaRights,marpaFiles} from '../../apps/web/src/evidence-search/tibetan-marpa.mjs';
const [directory,out]=process.argv.slice(2);
const app=await startTibetanDevelopment(directory);
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage(),results=[];
 await page.goto(app.origin+'/resources/search');
 await page.getByRole('link',{name:'检索《玛尔巴传》藏文原文'}).click();
 for(const [query,gold,expectedMode] of [
   ['གསུང་གི་བདུད་རྩི',['002a-2'],'连续原句'],
   ['ཁོར་ཡུག',['002b-3'],'连续原句'],
   ['ཚིག་དོན',['002a-3'],'连续原句'],
   ['འཐུངས ཚིག',['002a-3'],'同语种关键词回退'],
   ['མར་པ',['002a-1'],'连续原句'],
   ['གསུང༌གི',['002a-2'],'连续原句'],
   ['གསུང གི',['002a-2'],'连续原句'],
   ['གསུངགི',[],'同语种关键词回退'],
   ['玛尔巴传',[],'同语种关键词回退'],
   ['藏文原文',[],'同语种关键词回退'],
   ['火星车',[],'同语种关键词回退'],
   ['ཨེ་མ་ཧོ',[],'同语种关键词回退']
 ]){
   await page.locator('input[name=q]').fill(query);
   const before=app.reads(),start=performance.now();
   const result=page.waitForResponse(r=>r.request().method()==='POST');
   await page.getByRole('button',{name:'检索藏文正文'}).click();
   const response=await result,bytes=(await response.body()).length;
   const cost={searchMs:performance.now()-start,grantReads:app.reads()-before,requestBodyBytes:Buffer.byteLength(response.request().postData()),responseBodyBytes:bytes,externalCalls:0,modelTokens:0,billedAmount:null};
   assert.equal(response.status(),200);
   const status=await page.getByRole('status').innerText();assert.ok(status.includes(expectedMode),status);
   const actual=await page.locator('article').evaluateAll(rows=>rows.map(r=>r.dataset.segment));
   results.push({query,gold,actual,mode:expectedMode,cost});
   if(!gold.length)assert.deepEqual(actual,[]);
   if(gold.length){assert.ok(actual.includes(gold[0]));const entry=page.locator('[data-segment="'+gold[0]+'"]');const quote=await entry.locator('blockquote').innerText();await entry.getByRole('link').click();assert.equal(await page.locator('#passage').innerText(),quote);assert.equal(await page.locator('#passage').getAttribute('lang'),'bo');await page.getByRole('link',{name:'继续藏文检索'}).click();}
 }
 const positive=results.filter(r=>r.gold.length),negative=results.filter(r=>!r.gold.length);
 app.permissions.get('marpa-002a').status='withdrawn';
 assert.equal((await fetch(app.origin+'/explore/research/tibetan-marpa/002a-3')).status,404);
 await page.locator('input[name=q]').fill('ཚིག་དོན');await page.getByRole('button',{name:'检索藏文正文'}).click();
 assert.equal(await page.locator('[data-segment^="002a"]').count(),0);
 const cost={};for(const key of ['grantReads','searchMs','requestBodyBytes','responseBodyBytes','externalCalls','modelTokens'])cost[key]=results.reduce((n,r)=>n+r.cost[key],0);
 await mkdir(out,{recursive:true});await writeFile(join(out,'bo-body.json'),JSON.stringify({language:'bo',sourceRevision:marpaVersion,rightsSha256:marpaRights,files:marpaFiles,scope:'8 Tibetan source-language passages selected from two transcript folios. Literal gold only, no expert relevance or translation equivalence.',quality:{positive:positive.length,negative:negative.length,macroRecallAt3:positive.reduce((n,r)=>n+r.gold.filter(s=>r.actual.includes(s)).length/r.gold.length,0)/positive.length,correctEmpty:negative.filter(r=>!r.actual.length).length,falsePositives:negative.filter(r=>r.actual.length),fallbacks:results.filter(r=>r.mode.includes('回退')).length},cost,results,withdrawal:'reader and search suppress withdrawn folio'},null,2));
}finally{await browser.close();await app.close();}
