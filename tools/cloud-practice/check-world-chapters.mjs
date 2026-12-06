// Run the actual chapter map and guide routes in two local Chromium sessions.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {siteSources} from '../../apps/web/src/earth/site-evidence.mjs';

const output=process.argv[2];assert.ok(output,'Expected evidence directory');await mkdir(output,{recursive:true});
const app=createMonasteryEntry({fetch:async()=>new Response(null,{status:404})},{enabled:true}),origin='https://dharmagate.us';
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const traces=[];
try{
  for(const [lang,width] of [['zh',390],['en',1060]]){
    const c=await browser.newContext({viewport:{width,height:820},reducedMotion:'reduce'});
    await c.route('**/*',async route=>{
      const r=route.request();assert.equal(new URL(r.url()).origin,origin);
      const requestHeaders=await r.allHeaders();requestHeaders['accept-encoding']='identity';
      const reply=await app.fetch(new Request(r.url(),{method:r.method(),headers:requestHeaders}));
      const headers=Object.fromEntries(reply.headers);
      await route.fulfill({status:reply.status,headers,body:Buffer.from(await reply.arrayBuffer())});
    });
    const p=await c.newPage();
    await p.goto(origin+'/monastery/earth?lang='+lang);
    await p.locator('[data-world-chapters]').click();
    assert.equal(await p.locator('[data-gate]').count(),2);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.locator('figure').screenshot({path:join(output,lang+'-map.png')});
    await p.locator('figure a.emei').click();
    const visited=[];
    for(const [chapter,site,sourceId] of [['emei','DG-01','emeishan-naming'],['nalanda','DG-28','UNESCO-WHC-1502']]){
      const chapterUrl=p.url();
      assert.ok(new URL(chapterUrl).pathname.endsWith('/'+chapter));
      const source=await p.locator('[data-chapter-source]').getAttribute('href');
      assert.equal(source,siteSources[site].find(s=>s.id===sourceId).href);
      await p.locator('[data-chapter-guide]').click();
      const guideURL=p.url();
      assert.equal(new URL(guideURL).searchParams.get('view'),'text');
      await p.locator('a[href="'+source+'"]').first().waitFor({state:'attached'});
      if(chapter==='nalanda'){
        await p.getByRole('link',{name:lang==='en'?'Map of stops and source clues':'停点与出处线索图'}).click();
        assert.equal(new URL(p.url()).searchParams.get('chapter'),'nalanda','clue map must retain the chapter');
        assert.equal(new URL(p.url()).searchParams.get('view'),'text');
        const sourceLink=p.getByRole('link',{name:lang==='en'?'Open this version and segment':'打开此版本片段'}).first();
        await sourceLink.waitFor();
        const target=await sourceLink.getAttribute('href');
        assert.match(target,/\/clues\/source\/[0-9a-f]{64}/);
        const opened=p.waitForEvent('popup');await sourceLink.click();
        const note=await opened;await note.waitForLoadState();
        assert.equal(new URL(note.url()).pathname,new URL(target,origin).pathname);
        assert.match(await note.locator('main').innerText(),/gallery|回廊/i);
        await note.close();
        await p.getByRole('link',{name:lang==='en'?'Locate this stop in the scene':'在场景中定位此停点'}).first().click();
        const stop=new URL(p.url());
        assert.equal(stop.hash,'#stop-gallery');
        assert.equal(stop.searchParams.get('view'),'text');assert.equal(stop.searchParams.get('chapter'),chapter);
      }
      await p.locator('[data-chapter-return]').click();
      assert.equal(p.url(),chapterUrl);
      visited.push({chapter,...(chapter==='nalanda'?{sourceClueReturn:'gallery',originalSourceOpened:true,textViewPreserved:true}:{}),guide:new URL(guideURL).pathname,source});
      if(chapter==='emei')await p.locator('[data-switch-chapter]').click();
    }
    await p.locator('nav a[href*="#nalanda"]').click();
    assert.equal(new URL(p.url()).hash,'#nalanda');traces.push({lang,width,visited});await c.close();
  }
  await writeFile(join(output,'chapters.json'),JSON.stringify({scope:'local browser; no visitor comprehension study',traces},null,2)+'\n');
}finally{await browser.close();}
