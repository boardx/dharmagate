// Five local simulated pairs use the public campus notes with injected test membership.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {createObservationClues} from '../../apps/web/src/earth/observation-clues.mjs';
import {campusCluesPath} from '../../apps/web/src/earth/campus-clues.mjs';
import {sqliteClueBoard} from '../../apps/web/src/earth/shared-clue-board.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {campusStops} from '../../apps/web/src/earth/nalanda-campus-model.mjs';

const origin='https://dharmagate.us', db=new DatabaseSync(':memory:'),members=new Map();
const base={fetch:()=>new Response(null,{status:404})};
const publicEntry=createMonasteryEntry(base,{enabled:true});
const campus=campusCluesPath.slice(0,-'/clues'.length);
for(const host of [origin,'http://localhost:3000']){
  const page=await publicEntry.fetch(new Request(host+campus+'?lang=en'),{});
  assert.ok((await page.text()).includes(campusCluesPath));
  assert.equal((await publicEntry.fetch(new Request(host+campusCluesPath),{})).status,200);
}
const clues=createObservationClues({roomBoard:{pins:sqliteClueBoard(db),
  resolveMember:r=>members.get(r.headers.get('cookie')?.replace(/^dev=/,''))}});
const app=createMonasteryEntry(base,{enabled:true,campusClues:clues});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const boardPath=campusCluesPath+'/room-board';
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

async function visitor(identity,lang='en'){
  const ctx=await browser.newContext({viewport:{width:390,height:780}});
  if(identity)await ctx.addCookies([{name:'dev',value:identity,url:loopback}]);
  await ctx.route(url=>url.origin!==loopback,route=>route.abort());
  const page=await ctx.newPage();
  await page.goto(loopback+campusCluesPath+'?lang='+lang);
  return page;
}
async function share(page,index){
  await page.locator('select').selectOption({index});
  await page.getByRole('button',{name:'Share with the room'}).click();
}
const receipts=[];
try{
  const solo=await visitor(null,'zh');
  assert.equal(await solo.locator('article details[open]').count(),0);
  for(const [index,stop] of ['gallery','cell'].entries()){
    const card=solo.locator('article').nth(index);
    assert.match(await card.innerText(),/注释或讲解/);
    assert.match(await card.innerText(),/Q-[a-f0-9]{12}/);
    await card.getByText('跳过选项，独自查看出处').click();
    assert.match(new URL(solo.url()).hash,/^#source-/);
    const source=await solo.context().newPage();
    await source.goto(new URL(await card.getByText('打开此版本片段').getAttribute('href'),loopback).href);
    const entry=campusStops.find(item=>item.id===stop);
    assert.equal(await source.locator('blockquote').innerText(),entry.note[0]);
    assert.match(await source.locator('main').innerText(),/M9-[a-f0-9]{12}/);
    await source.getByText('阅读停点资料与完整出处').click();
    assert.ok(await source.locator('a[href^="https://"]').count()>0);
    await source.close();
    await card.getByText('通过选择题探索这条线索').click();
    await card.locator('details details summary').first().click();
    assert.match(await card.innerText(),/编者释义/);
  }
  assert.equal((await solo.goto(loopback+boardPath+'?lang=en')).status(),403);
  await solo.getByText('Read the sources independently').click();
  assert.equal(await solo.locator('article').count(),2);
  await solo.context().close();
  for(let group=1;group<=5;group++){
    const room='room-'+group,ids=[room+'-a',room+'-b'];
    for(const subject of ids)members.set(subject,{subject,room});
    const [a,b]=await Promise.all(ids.map(id=>visitor(id)));
    await Promise.all([a,b].map(p=>p.getByText('Shared room clues').click()));
    assert.equal(await b.locator('[data-board] li').count(),0);
    await share(a,0);await b.bringToFront();
    await b.locator('li').filter({hasText:'Room member'}).waitFor({timeout:45000});
    await share(b,1);await a.bringToFront();
    await a.locator('li').filter({hasText:'Room member'}).waitFor({timeout:45000});
    for(const p of [a,b]){
      await p.locator('li').filter({hasText:'Room member'}).locator('a').click();
      await p.locator('article:target a[href*="/clues/source/"]').waitFor();
      await p.context().close();
    }
    receipts.push({group,distinctParticipants:2,reciprocalPartnerCluesOpened:true});
  }
  console.log(JSON.stringify({scope:'local simulated participants only',solo:'both full notes and outbound references',receipts},null,2));
}finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));db.close();
}
