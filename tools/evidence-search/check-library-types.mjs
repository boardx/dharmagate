// Local mobile and keyboard exercise using real application handlers and original synthetic text.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createPublicPortalWorker} from '../../apps/web/src/portal-routes.mjs';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';
import {createPracticeApplication} from '../../apps/web/src/practice/application.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {createLexicalRepository,createEvidenceSearch,sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {SITE_NAV_CSS,SITE_NAV_STYLE_PATH} from '../../apps/web/src/site-navigation.mjs';

const out=process.argv[2];if(!out)throw Error('Usage: node check-library-types.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const db=new DatabaseSync(':memory:'),origin='https://dharmagate.us',records=[];
const definitions=[['canon','经典原文'],['commentary','讲解'],['research','研究资料'],['ai-guide','AI 导读'],[null,'资料类型待核']];
for(const [index,[type,label]] of definitions.entries()){
  const id='synthetic-'+index,text='铜铃资料样本 '+index+'。这段文字为本机资料分类测试编写。',hash=await sha256(text);
  records.push({editionId:id,segmentId:'p1',title:'铜铃 · 合成条目 '+index,text,language:'zh',collection:'DEV',
    materialType:type,version:'fixture-v1',sourceSha256:hash,sourceCommit:hash.slice(0,40),segmentSha256:hash,locator:'合成段 p1',
    readURL:'/explore/research/synthetic/'+id+'#p1',sourceURL:'https://example.invalid/'+id,
    rights:{status:'active',revision:'r1',display:true,search:true,rag:false,embedding:false}});
}
const repository=createLexicalRepository({records,revision:'test-v1',readCurrent:async h=>structuredClone(records.find(r=>r.editionId===h.editionId))});
const service=createEvidenceSearch({enabled:true,repository,authorizeRequest:()=>({allow:true,resourceAuthorized:true,principalId:'local',revision:'local-v1'})});
const evidenceSearch=createEvidenceSearchHandler({enabled:true,service,citationLocations:sqliteCitationLocations(db),scopeLabel:'五篇本地分类样本，各类型的合成示例。'});
const originalBooks=JSON.parse(await readFile(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url)));
const originals=createOriginalsApplication({books:originalBooks}),practice=createPracticeApplication();
const app=createPublicPortalWorker({async fetch(req){
  if(new URL(req.url).pathname===SITE_NAV_STYLE_PATH)return new Response(SITE_NAV_CSS,{headers:{'content-type':'text/css'}});
  return await originals.fetch(req)||await practice.fetch(req)||new Response(null,{status:404});
}},{evidenceSearch});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const checked=[];
try{
  for(const mobile of [true,false]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1200,height:900},isMobile:mobile,hasTouch:mobile});
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url()),headers=await req.allHeaders();
      assert.equal(u.origin,origin);if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
      const response=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}));
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    // No programmatic focus in the keyboard flow; move through the actual native controls.
    async function tabTo(locator){
      for(let i=0;i<110;i++){
        if(await locator.evaluate(el=>el===document.activeElement))return;
        await page.keyboard.press('Tab');
      }
      throw Error('Keyboard focus cannot reach '+String(locator));
    }
    const activate=async l=>{if(mobile)await l.tap();else{await tabTo(l);await page.keyboard.press('Enter');}};
    await page.goto(origin+'/zh/library');
    await activate(page.getByRole('link',{name:'搜索资料并筛选类型'}));
    await page.waitForURL('**/resources/search');
    const q=page.locator('#query');
    if(mobile)await q.fill('铜铃');else {await tabTo(q);await page.keyboard.insertText('铜铃');}
    await activate(page.locator('#search-submit'));
    await page.locator('#results .result').nth(4).waitFor();
    for(const [,label] of definitions)assert.ok((await page.locator('#results').innerText()).includes(label));
    await activate(page.locator('#search-form details summary'));
    const filter=page.locator('#material-type');
    if(mobile)await filter.selectOption('ai-guide');else{
      await tabTo(filter);
      await page.keyboard.press('End');
      assert.equal(await filter.inputValue(),'ai-guide');
    }
    await activate(page.getByRole('button',{name:'应用筛选'}));
    await page.waitForFunction(()=>document.querySelectorAll('#results .result').length===1);
    assert.match(await page.locator('#search-status').innerText(),/类型 AI 导读/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await page.screenshot({path:join(out,(mobile?'mobile':'keyboard')+'-filtered.png'),fullPage:true});
    const target=page.locator('#results h2 a').first();
    if(!mobile){await activate(page.getByRole('link',{name:'跳至检索结果'}));assert.equal(await page.locator('#results').evaluate(el=>document.activeElement===el),true);}
    await activate(target);
    await page.waitForURL('**/resources/search/citation/*');
    assert.match(await page.locator('main').innerText(),/AI 导读/);
    assert.match(await page.locator('blockquote').innerText(),/样本 3/);
    checked.push({mode:mobile?'touch-390':'keyboard-only',displayedTypes:definitions.map(r=>r[1]),filtered:1,pin:page.url(),openedText:'铜铃资料样本 3'});
    await page.close();
  }
  const legacy=[];
  for(const path of ['/canon/originals','/canon/originals/'+originalBooks[0].id,'/zh/practice','/practice/timer','/practice/history']){
    const response=await app.fetch(new Request(origin+path));
    assert.equal(response.status,200,path);legacy.push({path,status:response.status});
  }
  await writeFile(join(out,'library.json'),JSON.stringify({developmentOnly:true,checked,localLegacyRoutes:legacy,fullSiteArtifactChecked:false},null,2)+'\n');
}finally{db.close();await browser.close();}
