import {localNativeReader} from './local-native-reader.mjs';
// Offline noncommercial source-reader exercise with an explicit, pinned publisher file.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {localCanonFixture} from './local-canon-fixture.mjs';
import {createCanonSearchRuntime} from '../../apps/web/src/evidence-search/r2-runtime.mjs';

const [source,out]=process.argv.slice(2);
if(!source||!out)throw Error('Usage: node check-real-reader-notes.mjs T08n0251.xml OUTPUT');
const f=await localCanonFixture(source),{commit}=f.doc,native=localNativeReader(f);
const app=createCanonSearchRuntime({edition:f.edition,approvalKey:f.approvalKey,verifyLegacyCatalogue:async()=> 'local-noncommercial-catalogue',
  currentWorker:{async fetch(request){return await native.fetch(request)||new Response(null,{status:404});}}});
const origin='https://dharmagate.us',requests=[];
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(out,{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());assert.equal(url.origin,origin);requests.push(url.pathname);
  const headers=await req.allHeaders();if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
  const response=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}),{CANON_STORAGE:f.bucket});
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 await page.goto(origin+'/resources/search/original/en');
 await page.locator('#phrase').fill('玄奘');await page.locator('#lookup button').click();await page.locator('#hits button').first().click();
 await page.locator('#answer-scope summary').click();
 assert.match(await page.locator('#answer-scope p').innerText(),/outside the scope of AI answers and machine translation/);
 await page.locator('#native-reader').click();
 const line=f.doc.lines.find(l=>l.locator==='0848c05');
 await page.waitForFunction(id=>document.activeElement?.id===id,line.id);
 assert.match(await page.locator('#line-notes-title').innerText(),/0848c05.*（6）/);
 await page.locator('#line-notes-title').click();
 const box=page.locator('#line-notes-body');
 assert.ok((await box.innerText()).includes('唐【大】，〔－〕【宋】'));
 assert.equal(await box.getByText('版本異文 · 原始 XML',{exact:true}).count(),2);
 assert.ok(!(await box.innerText()).includes('Prajñāpāramitā'));
 assert.ok(!(await page.locator('[id="'+line.id+'"]').innerText()).includes('【宋】'));
 await page.locator('#line-notes').scrollIntoViewIfNeeded();await page.screenshot({path:join(out,'publisher-notes.png')});
 for (const [locator,count] of [['0848c08',0],['0848c03',1]]){
   await page.locator('[id="'+f.id+':'+locator+'"] a').click();
   await page.waitForFunction(([loc,n])=>document.getElementById('line-notes-title').textContent.includes(loc)&&document.getElementById('line-notes-title').textContent.endsWith('（'+n+'）'),[locator,count]);
   await page.locator('#line-notes-title').click();
   const contents=await box.innerText();
   if(count===0)assert.match(contents,/未標出直接繫於此行/);else assert.match(contents,/Prajñāpāramitā/);
   assert.ok(!contents.includes('唐【大】'));
 }
 await page.goBack();
 await page.waitForFunction(()=>document.getElementById('line-notes-title').textContent.includes('0848c08'));
 assert.equal(requests.filter(p=>p==='/api/evidence-search/answer').length,0);
 const report={sourceReader:'verified-original-xml',localNonCommercial:true,edition:f.id,commit,rawSha256:f.edition.sourceSha256,
  checked:{sourceLine:line.id,directNotes:{'0848c05':6,'0848c08':0,'0848c03':1},separateApparatusXML:2,hashBack:true,modelRequests:0,rawTextUnchanged:true}};
 await writeFile(join(out,'real-reader.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await browser.close();}
