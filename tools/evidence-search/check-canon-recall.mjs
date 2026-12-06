import {localCanonFixture} from './local-canon-fixture.mjs';
// Offline browser evaluation. Supply the unmodified, pinned CBETA XML explicitly.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createCanonSearchRuntime} from '../../apps/web/src/evidence-search/r2-runtime.mjs';
import {sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {SITE_NAV_STYLE_PATH, SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';

const [source, output] = process.argv.slice(2);
if (!source || !output) throw Error('Usage: node check-canon-recall.mjs T08n0251.xml OUTPUT');
const {doc,id,edition,approvalKey,bucket} = await localCanonFixture(source);
const app = createCanonSearchRuntime({edition, approvalKey,
  verifyLegacyCatalogue:async()=> 'local-development-catalogue',
  currentWorker:{fetch(request) {
    return new URL(request.url).pathname === SITE_NAV_STYLE_PATH
      ? new Response(SITE_NAV_CSS,{headers:{'content-type':'text/css'}}) : new Response(null,{status:404});
  }}});
const querySource = await readFile(new URL('./canon-recall-queries.json',import.meta.url),'utf8');
const queries = JSON.parse(querySource), origin = 'https://dharmagate.us';
const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',headless:true});
await mkdir(output,{recursive:true});
const results = [];
try {
  const page = await browser.newPage();
  await page.route('**/*', async route => {
    const req = route.request();
    assert.equal(new URL(req.url()).origin, origin);
    const headers = await req.allHeaders();
    if (req.method() === 'POST') headers['sec-fetch-site'] ??= 'same-origin';
    const response = await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}),{CANON_STORAGE:bucket});
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  await page.goto(origin+'/resources/search');
  await page.locator('#search-form details summary').click();
  await page.locator('#search-mode').selectOption('phrase');
  for (const q of queries) {
    for (const line of q.gold) assert.ok(doc.lines.some(row=>row.id===id+':'+line));
    await page.locator('#query').fill(q.query);
    const pending = page.waitForResponse(r=>new URL(r.url()).pathname==='/api/evidence-search/search');
    await page.locator('#search-submit').click();
    const response = await pending;
    assert.equal(response.status(),200);
    const api = await response.json();
    await page.waitForFunction(()=>document.querySelector('#results').getAttribute('aria-busy')==='false');
    const ranked = await page.locator('#results h2 a').evaluateAll(links=>links.map(link=>decodeURIComponent(new URL(link.href).hash.slice(1))));
    assert.deepEqual(ranked, api.items.map(hit=>hit.citation.segmentId));
    for (const hit of api.items) {
      const line = doc.lines.find(row=>row.id===hit.citation.segmentId);
      assert.equal(hit.citation.segmentSha256,await sha256(line.text));
    }
    const status = await page.locator('#search-status').innerText();
    if (!ranked.length) assert.match(status,/没有找到当前可展示的匹配/);
    const recall = k => q.gold.length ? q.gold.filter(line=>ranked.slice(0,k).includes(id+':'+line)).length/q.gold.length : null;
    results.push({...q,ranked,status,recallAt1:recall(1),recallAt3:recall(3)});
    if (['经名正题与尾题','库外词'].includes(q.kind)) {
      await page.locator('#search-status').evaluate(el=>el.scrollIntoView({block:'start'}));
      await page.screenshot({path:join(output,q.gold.length?'title.png':'empty.png')});
    }
  }
} finally {await browser.close();}
const positives = results.filter(r=>r.gold.length);
const mean = key => positives.reduce((n,r)=>n+r[key],0)/positives.length;
const report = {unit:id,edition,lines:doc.lines.length,querySetSha256:await sha256(querySource),
  source:'https://github.com/cbeta-org/xml-p5/blob/'+edition.sourceCommit+'/T/T08/T08n0251.xml',
  scope:'Local noncommercial R2 and approval fixtures; publisher XML and converted reading lines hash verified; no model calls.',
  ranking:'Macro average across positive queries; title relevance denotes the main and closing titles. Cross-line positives remain in denominator.',
  recallAt1:mean('recallAt1'),recallAt3:mean('recallAt3'),missAt3:positives.filter(r=>r.recallAt3<1).map(r=>r.query),results};
await writeFile(join(output,'recall.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({recallAt1:report.recallAt1,recallAt3:report.recallAt3,missAt3:report.missAt3}));
assert.equal(results.at(-1).ranked.length,0);
assert.equal(results.find(r=>r.kind==='跨原版行的原句').ranked.length,0);
for (const r of positives.filter(r=>r.kind!=='跨原版行的原句')) assert.equal(r.recallAt3,1,r.query);
