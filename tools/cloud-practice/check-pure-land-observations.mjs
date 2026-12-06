// Exercise the chapter entry and cross-check each displayed quotation against a caller-supplied pinned TEI file.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const [xmlFile,out]=process.argv.slice(2);
assert.ok(xmlFile && out,'Expected source XML and a local evidence directory');
const bytes=await readFile(xmlFile),xml=bytes.toString('utf8');
const sha=createHash('sha256').update(bytes).digest('hex');
assert.equal(sha,'93da2ce198913efcd8d7dbe47ea37bbeb22f11c6a02d0aea610151b29d4a9b7f');
const lines=new Map([...xml.matchAll(/<lb\b[^>]*\bn="(\d{4}[abc]\d\d)"[^>]*\/>((?:(?!<lb\b)[\s\S])*)/g)].map(m=>[m[1],m[2].replace(/<[^>]+>|\s/g,'')]));
const ranges={net:['0347a21','0347a22'],trees:['0346c14','0346c15'],lotuses:['0347a04','0347a05']};
const origin='https://dharmagate.us';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const traces=[];await mkdir(out,{recursive:true});
try{
 for(const [lang,width,js] of [['zh',320,false],['en',1000,true]]){
  const ctx=await browser.newContext({viewport:{width,height:760},javaScriptEnabled:js,hasTouch:!js});
  await ctx.route('**/*',async route=>{
   const req=route.request();assert.equal(new URL(req.url()).origin,origin);
   const response=await app.fetch(new Request(req.url(),{headers:{'accept-encoding':'identity'}}));
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  const p=await ctx.newPage();
  await p.goto(origin+'/monastery/earth?lang='+lang);
  await p.locator('[data-world-chapters]').click();
  await p.locator('#pure-land a').click();
  assert.equal(await p.locator('.tree-row').count(),7);assert.equal(await p.locator('.flower').count(),4);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.locator('figure').screenshot({path:join(out,lang+'-scene.png')});
  for(const [id,range] of Object.entries(ranges)){
   for(const way of ['scene','list']){
    const a=p.locator(way==='list'?'#'+id:'.'+id+'-link');
    if(way==='list')await a.press('Enter');else if(!js)await a.tap();else await a.click();
    const quote=await p.locator('blockquote').textContent();
    assert.ok(range.map(n=>lines.get(n)).join('').includes(quote),'Quotation must occur in the exact TEI line range');
    assert.equal(new URL(p.url()).searchParams.get('observation'),id);
    assert.ok((await p.locator('a[href*="21dzk"]').getAttribute('href')).endsWith(range[0].slice(0,4)));
    await p.locator('[data-return]').click();assert.equal(new URL(p.url()).hash,'#'+id);
    assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
    traces.push({id,lang,width,way,range,returned:'#'+id});
   }
  }
  await p.locator('[data-return]').click();assert.equal(new URL(p.url()).hash,'#pure-land');
  await ctx.close();
 }
 await writeFile(join(out,'browser.json'),JSON.stringify({sourceSha256:sha,scope:'local Chromium; mobile touch emulation; Chinese without page scripts',traces},null,2)+'\n');
}finally{await browser.close();}
