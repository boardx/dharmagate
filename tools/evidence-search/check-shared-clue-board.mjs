// Two local Chromium sessions use synthetic licensed snippets and injected room membership.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixture} from '../../apps/web/test/evidence-search-synthetic-fixture.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createCampusClues,campusCluesPath} from '../../apps/web/src/earth/campus-clues.mjs';
import {sqliteClueBoard} from '../../apps/web/src/earth/shared-clue-board.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const origin='https://dharmagate.us',tmp=await mkdtemp(join(tmpdir(),'shared-clues-'));
const db=new DatabaseSync(':memory:'),f=await fixture(),store=sqliteCitationLocations(db);
const pinsFile=join(tmp,'pins.sqlite');let pinsDb=new DatabaseSync(pinsFile);
const search=createEvidenceSearchHandler({service:f.service,enabled:true,citationLocations:store});
const members=new Map([['one',{subject:'first',room:'A'}],['two',{subject:'second',room:'A'}],['three',{subject:'other',room:'B'}]]);
const bindings=[];
for(const [query,stop] of [['每天阅读','gallery'],['窗外风声','cell']]){
  const result=await search.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin','x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify({query,mode:'keyword'})}));
  const hit=(await result.json()).items[0];bindings.push({stop,key:hit.citationLocation.split('/').at(-1)});
}
function compose(){
  const clues=createCampusClues({bindings,store,service:f.service,roomBoard:{pins:sqliteClueBoard(pinsDb),
    resolveMember:request=>members.get(request.headers.get('cookie')?.replace(/^dev=/,''))}});
  return createMonasteryEntry({async fetch(r){return await search.fetch(r)||new Response(null,{status:404});}},{enabled:true,campusClues:clues});
}
let app=compose();
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const boardPath=campusCluesPath+'/room-board',url=origin+boardPath+'?lang=en';
const server=createServer(async(req,res)=>{
  try{
    const headers=new Headers(req.headers);
    if(headers.get('origin')===loopback)headers.set('origin',origin);
    const init={method:req.method,headers};
    if(req.method==='POST'){init.body=req;init.duplex='half';}
    const reply=await app.fetch(new Request(new URL(req.url,origin),init),{});
    if(process.env.DG_CLUE_TRACE)console.error(req.method,req.url,reply.status,headers.get('origin'),headers.get('sec-fetch-site'));
    res.writeHead(reply.status,Object.fromEntries(reply.headers));
    res.end(Buffer.from(await reply.arrayBuffer()));
  }catch{res.writeHead(500).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const loopback='http://127.0.0.1:'+server.address().port;
async function open(identity){
  const c=await browser.newContext();await c.addCookies([{name:'dev',value:identity,url:loopback}]);
  await c.route(url=>url.origin!==loopback,route=>route.abort());
  const page=await c.newPage();page.setDefaultTimeout(15000);
  await page.goto(loopback+campusCluesPath+'?lang=en');await page.getByText('Shared room clues').click();
  return page;
}
const fragment=({stop,key})=>'clue-'+stop+'-'+key;
async function share(page,clue){
  await page.locator('select').selectOption(fragment(clue));
  await page.getByRole('button',{name:'Share with the room'}).click();
  await page.locator('form').waitFor();
}
async function post(identity,room,entry,source=origin){
  return (await app.fetch(new Request(url,{method:'POST',headers:{cookie:'dev='+identity,origin:source,'sec-fetch-site':'same-origin'},body:new URLSearchParams({room,fragment:entry})}),{})).status;
}
try{
  const a=await open('one'),b=await open('two'),other=await open('three');
  await share(a,bindings[0]);await b.locator('li').filter({hasText:'Room member'}).waitFor();
  await share(b,bindings[1]);await a.locator('li').filter({hasText:'Room member'}).waitFor();
  assert.equal(await post('one','A',fragment(bindings[0])),303);
  assert.equal(await post('three','A',fragment(bindings[0])),409);
  assert.equal(await post('one','A',fragment(bindings[1]),'https://example.invalid'),403);
  await other.reload();assert.equal(await other.locator('[data-board] li').count(),0);
  await b.context().close();pinsDb.close();pinsDb=new DatabaseSync(pinsFile);app=compose();
  const returned=await open('two');assert.equal(await returned.locator('li').count(),2);
  await returned.locator('li a').first().click();
  await returned.locator('article:target a[href*="/resources/search/citation/"]').waitFor();
  f.sources.get('fixture-a').rights.status='withdrawn';
  await a.reload();assert.equal(await a.locator('li').count(),1);
  assert.equal(await post('one','A',fragment(bindings[0])),403);
  members.delete('one');assert.equal((await a.goto(loopback+boardPath+'?lang=en')).status(),403);
  assert.equal(await a.locator('li').count(),0);
  await a.getByRole('link',{name:'Read the sources independently'}).click();assert.equal(await a.locator('article').count(),2);
  console.log(JSON.stringify({scope:'local synthetic accounts and curated test materials',sharedClues:2,rooms:2,reciprocalUpdates:true,
    persistedAfterReopen:true,replayDidNotDuplicate:true,otherRoomHidden:true,sourceWithdrawalEnforced:true,membershipRevocationEnforced:true,soloRoute:true},null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));pinsDb.close();db.close();await rm(tmp,{recursive:true,force:true});}
