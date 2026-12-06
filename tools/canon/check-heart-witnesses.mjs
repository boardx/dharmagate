// Local metadata certification against two caller-supplied complete publisher files.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';

const [first,second,output]=process.argv.slice(2);
if(!first||!second||!output)throw Error('Usage: node check-heart-witnesses.mjs T08n0250.xml T08n0251.xml OUTPUT');
const books=JSON.parse(await readFile(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url)));
const app=createOriginalsApplication({books}),origin='https://local.invalid';
const raw=new Map([['T08n0250',await readFile(first)],['T08n0251',await readFile(second)]]);
const get=path=>app.fetch(new Request(origin+path));
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
await mkdir(output,{recursive:true});
const seen=[];
try{
  const page=await browser.newPage({viewport:{width:760,height:820}});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    assert.equal(url.origin,origin);
    const res=await get(url.pathname+url.search);
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(origin+'/canon/originals');
  await page.getByRole('link',{name:/兩部漢文短本/}).click();
  await page.getByRole('heading',{name:'《心經》兩部漢文短本'}).waitFor();
  const list=page.url();
  const links=await page.locator('section ul li a').evaluateAll(nodes=>nodes.map(a=>({name:a.textContent,path:new URL(a.href).pathname})));
  assert.equal(new Set(links.map(l=>l.path)).size,6);
  await page.screenshot({path:join(output,'versions.png')});
  for(const {name,path} of links){
    await page.getByRole('link',{name,exact:true}).click();
    assert.equal(new URL(page.url()).pathname,path);
    const record=await (await get(path+'?format=json')).json();
    const {work,edition,asset,fragment}=record;
    assert.equal(work.id,'heart-sutra');assert.equal(work.author,null);assert.equal(work.date,null);
    assert.equal(fragment.editionId,edition.id);assert.equal(fragment.assetSha256,asset.sha256);
    const bytes=raw.get(edition.id);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
    const xml=bytes.toString('utf8'),row=xml.split(/\r?\n/)[fragment.xmlLine-1];
    assert.ok(xml.includes('<author>'+edition.translator+'</author>'));
    assert.ok(xml.includes('<title level="m" xml:lang="zh-Hant">'+edition.label+'</title>'));
    assert.match(row,new RegExp('<lb [^>]*n="'+fragment.locator.value+'"'));
    assert.match(fragment.readerUrl,new RegExp(edition.contentVersion+'/T/T08/'+edition.id+'\\.xml#L'+fragment.xmlLine+'$'));
    assert.equal(await page.getByRole('link',{name:'在固定版本的原件查看此行'}).getAttribute('href'),fragment.readerUrl);
    assert.match(await page.locator('dl').innerText(),/作品作者\n未知\n作品年代\n未知/);
    if(fragment.role==='正文起首')await page.screenshot({path:join(output,edition.id+'.png')});
    const wrong=path.replace(edition.id,edition.id==='T08n0250'?'T08n0251':'T08n0250');
    assert.equal((await get(wrong)).status,404);
    assert.equal(await (await app.fetch(new Request(origin+path,{method:'HEAD'}))).text(),'');
    seen.push({path,record});
    await page.getByRole('link',{name:'兩部漢文短本',exact:true}).click();
    assert.equal(page.url(),list);
  }
}finally{await browser.close();}
assert.deepEqual([...new Set(seen.map(r=>r.record.edition.id))],['T08n0250','T08n0251']);
await writeFile(join(output,'results.json'),JSON.stringify(seen,null,2)+'\n');
console.log('2 fixed editions, 6 distinct fragment citations; 6 publisher row anchors, 6 cross-edition 404s, 6 HEAD responses verified.');
