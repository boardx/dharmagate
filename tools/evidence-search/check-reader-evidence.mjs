// Source checksums and browser paths are real within this locally generated two-page fixture.
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createFullCanonLibrary} from '../../apps/web/src/full-canon-library.mjs';
import {createEvidenceSearch,createLexicalRepository} from '../../apps/web/src/evidence-search/index.mjs';
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {SITE_NAV_STYLE_PATH,SITE_NAV_CSS} from '../../apps/web/src/site-navigation.mjs';

const out=process.argv[2];if(!out)throw Error('Usage: node check-reader-evidence.mjs OUTPUT_DIR');
await mkdir(out,{recursive:true});
const origin='https://dharmagate.us',unit='T01nTEST',commit='a'.repeat(40),id1=unit+':p1',id2=unit+':p2';
const second='铜铃挂在北廊。',translation='译本练习：铜制小铃悬在走廊北端。';
const hash=b=>createHash('sha256').update(b).digest('hex'),files=new Map(),db=new DatabaseSync(':memory:');
function object(name,value){
  const bytes=Buffer.from(typeof value==='string'?value:JSON.stringify(value)),gz=gzipSync(bytes),key='canon/'+commit+'/'+name+'.gz';
  files.set(key,gz);return {key,bytes:gz.length,sha256:hash(gz),decodedBytes:bytes.length,decodedSha256:hash(bytes),encoding:'gzip'};
}
const xml='<TEI><text>第一页是一项合成读本练习。'+second+'</text></TEI>';
const pages=[object('first',{unit,page:1,juan:'1',lines:[{id:id1,text:'第一页是一项合成读本练习。'}],annotations:[],aiTranslated:false}),
  object('second',{unit,page:2,juan:'2',lines:[{id:id2,text:second}],annotations:[{locator:'p2',text:'此为另外编写的校注。'}],aiTranslated:false})];
pages.forEach((p,i)=>p.juan=String(i+1));
const manifest=object('unit',{id:unit,title:'本机测试读本',commit,authors:['本次开发样本'],sourceObject:object('xml',xml),pages,
  sourceDate:'开发样本',extent:'二页',lineCount:2,rightsEligible:true,publicationEligible:true,qualityWarnings:[]});
const catalogue=object('catalogue',{commit,sourceUnits:1,workIdentifiers:1,collectionCounts:{T:1},items:[{id:unit,collection:'T',title:'本机测试读本',authors:['本次开发样本'],manifest}]});
const reader=createFullCanonLibrary({bootstrap:{commit,catalogue,sourceUnits:1},readObject:async key=>{
  const bytes=files.get(key);return bytes?{size:bytes.length,body:new Blob([bytes]).stream()}:null;
}});
const visible=[{editionId:unit,segmentId:id2,title:'本机测试读本',text:second,materialType:'canon',readURL:'/canon/zh?unit='+unit+'&page=2#'+encodeURIComponent(id2),sourceSha256:hash(xml)},
  {editionId:'synthetic-translation',segmentId:'t1',title:'合成机器译文',text:translation,materialType:'machine-translation',readURL:'/explore/research/test-translation#t1',sourceSha256:hash(translation)}];
for(const r of visible)Object.assign(r,{language:'zh',collection:'test',version:'fixture-v1',sourceCommit:commit,segmentSha256:hash(r.text),
  sourceURL:origin+r.readURL,locator:r.segmentId,rights:{status:'active',revision:'test-rights',display:true,search:true,rag:true,embedding:false}});
const repo=createLexicalRepository({records:visible,revision:'fixture-index',readCurrent:async h=>structuredClone(visible.find(r=>r.editionId===h.editionId&&r.segmentId===h.segmentId))});
const service=createEvidenceSearch({enabled:true,repository:repo,authorizeRequest:()=>({principalId:'test',revision:'dev',resourceAuthorized:true,allow:true}),
  answerPolicy:()=>({allow:true,version:'dev-policy'}),budget:{reserve:()=>({allowed:true,commit(){},release(){}})},
  modelProvider:{processingLocation:'local',version:'test-extractor',generate:async({evidence})=>({claims:[{text:'合成草稿',evidence:[{id:evidence[0].id,quote:evidence[0].text}]}]})}});
