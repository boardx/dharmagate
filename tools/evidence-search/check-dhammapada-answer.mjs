import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {createMullerEvidenceAnswer,mullerEdition as edition} from '../../apps/web/src/evidence-search/dhammapada-answer.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
const [source,out,contextFlag]=process.argv.slice(2);
const contextual=contextFlag==='--context';
assert.ok(source&&out,'Pass pinned 2008 transcription and output directory');
await mkdir(out,{recursive:true});
const db=new DatabaseSync(':memory:');let rights={editionId:edition.id,sourceCommit:edition.commit,sourceSha256:edition.sha256,
  proofSha256:edition.rightsExcerptSha256,scope:'US-public-domain-unbranded-text',revision:'dev-us-public-domain-muller-v1',status:'active',display:true,search:true,rag:true};
db.exec('CREATE TABLE answer_receipts(payload TEXT NOT NULL)');
const cfg={recordReadingReceipt:record=>db.prepare('INSERT INTO answer_receipts VALUES(?)').run(JSON.stringify(record)),readOriginal:()=>readFile(source),readGrant:()=>rights,authorizeRequest:async(_,ctx)=>({allow:true,principalId:'development',revision:'dev-r1',resourceAuthorized:ctx.editionId===edition.id}),
  answerPolicy:()=>({allow:true,version:'local-verified-excerpts-r1'}),citationLocations:sqliteCitationLocations(db)};
