import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {mullerEdition as pin} from '../../apps/web/src/evidence-search/dhammapada-answer.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createMullerStudyPortal} from '../../apps/web/src/evidence-search/dhammapada-study-portal.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
const [source,out]=process.argv.slice(2),temp=await mkdtemp(join(tmpdir(),'search-study-'));
const origin='https://dharmagate.us',note='本机测试私人笔记',tenantId='dev';
let grant={editionId:pin.id,sourceCommit:pin.commit,sourceSha256:pin.sha256,proofSha256:pin.rightsExcerptSha256,scope:'US-public-domain-unbranded-text',revision:'dev-1',status:'active',display:true,search:true,rag:false};
const identity=createIdentityBoundary({readLegacySession:req=>{
 const subject=({a:'ownerA',b:'ownerB'})[req.headers.get('cookie')?.split('=')[1]];
 return subject&&{user:{id:subject},expires:new Date(Date.now()+3600000).toISOString()};
},lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'})});
let app,db,publicBookmark=true;
async function mount(){
 db?.close();db=new DatabaseSync(join(temp,'dev.sqlite'));
 app=await createMullerStudyPortal({
   study:{enabled:true,identity,tenantId,db},
   allowPublicBookmark:({citation})=>publicBookmark&&grant.status==='active'&&citation.editionId===pin.id&&citation.sourceSha256===pin.sha256&&citation.sourceCommit===pin.commit,
   evidence:{readOriginal:()=>readFile(source),readGrant:()=>grant,citationLocations:sqliteCitationLocations(db),
     authorizeRequest:async(_,action)=>({allow:true,principalId:'local-public',revision:'local',resourceAuthorized:action.editionId===pin.id}),
     answerPolicy:()=>({allow:false,version:'no-model'}),recordReadingReceipt:()=>{}}
 });
}
await mount();
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'}),noteDestinations=new Set();
async function device(owner){
 const ctx=await browser.newContext();await ctx.addCookies([{name:'local',value:owner,url:origin}]);
 await ctx.route('**/*',async route=>{
  const r=route.request(),headers=await r.allHeaders();assert.equal(new URL(r.url()).origin,origin);
  if(r.method()==='POST')headers['sec-fetch-site']??='same-origin';
  assert.ok(!r.url().includes(encodeURIComponent(note)));
  if(r.postData()?.includes(note))noteDestinations.add(new URL(r.url()).pathname);
  const res=await app.fetch(new Request(r.url(),{method:r.method(),headers,body:r.postData()??undefined}));
  return route.fulfill(res?{status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())}:{status:404,body:''});
 });return ctx.newPage();
}
try{
 const a=await device('a'),b=await device('b');
 await a.goto(origin+'/resources/search');await a.locator('#query').fill("purify one's mind");await a.locator('#search-submit').click();
 await a.locator('.result').filter({hasText:'法句 · 183'}).getByText('打开固定引用 →').click();
 const citationURL=a.url(),entry=await a.getByRole('link',{name:'收藏到私人书房'}).getAttribute('href');
 await a.getByText('阅读该版本片段').click();const sourceText=await a.locator('#dhp183').innerText();
 assert.equal(await a.getByRole('link',{name:'收藏到私人书房'}).getAttribute('href'),entry);
 await a.getByRole('link',{name:'收藏到私人书房'}).click();
 await a.waitForFunction(()=>document.getElementById('bookmarked').checked);
 assert.equal(db.prepare('SELECT count(*) n FROM study_items').get().n,0);
 await a.locator('#position').fill('4');await a.locator('#note').fill(note);await a.locator('#save').click();await a.getByText(/服务器已返回保存回执/).waitFor();
 await mount();await a.goto(origin+'/study');
 await a.getByRole('link',{name:'打开已收藏的固定引用'}).waitFor();
 assert.equal(await a.getByRole('link',{name:'打开已收藏的固定引用'}).getAttribute('href'),new URL(citationURL).pathname);
 const resume=await a.getByText('继续上次的阅读位置').getAttribute('href');await a.getByText('继续上次的阅读位置').click();
 assert.equal(await a.locator('article').innerText(),sourceText);assert.equal(await a.locator('#saved-position').innerText(),Array.from(sourceText)[4]);
 await b.goto(origin+'/study');await b.getByText('尚无私人书签、笔记或阅读位置。').waitFor();
 assert.equal((await b.goto(origin+resume)).status(),404);
 publicBookmark=false;await a.goto(citationURL);assert.equal(await a.getByText('收藏到私人书房').count(),0);
 publicBookmark=true;grant={...grant,status:'withdrawn'};
 await a.goto(origin+'/study');await a.getByText(note,{exact:true}).waitFor();await a.getByText(/引用当前不可用；/).waitFor();
 assert.equal(await a.getByText('打开已收藏的固定引用').count(),0);
 assert.equal((await a.goto(origin+resume)).status(),404);assert.equal((await a.goto(citationURL)).status(),404);
 assert.deepEqual([...noteDestinations],['/api/study/items']);
 await mkdir(out,{recursive:true});await writeFile(join(out,'search-study.json'),JSON.stringify({sourceSha256:pin.sha256,sourceCommit:pin.commit,publicCitation:new URL(citationURL).pathname,edition:pin.id,segment:'dhp183',readingPosition:4,reopenedSQLite:true,correctOwnerNotePreservedAfterWithdrawal:true,otherOwnerResume:404,withdrawnResume:404,withdrawnPublicCitation:404,noteDestinations:[...noteDestinations],sourceScope:'US public-domain text, 2008 transcription. Development identities only.'},null,2));
}finally{await browser.close();db.close();await rm(temp,{recursive:true,force:true});}
