import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {startGlobePreview} from './globe-preview.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const out=process.argv[2];
assert.ok(out,'Supply a development evidence directory');
await mkdir(out,{recursive:true});
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const server=createServer(async(req,res)=>{
  const reply=await app.fetch(new Request('http://localhost'+req.url));
  res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const results=[];
try{
  assert.equal(sites.find(site=>site.id==='DG-03').position,undefined);
  for(const [lang,touch] of [['zh',true],['en',false]]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,javaScriptEnabled:!touch,viewport:{width:touch?390:960,height:800}});
    const act=async loc=>{
      const target=await loc.evaluate(a=>a.href);
      await Promise.all([page.waitForURL(target),touch?loc.tap():loc.press('Enter')]);
    };
    const catalog='/monastery/earth?lang='+lang+'&q=DG-03&region=asia&content=guide&view=text';
    await page.goto(origin+catalog);
    await act(page.locator('#DG-03 [data-directory-text]'));
    assert.equal(new URL(page.url()).hash,'#zhongnan-guide');
    await act(page.locator('[data-zhongnan-visit=caotang]'));
    for(const id of ['caotang','jingye']){
      if(id==='jingye')await act(page.locator('[data-zhongnan-next]'));
      const start=new URL(page.url());assert.equal(start.searchParams.get('visit'),id);
      assert.equal(start.searchParams.get('q'),'DG-03');assert.equal(start.hash,'#zhongnan-stop');
      const name=await page.locator('#zhongnan-stop').innerText();
      if(id==='caotang'){
        assert.match(await page.locator('[data-zhongnan-photo]').getAttribute('href'),/oldid=1113010422/);
        assert.equal(await page.locator('a[rel=license]').getAttribute('href'),'https://creativecommons.org/licenses/by-sa/4.0/');
      }else assert.equal(await page.locator('[data-zhongnan-institution]').getAttribute('href'),'https://crs.snnu.edu.cn/info/1067/2129.htm');
      await act(page.locator('[data-tower-entry]'));
      const viewport=page.locator('.zn-view');
      assert.equal(await viewport.getAttribute('data-view'),'0w');
      const parts=await viewport.locator('[data-part]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.part))]);
      assert.ok(id==='caotang'?parts.includes('octagonal-body'):parts.filter(s=>s.startsWith('storey-')).length===5);
      async function picture(suffix){
        await viewport.evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}));
        const clip=await viewport.boundingBox();
        return page.screenshot({clip,path:suffix?join(out,lang+'-'+id+'-'+suffix+'.png'):undefined});
      }
      const initial=await picture('whole');
      await act(page.locator('[data-tower-right]'));
      assert.equal(await viewport.getAttribute('data-view'),'1w');
      const rotated=await picture();
      assert.ok(!rotated.equals(initial));
      await act(page.locator('[data-tower-distance]'));
      const close=await picture('closer');
      assert.ok(!close.equals(rotated));
      const camera=page.url();
      await act(page.locator('[data-zhongnan-read="'+id+'"]'));
      await act(page.locator('[data-directory-language]'));await act(page.locator('[data-directory-language]'));
      await act(page.locator('[data-zhongnan-return]'));assert.equal(page.url(),camera);
      await act(page.locator('[data-directory-language]'));assert.equal(await viewport.getAttribute('data-view'),'1n');
      await act(page.locator('[data-directory-language]'));await act(page.locator('[data-tower-left]'));
      assert.equal(await viewport.getAttribute('data-view'),'0n');
      await act(page.locator('[data-tower-exit]'));assert.equal(page.url(),start.href);
      await page.screenshot({path:join(out,lang+'-'+id+'.png')});
      await act(page.locator('[data-zhongnan-read="'+id+'"]'));
      const passage=await page.locator('blockquote').innerText();assert.match(passage,id==='caotang'?/觀世音菩薩/:/夫戒徳難思/);
      await act(page.locator('[data-directory-language]'));
      assert.equal(new URL(page.url()).searchParams.get('reading'),id);
      await act(page.locator('[data-directory-language]'));
      await act(page.locator('[data-zhongnan-return]'));
      assert.equal(await page.locator('#zhongnan-stop').innerText(),name);
      assert.equal(new URL(page.url()).href,start.href);
      results.push({lang,touch,js:!touch,id,name,modelViews:['0w','1w','1n','0n'],cameraReadingReturn:true,returnPath:start.pathname+start.search+start.hash});
    }
    await act(page.locator('nav a[href*="#DG-03"]').first());
    assert.equal(new URL(page.url()).hash,'#DG-03');
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams),Object.fromEntries(new URL(origin+catalog).searchParams));
    for(const bad of ['visit=wrong','visit=caotang&visit=jingye']){
      await page.goto(origin+'/monastery/earth/sites/DG-03?lang='+lang+'&'+bad);
      assert.equal(await page.locator('#zhongnan-stop').count(),0);
      assert.equal(await page.locator('#zhongnan-guide').count(),1);
    }
    await page.close();
  }
  let mapReturn=null;
  if(process.env.DG_CESIUM_BUILD){
    const map=await startGlobePreview({build:process.env.DG_CESIUM_BUILD});
    try{
      const page=await browser.newPage();
      await page.goto(map.origin+'/preview/globe?lang=en&q=DG-03&region=asia&view=text');
      await page.locator('#map-unlocated-entry').click();
      const picker=page.locator('#unlocated-site-choice');
      await picker.selectOption('DG-03');
      await page.locator('#unlocated-sites button').click();
      await page.locator('[data-site-archive="DG-03"]').click();
      await page.locator('[data-zhongnan-visit=jingye]').click();
      await page.locator('[data-tower-entry]').click();
      await page.locator('[data-tower-right]').click();
      await page.locator('[data-zhongnan-read=jingye]').click();
      await page.locator('[data-zhongnan-return]').click();
      await page.locator('[data-map-return]').click();
      await page.waitForFunction(()=>document.activeElement?.id==='unlocated-site-choice');
      assert.equal(await picker.inputValue(),'DG-03');
      assert.equal(await page.locator('#flat-map-svg circle[data-site="DG-03"]').count(),0);
      const u=new URL(page.url());assert.equal(u.searchParams.get('q'),'DG-03');assert.equal(u.searchParams.get('region'),'asia');
      mapReturn={path:u.pathname,site:u.searchParams.get('site'),focus:u.searchParams.get('focus'),q:u.searchParams.get('q'),region:u.searchParams.get('region'),mapPin:false};
      await page.close();
    }finally{await map.close();}
  }
  await writeFile(join(out,'visits.json'),JSON.stringify({chromium:browser.version(),results,mapReturn},null,2));
  console.log('Four bilingual temple observations returned to the same site, reading, filters and catalogue anchor.');
}finally{await browser.close();server.close();}
