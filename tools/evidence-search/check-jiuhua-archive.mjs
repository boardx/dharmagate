// Supply the selected archive’s CBETA XML from the pinned revision for this local noncommercial exercise.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';

const [xml,output,siteId='DG-05']=process.argv.slice(2);
if(!xml||!output)throw Error('Usage: node check-jiuhua-archive.mjs SOURCE.xml OUTPUT [DG-78|DG-70|DG-68|DG-60|DG-05|DG-08|DG-11|DG-15|DG-17|DG-31|DG-50|DG-53]');
const cases={
  'DG-78':{id:'T20n1060',hash:'a34b0fc4e2f215868c75315eb334402ebdd416c49ee2506692b8be86d9cd0f72',blob:'20d0df35efbf8a7bcd3927bba83f2b93a13ad12a',line:'0106c05',marker:'nantien',position:[-(34+28/60),150+50/60+55/3600],ref:'nantien-wikidata',sources:['nantien-about','nantien-visit','nantien-plan','nantien-wikidata','nantien-front','nantien-compassion']},
  'DG-70':{id:'T08n0251',hash:'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',blob:'944932ce1bc632abc97a4a9c38e7db450d24b59f',line:'0848c09',marker:'tassajara',position:[36.2335,-121.5503],ref:'tassajara-location',sources:['tassajara-sfzc','tassajara-arrival','tassajara-location']},
  'DG-68':{id:'T08n0251',hash:'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',blob:'944932ce1bc632abc97a4a9c38e7db450d24b59f',line:'0848c07',marker:'rikon',position:[47.43659,8.80269],ref:'rikon-osm',sources:['rikon-institute','rikon-lucerne','rikon-osm']},
  'DG-53':{id:'T08n0251',hash:'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',blob:'944932ce1bc632abc97a4a9c38e7db450d24b59f',line:'0848c15',marker:'eiheiji',position:[36.05569,136.35607],ref:'eiheiji-osm',sources:['eiheiji-soto','eiheiji-jta','eiheiji-osm']},
  'DG-60':{id:'T08n0251',hash:'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',blob:'944932ce1bc632abc97a4a9c38e7db450d24b59f',line:'0848c16',marker:'erdene',position:[47+12/60+13/3600,102+50/60+27/3600],ref:'erdene-summary',sources:['erdene-landscape','erdene-summary','erdene-plan']},
  'DG-50':{id:'T08n0251',hash:'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',blob:'944932ce1bc632abc97a4a9c38e7db450d24b59f',line:'0848c06',marker:'kekloksi',position:[5.39972,100.27389],ref:'kekloksi-osm',sources:['kekloksi-penang','kekloksi-osm']},
  'DG-31':{id:'T14n0452',hash:'5b5d55c6a7a68f0b6ad533faa4bed42b08428780671e3dfe83b78aadd1bb595e',blob:'2617a48b92762222a7144f1b5fe515683e74f665',line:'0419c14',marker:'thiksey',position:[34.05655,77.66675],ref:'thiksey-osm',sources:['thiksey-leh','thiksey-tourism','thiksey-osm']},
  'DG-05':{id:'T13n0412',hash:'3f53b4227bb493661171b1c795c6eaa54ad8497333b5220d603167903be32113',blob:'8d2a65c485317e6b9f0080e1594a753799e2e1ab',line:'0777c12',marker:'jiuhua',position:[30.48333,117.8],ref:'jiuhuajie-geonames',sources:['dila-huacheng','chizhou-geopark','jiuhuajie-geonames']},
  'DG-11':{id:'T47n1988',hash:'7f095758fe1ec81e8d90d4a1e4225c408c5c911a27caed5a53054de7198aa39c',blob:'e8f4e252236e57f38d002913929c5bab753b2fff',line:'0545a18',marker:'yunmen',position:[24.8097,113.30701],ref:'yunmen-osm',sources:['shaoguan-yunmen','yunmen-steles','yunmen-osm']},
  'DG-15':{id:'T14n0452',hash:'5b5d55c6a7a68f0b6ad533faa4bed42b08428780671e3dfe83b78aadd1bb595e',blob:'2617a48b92762222a7144f1b5fe515683e74f665',line:'0418b06',marker:'lingyin',position:[30.2428,120.0968],ref:'lingyin-osm',sources:['lingyin-carvings','hangzhou-lingyin','lingyin-osm','feilai-osm']},
  'DG-17':{id:'T14n0456',hash:'844e14e9ba7dd2397a6e6df6de63c0015d1b8364cf6579125031e8e74bc2561d',blob:'27a52fbf2210e0295cd9b0e63d8442fd71cd955c',line:'0433b19',marker:'jizu',position:[25.9739,100.35849],ref:'jizu-peak-osm',sources:['jizu-binchuan','jizu-tradition','jizu-peak-osm']},
  'DG-08':{id:'T08n0235',hash:'45c5103fa03a6f12338cb7c5680a7b9a82e034c661ea9687e4b9f99540adea55',blob:'57be3e4c93ac8a01f73a7fb8951d21cbaee7c866',line:'0748c20',marker:'shaolin',position:[34+30/60+26.06/3600,112+56/60+7.85/3600],ref:'shaolin-nomination',sources:['UNESCO-WHC-1305-maps','shaolin-nomination','zhengzhou-chuzu','zhengzhou-shaolin']}
};
const spec=cases[siteId];if(!spec)throw Error('Unknown archive');
const {id}=spec,sourceCommit='8ebac86d00719479db5777dc6cd77ba111c3067a',raw=await readFile(xml,'utf8');
const sha=createHash('sha256').update(raw).digest('hex');assert.equal(sha,spec.hash);
const converter=fileURLToPath(new URL('../canon/tei-reader.py',import.meta.url));
const doc=JSON.parse(execFileSync('python',['-c',[
  'import json,runpy,sys',
  'convert=runpy.run_path(sys.argv[1])["convert"]',
  'print(json.dumps(convert(open(sys.argv[2],"rb").read(),sys.argv[4],sys.argv[5],sys.argv[3])))'
].join('\n'),converter,xml,sourceCommit,"T/"+id.slice(0,3)+"/"+id+".xml",spec.blob]));
assert.deepEqual(doc.qualityWarnings,[]);
const licenseNotice='Available for non-commercial use when distributed with this header intact.';
assert.ok(doc.sourceHeaderXml.includes(licenseNotice));
const objects=new Map(),reader=localCanonLibrary({id,raw,doc,licenseNotice,edition:{sourceCommit},objects,bucket:{get(key){
  const bytes=objects.get(key);return bytes&&{size:bytes.length,body:new Blob([bytes]).stream()};
}}});
const app=createMonasteryEntry({async fetch(request){return await reader.fetch(request)||new Response(null,{status:404});}},{enabled:true});
const origin='https://dharmagate.us',line=doc.lines.find(l=>l.locator===spec.line);
const contract=await (await app.fetch(new Request(origin+'/monastery/earth/globe-contract.json'),{},{})).json();
const coordinate=contract.sites.find(r=>r.siteId===siteId);
assert.equal(coordinate.horizontal.longitude,spec.position[1]);assert.equal(coordinate.horizontal.latitude,spec.position[0]);
assert.equal(coordinate.horizontal.source.id,spec.ref);
await mkdir(output,{recursive:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
  for(const [lang,width] of [['zh',1000],['en',390]]){
    const ctx=await browser.newContext({viewport:{width,height:820}});
    await ctx.route('**/*',async route=>{
      const req=route.request();assert.equal(new URL(req.url()).origin,origin);
      const res=await app.fetch(new Request(req.url(),{headers:await req.allHeaders()}),{},{});
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    const page=await ctx.newPage();
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q='+siteId);
    await page.locator('#'+siteId+' [data-site-primary]').click();
    await page.locator('[data-visit-type="archive"]').waitFor();assert.equal(await page.locator('#campus-start').count(),0);
    for(const key of spec.sources)assert.equal(await page.locator('#source-'+key).count(),1);
    const archive=page.url(),tabPromise=ctx.waitForEvent('page');
    await page.locator('[data-'+spec.marker+'-reading] a[target="_blank"]').click();
    const tab=await tabPromise;
    await tab.waitForFunction(key=>document.activeElement.id===key,line.id);
    assert.ok((await tab.locator('[id="'+line.id+'"]').innerText()).includes(line.text));
    await tab.screenshot({path:join(output,lang+'-reading.png')});
    await tab.close();await page.bringToFront();assert.equal(page.url(),archive);
    await page.locator('main nav a[href$="#'+siteId+'"]').first().click();
    await page.locator('#'+siteId).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('q'),siteId);
    await writeFile(join(output,lang+'.json'),JSON.stringify({lang,width,archive,returned:page.url(),coordinate,sourceCommit,sha,line:line.id,scene:'archive'},null,2));
    await ctx.close();
  }
}finally{await browser.close();}