const search=createEvidenceSearchHandler({service,enabled:true,citationLocations:sqliteCitationLocations(db),scopeLabel:'本地合成原文及独立机器译文样本。'});
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
  const page=await browser.newPage(),log=[],served={};
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),headers=await req.allHeaders();assert.equal(u.origin,origin);
    if(req.method()==='POST')headers['sec-fetch-site']??='same-origin';
    const request=new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined});
    const res=await search.fetch(request)||await reader.fetch(request);
    if(res){
      const body=Buffer.from(await res.arrayBuffer());
      if(['/canon/zh','/canon/zh/client.js','/resources/search','/_evidence-search/client.js'].includes(u.pathname))served[u.pathname]=hash(body);
      return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body});
    }
    if(u.pathname==='/explore/research/test-translation')return route.fulfill({contentType:'text/html;charset=utf-8',
      body:'<!doctype html><html lang="zh-CN"><title>测试译本</title><main><h1>机器译文样本</h1><p id="t1">'+translation+'</p></main></html>'});
    return route.fulfill(u.pathname===SITE_NAV_STYLE_PATH?{contentType:'text/css',body:SITE_NAV_CSS}:{status:404,body:''});
  });
  async function ask(question){
    await page.goto(origin+'/resources/search');
    await page.locator('#external-answer input[name=question]').fill(question);
    await page.getByRole('button',{name:'查证回答'}).click();
    await page.waitForFunction(()=>document.querySelector('#answer-status').textContent.length && !document.querySelector('#external-answer button').disabled);
    return page.locator('#answer-claims').innerText();
  }
  assert.match(await ask('铜铃挂在北廊'),/证据范围内的解释/);
  await page.getByText('回到引用片段').click();
  assert.equal(await page.locator('blockquote').innerText(),second);
  await page.getByText('阅读该版本片段').click();
  await page.waitForFunction(id=>document.activeElement.id===id,id2);
  assert.match(await page.locator('#reading').innerText(),/铜铃挂在北廊/);
  assert.doesNotMatch(await page.locator('#reading').innerText(),/校注|译本练习|AI草稿/);
  assert.equal(new URL(page.url()).searchParams.get('page'),'2');
  log.push({from:'answer citation',to:page.url(),focus:id2});
  await page.screenshot({path:join(out,'reader-p2.png')});
  await page.locator('#prev-page').click();
  await page.waitForFunction(()=>document.activeElement.id==='reading'&&location.search.includes('page=1'));
  assert.match(await page.locator('#reading').innerText(),/第一页/);
  await page.locator('#next-page').click();
  await page.waitForFunction(()=>document.activeElement.id==='reading'&&location.search.includes('page=2'));
  log.push({navigation:'previous and next',focus:'reading',returnedPage:2});
  const machine=await ask('译本练习');assert.match(machine,/机器译文引文/);
  await page.screenshot({path:join(out,'machine-quote.png')});
  await page.getByText('回到引用片段').click();
  assert.match(await page.locator('main').innerText(),/机器译文/);assert.equal(await page.locator('blockquote').innerText(),translation);
  await page.getByText('阅读该版本片段').click();assert.equal(await page.locator('#t1').innerText(),translation);
  log.push({from:'machine translation citation',to:page.url(),target:'t1'});
  await ask('玄武岩陨石');assert.match(await page.locator('#answer-status').innerText(),/没有足够/);assert.equal(await page.locator('#answer-claims blockquote').count(),0);
  await page.locator('#query').fill('玄武岩陨石');await page.locator('#search-submit').click();
  await page.getByText(/没有找到当前可展示的匹配/).waitFor();
  await writeFile(join(out,'reader.json'),JSON.stringify({scope:'local served development components with synthetic data',served,log,
    sourceText:second,machineTranslation:translation,machineLabelShown:true,lowEvidence:true,zeroResults:true},null,2)+'\n');
}finally{await browser.close();db.close();}
