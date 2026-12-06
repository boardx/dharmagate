import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {startBilaraDevelopment} from './bilara-development-host.mjs';
import {bilaraEditions,bilaraRevision} from '../../apps/web/src/evidence-search/bilara-reading.mjs';

const [directory,out]=process.argv.slice(2);
const app=await startBilaraDevelopment(directory);
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),report=[];
  const questions={
    pi:[['isipatane migadāye','1.1'],['pañcavaggiye bhikkhū','1.2'],['katame dve','2.2'],['aṭṭhaṅgiko'.normalize('NFD'),'3.2'],['deer park',null],['isipatanemigadāye',null]],
    en:[['deer park','1.1'],['five mendicants','1.2'],['what two','2.2'],['eightfold path','3.2'],['sammāsati',null],['deerpark',null],['eer park',null,'phrase-only'],['DEER PARK','1.1']]
  };
  for(const [lang,items] of Object.entries(questions)){
    const other=lang==='pi'?'en':'pi',edition=bilaraEditions[lang];
    for(const [query,gold,scope] of items){
      await page.goto(app.origin+'/resources/search');
      await page.locator('#search-filters summary').click();
      await page.locator('#language').fill(lang);
      await page.locator('#material-type').selectOption(edition.kind);
      await page.locator('#query').fill(query);
      let result,actual;
      const attempts=[];
      for(const mode of scope==='phrase-only'?['phrase']:['phrase','keyword']){
        await page.locator('#search-mode').selectOption(mode);
        const before=app.reads(),start=performance.now();
        const pending=page.waitForResponse(r=>r.url().endsWith('/api/evidence-search/search'));
        await page.locator('#search-submit').click();
        const response=await pending,raw=await response.body();
        result=JSON.parse(raw);
        assert.equal(response.status(),200,raw.toString());
        actual=result.items.map(hit=>{
          assert.equal(hit.language,lang);assert.equal(hit.materialType,edition.kind);return hit.citation.segmentId;
        });
        attempts.push({mode,actual,elapsedMs:performance.now()-start,sourceReads:app.reads()-before,
          inputBytes:Buffer.byteLength(response.request().postData()),outputBytes:raw.length,externalCalls:0,billedAmount:null});
        if(actual.length)break;
      }
      if(query==='DEER PARK')assert.equal(attempts[0].actual[0],'sn56.11:1.1');
      if(gold)assert.ok(actual.slice(0,3).includes('sn56.11:'+gold));
      else assert.deepEqual(actual,[]);
      if(gold){
        await page.locator('article').filter({hasText:'sn56.11:'+gold}).getByRole('link',{name:lang==='pi'?'阅读原文 →':'阅读人工译文 →',exact:true}).click();
        assert.equal(new URL(page.url()).hash,'#passage');
        assert.equal(await page.locator('#passage').getAttribute('lang'),lang);
        assert.equal(await page.locator('#passage').innerText(),result.items.find(hit=>hit.citation.segmentId==='sn56.11:'+gold).snippet);
        assert.equal(await page.locator('#parallel').getAttribute('lang'),other);
        const sources=await page.getByRole('link',{name:'核对固定版本'}).evaluateAll(links=>links.map(link=>link.href));
        assert.deepEqual(sources.map(url=>url.split('#')[1]),Array(2).fill(result.items.find(hit=>hit.citation.segmentId==='sn56.11:'+gold).citation.sourceURL.split('#')[1]));
        assert.ok(sources.every(url=>url.includes(bilaraRevision)&&/#L[1-9][0-9]*$/.test(url)));
        assert.ok((await page.locator('h1').innerText()).endsWith('SN 56.11:'+gold));
      }
      report.push({lang,query,gold,actual,attempts});
    }
  }
  app.grants.get(bilaraEditions.en.editionId).status='withdrawn';
  await page.goto(app.origin+'/explore/research/bilara-sn56-11/pi/1.1');
  assert.equal(await page.locator('#parallel').count(),0);
  assert.equal(await page.locator('#passage').getAttribute('lang'),'pi');
  assert.equal((await page.goto(app.origin+'/explore/research/bilara-sn56-11/en/1.1')).status(),404);
  const languages=Object.keys(questions).map(lang=>{
    const rows=report.filter(r=>r.lang===lang);
    return {lang,exactSegmentHits:rows.filter(r=>r.gold).length,correctEmpty:rows.filter(r=>!r.gold).length,
      sourceReads:rows.reduce((s,r)=>s+r.attempts.reduce((sum,a)=>sum+a.sourceReads,0),0),externalCalls:0,billedAmount:null,
      independentLanguageReviewer:false};
  });
  await mkdir(out,{recursive:true});
  await writeFile(join(out,'bilara-results.json'),JSON.stringify({browser:browser.version(),revision:bilaraRevision,scope:'SN 56.11, six shared publisher segment IDs; literal development questions only',languages,report,withdrawalChecked:true},null,2));
  console.log(JSON.stringify(languages));
}finally{await browser.close();await app.close()}
