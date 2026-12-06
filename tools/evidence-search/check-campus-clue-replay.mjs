// Replay issued public URLs across a content revision, restart and withdrawal on loopback.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createObservationClues,observationEditions} from '../../apps/web/src/earth/observation-clues.mjs';
import {campusPath,campusStops} from '../../apps/web/src/earth/nalanda-campus-model.mjs';

const editions=structuredClone(observationEditions),stops=structuredClone(campusStops);
const entry=()=>createMonasteryEntry({fetch:()=>new Response(null,{status:404})},
  {enabled:true,campusClues:createObservationClues({editions,stops})});
let app=entry();
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
    const result=await app.fetch(new Request(url,{method:req.method}),{});
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
  const ctx=await browser.newContext({viewport:{width:390,height:780}});
  await ctx.route(url=>url.origin!==origin,route=>route.abort());
  const page=await ctx.newPage();
  await page.goto(origin+campusPath+'?lang=en');
  await page.locator('a[href*="/campus/clues"]').first().click();
  // These were issued by WORLD-1602 before the version registry was introduced.
  const issued={gallery:'d7b0576086409c239e8a62525d6abd861942691705cc1498926d73bdb112a2fe',
    cell:'2b91fa29150a8f39cd40af260bda1b6f3ab460703ca26f31cbd091df791f1aa0'};
  const original=new Map();
  for(const stop of ['gallery','cell']){
    const card=page.locator('article[id^="clue-'+stop+'-"]'),target=await card.getAttribute('id');
    assert.equal(target,'clue-'+stop+'-'+issued[stop]);
    const link=card.getByText('Open this version and segment');
    const [source]=await Promise.all([ctx.waitForEvent('page'),link.click()]);
    assert.equal(await source.locator('blockquote:target').innerText(),stops.find(s=>s.id===stop).note[1]);
    original.set(stop,{target,source:source.url(),map:page.url().split('#')[0]+'#'+target});
    await source.close();
  }
  const old=original.get('gallery'),gallery=stops.find(s=>s.id==='gallery');
  const oldText=gallery.note[1];
  gallery.note=['开发改版样本','Revised development sample'];
  await page.goto('about:blank');await page.goto(old.map);
  assert.match(await page.locator('article:target').innerText(),/source version has changed/);
  assert.equal((await page.goto(old.source)).status(),409);
  assert.ok(!(await page.locator('body').innerText()).includes(oldText));
  editions[0].status='historical';
  const revised={...editions[0],status:'current',hash:createHash('sha256').update(JSON.stringify(gallery.note)).digest('hex')};
  editions.push(revised);app=entry();
  await page.goto(old.map);
  assert.match(await page.locator('article:target').innerText(),/source version has changed/);
  const current=page.locator('article[id^="clue-gallery-"]').filter({has:page.getByText('Open this version and segment')});
  assert.equal(await current.locator('details').count(),0);
  const revisedURL=new URL(await current.getByText('Open this version and segment').getAttribute('href'),origin).href;
  assert.notEqual(revisedURL,old.source);
  await page.goto(revisedURL);
  assert.equal(await page.locator('blockquote:target').innerText(),gallery.note[1]);
  editions[0].status='withdrawn';revised.status='withdrawn';
  app=entry();
  for(const url of [old.source,revisedURL]){
    assert.equal((await page.goto(url)).status(),410);
    assert.equal(await page.locator('body').innerText(),'The source has been withdrawn.');
  }
  await page.goto(old.map);
  assert.match(await page.locator('article:target').innerText(),/source has been withdrawn/);
  assert.equal(await page.locator('article:target details,article:target a[href*="/source/"]').count(),0);
  await page.goto(original.get('cell').source);
  assert.equal(await page.locator('blockquote:target').innerText(),stops.find(s=>s.id==='cell').note[1]);
  console.log(JSON.stringify({scope:'loopback Chromium, simulated catalog transitions',issued:[...original].map(([segment,{target}])=>({segment,target})),
    openedMatchingVersionAndParagraph:2,unadmittedEditBlocked:409,oldKeyReplayedAfterRestart:true,withdrawnStatus:410,unaffectedSegmentReadable:true},null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