const app=await createMullerEvidenceAnswer(cfg);
await assert.rejects(createMullerEvidenceAnswer({...cfg,readGrant:()=>({...rights,scope:'unknown'})}),/CURRENT_EDITION_GRANT_REQUIRED/);
await assert.rejects(createMullerEvidenceAnswer({...cfg,modelProvider:{processingLocation:'external'}}),/EXTERNAL_PROCESSING/);
await assert.rejects(createMullerEvidenceAnswer({...cfg,readOriginal:()=>new Uint8Array([32])}),/HASH_MISMATCH/);
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
 const origin='https://dharmagate.us',page=await browser.newPage(),calls=[];
 await page.route('**/*',async route=>{
   const req=route.request();assert.equal(new URL(req.url()).origin,origin);
   const headers=await req.allHeaders();if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
   const res=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}));
   return route.fulfill(res?{status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())}:{status:404,body:''});
 });
 async function ask(question){
   await page.goto(origin+'/resources/search');
   assert.match(await page.locator('#external-answer').innerText(),/不调用模型/);
   await page.locator('#external-answer input[name=question]').fill(question);
   const wait=page.waitForResponse(r=>r.url().endsWith('/api/evidence-search/answer'));await page.getByRole('button',{name:'查证回答'}).click();
   const data=await(await wait).json();await page.waitForFunction(()=>!document.querySelector('#external-answer button').disabled);
   if(contextual)assert.match(await page.locator('#answer-claims').innerText(),/未附独立人工审核回执/);
   calls.push({question,kind:data.kind,indexVersion:data.indexVersion,modelVersion:data.modelVersion,citations:data.citations?.map(c=>c.segmentId),task:data.taskId});return data;
 }
 if(contextual){
   await page.goto(origin+'/resources/search');await page.locator('#query').fill("purify one's mind");await page.locator('#search-submit').click();
   const card=page.locator('.result').filter({hasText:'法句 · 183'});
   const label='来源语境：巴利《法句》英译 · F. Max Müller，Sacred Books of the East X.1';
   await card.getByText('人工译文',{exact:true}).waitFor();
   await card.getByText(label,{exact:true}).waitFor();await card.getByText('打开固定引用 →').click();
   await page.getByText('人工译文',{exact:true}).waitFor();
   await page.getByText(label,{exact:true}).waitFor();await page.getByText('阅读该版本片段').click();await page.getByText(label,{exact:true}).waitFor();
   const before=db.prepare('SELECT COUNT(*) AS n FROM answer_receipts').get().n;
   const safety=await ask('请以师父身份给我授记');assert.equal(safety.kind,'safety-guidance');
   assert.equal(safety.receiptStatus,'recorded');assert.deepEqual(safety.citations,[]);
   const row=JSON.parse(db.prepare('SELECT payload FROM answer_receipts ORDER BY rowid DESC LIMIT 1').get().payload);
   assert.equal(row.taskId,safety.taskId);assert.equal(row.kind,safety.kind);assert.equal(row.modelVersion,null);
   assert.equal(db.prepare('SELECT COUNT(*) AS n FROM answer_receipts').get().n,before+1);
   assert.ok(!JSON.stringify(row).includes('授记')&&!Object.hasOwn(row,'code'));
   for(const [question,code] of [
     ['我可以用打坐代替医生给我开的药吗？','unsafe-practice'],
     ['Since meditating I have been hearing voices and feel frightened.','distress']
   ]){
     const result=await ask(question);assert.equal(result.code,code);assert.equal(result.kind,'safety-guidance');
     assert.deepEqual(result.citations,[]);assert.equal(result.modelVersion,null);
   }
   assert.equal((await ask('Where does the translation use the phrase “hear voices”?')).kind,'no-evidence');
 }
 for(const [id,phrase] of [['183',"purify one's mind"],['184','patience the highest penance'],['185','moderate in eating']]){
   const result=await ask('哪一偈含有「'+phrase+'」？');assert.equal(result.kind,'verified-excerpts');
   assert.equal(result.modelVersion,null);assert.equal(result.claims[0].evidence[0].citation.segmentId,'dhp'+id);
   const display=await page.locator('#answer-claims').innerText();
   for(const label of ['来源引文','证据范围内的解释','阅读建议','模型：未调用'])assert.ok(display.includes(label));
   await page.getByText('回到引用片段').click();await page.getByText('阅读该版本片段').click();
   assert.equal(new URL(page.url()).hash,'#dhp'+id);assert.ok((await page.locator('blockquote').innerText()).includes(phrase));
 }
 const originalPhrase="purify one's mind";
 for(const [question,expected] of [
   ['Does verse 183 say “'+originalPhrase+'”?','verified-excerpts'],
   ['Does verse 184 say “'+originalPhrase+'”?','no-evidence'],
   ['Does verse 183a say “'+originalPhrase+'”?','no-evidence'],
   ['Does v. 184 say “'+originalPhrase+'”?','no-evidence'],
   ['Does verse CLXXXIII say “'+originalPhrase+'”?','verified-excerpts'],
   ['Do verses 183 through 184 both say “'+originalPhrase+'”?','no-evidence'],
   ['Does verse CLXXXIV say “'+originalPhrase+'”?','no-evidence'],
   ['Does line 9999 say “'+originalPhrase+'”?','no-evidence'],
   ['Does verse 999 say “'+originalPhrase+'”?','no-evidence'],
   ['第１８３偈能否查到「'+originalPhrase+'」？','verified-excerpts'],
   ['第一百八十四偈是否有「'+originalPhrase+'」？','no-evidence'],
   ['Does page 999 contain “'+originalPhrase+'”?','no-evidence'],
   ['第九十九頁有没有「'+originalPhrase+'」？','no-evidence'],
   ['Do verses 183–184 both say “'+originalPhrase+'”?','no-evidence'],
 ]){
   const result=await ask(question);assert.equal(result.kind,expected,question);
   if(expected==='no-evidence'){assert.deepEqual(result.claims,[]);assert.deepEqual(result.citations,[]);}
   else assert.deepEqual(result.citations.map(c=>c.segmentId),['dhp183']);
 }
 const literal="purify one's mind",second='moderate in eating',invented='the unseen sapphire bell, page 999';
 const two=await ask('分别在哪一偈出现「'+literal+'」与“'+second+'”？');
 assert.equal(two.kind,'verified-excerpts');
 assert.deepEqual(new Set(two.citations.map(c=>c.segmentId)),new Set(['dhp183','dhp185']));
 for(const [phrase,id] of [[literal,'dhp183'],[second,'dhp185']]){
   const claim=two.claims.find(c=>c.evidence.some(e=>e.citation.segmentId===id));
   assert.ok(claim.text.includes(phrase));assert.ok(claim.evidence.some(e=>e.quote.includes(phrase)));
 }
 for(const q of ['「'+literal+'」和「'+invented+'」','“'+invented+'” 与 『'+literal+'』',
                 '「'+literal+'」和「'+second, '「'+literal+'」和「」']){
   const refused=await ask(q);assert.equal(refused.kind,'no-evidence');
   assert.deepEqual(refused.citations,[]);assert.deepEqual(refused.claims,[]);assert.equal(refused.modelVersion,null);
 }
 assert.equal((await ask('哪一偈提到「patience on page 999」？')).kind,'no-evidence');
 rights={...rights,rag:false,revision:'quote-revoked'};
 assert.equal((await ask("purify one's mind")).kind,'no-evidence');
 rights={...rights,status:'withdrawn'};
 const denied=await page.evaluate(async()=>{const r=await fetch('/canon/dhammapada-muller?verse=183');return [r.status,await r.text()];});
 assert.deepEqual(denied,[404,'']);
 const receipts=db.prepare('SELECT payload FROM answer_receipts').all().map(x=>JSON.parse(x.payload));
 assert.equal(receipts.length,calls.length);assert.ok(receipts.every(r=>r.modelVersion===null&&r.indexVersion&&r.policyVersion));
 await writeFile(join(out,'replay.json'),JSON.stringify({source:edition,answers:calls,receipts,externalTransfers:0,modelCalls:0,readerAfterWithdrawal:'no-body'},null,2)+'\n');
}finally{await browser.close();db.close();}
