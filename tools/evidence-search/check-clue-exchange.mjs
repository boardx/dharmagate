// Two independent synthetic browser sessions exchange only public clue addresses.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fixture} from '../../apps/web/test/evidence-search-synthetic-fixture.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {createCampusClues,campusCluesPath} from '../../apps/web/src/earth/campus-clues.mjs';
import {campusPath} from '../../apps/web/src/earth/nalanda-campus-model.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const output=process.argv[2];if(!output)throw Error('Usage: node check-clue-exchange.mjs OUTPUT_DIR');
await mkdir(output,{recursive:true});
const origin='https://dharmagate.us',db=new DatabaseSync(':memory:'),f=await fixture(),store=sqliteCitationLocations(db);
const search=createEvidenceSearchHandler({service:f.service,enabled:true,citationLocations:store});
const bindings=[];
for(const [query,stop] of [['每天阅读','gallery'],['窗外风声','cell']]){
  const res=await search.fetch(new Request(origin+'/api/evidence-search/search',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin',
    'x-dg-evidence-request':'1','content-type':'application/json'},body:JSON.stringify({query,mode:'keyword'})}));
  const hit=(await res.json()).items[0];assert.ok(hit);bindings.push({stop,key:hit.citationLocation.split('/').at(-1)});
}
let approved=true;
const clues=createCampusClues({service:f.service,store,bindings,readActivity:({stop,key,lang})=>lang!=='zh'?null:{
  publication:approved?'approved':'draft',stop,key,language:lang,revision:'fixture-revision-1',attribution:'本地开发样本',sourceLayer:'research',publicLink:true,
  question:'查看本段出处时，你想从哪项资料开始？',choices:[{label:'先看版本',explanation:'核对本次打开的版本号。'},{label:'先看片段',explanation:'核对片段编号和所在位置。'}]
}});
const site=createMonasteryEntry({async fetch(r){return await search.fetch(r)||new Response(null,{status:404});}},{enabled:true,campusClues:clues});
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
async function device(){
  const c=await browser.newContext({viewport:{width:720,height:850},reducedMotion:'reduce'});
  await c.route('**/*',async route=>{
    const r=route.request();assert.equal(new URL(r.url()).origin,origin);assert.equal(r.method(),'GET');
    const result=await site.fetch(new Request(r.url(),{headers:await r.allHeaders()}),{});
    await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
  });
  const page=await c.newPage();page.setDefaultTimeout(15000);
  await page.goto(origin+campusPath+'?view=text');await page.getByText('停点与出处线索图').click();return page;
}
try{
 const a=await device(),b=await device(),card=(p,i)=>p.locator('article').nth(i);
 const exchange=async(from,to,index)=>{
   const href=await card(from,index).getByText('可复制给同伴的公开线索链接').getAttribute('href');
   assert.equal(href,campusCluesPath+'?lang=zh#clue-'+bindings[index].stop+'-'+bindings[index].key);
   await to.goto(origin+href);assert.equal(await to.locator('article:target').count(),1);return href;
 };
 const first=await exchange(a,b,0),second=await exchange(b,a,1);
 await card(a,1).getByText('通过选择题探索这条线索').click();
 await card(a,1).getByText('先看片段',{exact:true}).click();
 await card(a,1).getByText(/编者释义 · 核对片段编号/).waitFor();
 await card(a,1).screenshot({path:join(output,'choice.png')});
 await card(b,0).getByText('跳过选项，独自查看出处').click();
 assert.equal(await card(b,0).locator('details[open]').count(),0);
 const popup=b.context().waitForEvent('page');await card(b,0).getByText('打开此版本片段').click();
 const reader=await popup;await reader.locator('blockquote').waitFor();const passage=await reader.locator('blockquote').innerText();
 assert.equal(passage,f.sources.get('fixture-a').text);await reader.close();
 approved=false;await a.reload();assert.equal(await a.locator('article details').count(),0);assert.equal(await a.getByText('可复制给同伴的公开线索链接').count(),0);
 assert.equal(await card(a,1).getByText('打开此版本片段').count(),1);
 approved=true;f.sources.get('fixture-a').rights.status='withdrawn';await b.goto(origin+first);await card(b,0).getByText('出处当前不可读。').waitFor();assert.equal(await card(b,0).locator('details').count(),0);
 assert.equal(await card(b,0).getByText('打开此版本片段').count(),0);
 await writeFile(join(output,'exchange.json'),JSON.stringify({scope:'two browser contexts; authored synthetic questions; no human participants',
   exchanged:[first,second],optionalChoiceOpened:true,soloReadWithoutChoice:true,editorialWithdrawalRemovedActivity:true,
   sourceWithdrawalRemovedReadingAndActivity:true},null,2)+'\n');
}finally{await browser.close();db.close();}
