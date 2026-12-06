// Local exercise using a caller-supplied copy of the pinned Bilara chapter.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
const [chapter,output,siteId='DG-21']=process.argv.slice(2);
if(!chapter||!output)throw Error('Usage: node check-jinghong-reading.mjs CHAPTER.json OUTPUT [DG-74|DG-65|DG-21|DG-35|DG-38|DG-42|DG-47]');
const records={
  'DG-74':{key:'birken',anchor:'birken-verses',reading:'metta',segments:['snp1.8:7.1','snp1.8:7.2','snp1.8:7.3','snp1.8:7.4','snp1.8:8.1','snp1.8:8.2','snp1.8:8.3','snp1.8:8.4'],sha:'0c7dc7cd588a66bfe800a52bc10636ceecb96f62d7106a59c29601c86d29d272',sources:['birken-directions','birken-day-visit','birken-osm','birken-teachings']},
  'DG-65':{key:'frohnau',visitType:'text',anchor:'frohnau-verse',reading:'dhp-182',numbers:[182],sources:['frohnau-history','frohnau-berlin','frohnau-map']},
  'DG-47':{key:'tuhieu',anchor:'tuhieu-passage',reading:'mn118-breath',segments:['mn118:17.2','mn118:18.1','mn118:18.2'],sha:'65eeb3cb1e395fa4aa103928c2262e2f50bad8d76b197534746e161ef988c15c',sources:['tuhieu-culture','tuhieu-plum','tuhieu-location']},
  'DG-42':{key:'ayutthaya',anchor:'ayutthaya-verse',reading:'dhp-194',numbers:[194],sources:['ayutthaya-whc','ayutthaya-maps','ayutthaya-thailand']},
  'DG-38':{key:'umong',anchor:'umong-verse',reading:'dhp-185',numbers:[185],sources:['umong-cmu','umong-guide','umong-osm']},
  'DG-21':{key:'jinghong',anchor:'jinghong-verse',reading:'dhp-183',numbers:[183],sources:['neac-zongfo','zongfo-osm']},
  'DG-35':{key:'anuradhapura',anchor:'anuradhapura-verses',reading:'dhp-190-192',numbers:[190,191,192],sources:['anuradhapura-whc','anuradhapura-maps']},
};
const config=records[siteId];
assert.ok(config,'Unknown site: '+siteId);
const raw=await readFile(chapter),sha=createHash('sha256').update(raw).digest('hex');
assert.equal(sha,config.sha||'bd4b478b1b65d97165b24532ab64223ce2de3824dbbf1cddc65935757b645cc0');
const data=JSON.parse(raw),origin='https://dharmagate.us';
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
await mkdir(output,{recursive:true});
try{
  for(const [lang,width] of [['zh',1000],['en',390]]){
    const page=await browser.newPage({viewport:{width,height:780}});
    await page.route('**/*',async route=>{
      const req=route.request();assert.equal(new URL(req.url()).origin,origin);
      const res=await app.fetch(new Request(req.url(),{headers:await req.allHeaders()}),{},{});
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    await page.goto(origin+'/monastery/earth?lang='+lang+'&q='+siteId);await page.locator('#'+siteId+' [data-site-primary]').click();
    await page.locator('[data-visit-type="'+(config.visitType||'archive')+'"]').waitFor();assert.equal(await page.locator('#campus-start').count(),0);
    for(const key of config.sources)assert.equal(await page.locator('#source-'+key).count(),1);
    await page.locator('[data-'+config.key+'-read]').click();await page.locator('#'+config.anchor).waitFor();
    const lines=await page.locator('[lang="pi"] [data-segment]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.segment,n.textContent]));
    assert.deepEqual(lines,config.segments?config.segments.map(id=>[id,data[id].trimEnd()]):config.numbers.flatMap(n=>Object.entries(data).filter(([id])=>id.startsWith('dhp'+n+':') && !id.endsWith(':0')).map(([id,line])=>[id,line.trimEnd()])));
    await page.screenshot({path:join(output,lang+'.png')});
    await page.locator('[data-directory-language]').click();assert.equal(new URL(page.url()).searchParams.get('reading'),config.reading);
    await page.locator('[data-'+config.key+'-return]').click();assert.equal(new URL(page.url()).hash,'#'+config.key+'-guide');
    await page.locator('main nav a[href$="#'+siteId+'"]').first().click();assert.equal(new URL(page.url()).searchParams.get('q'),siteId);
    await writeFile(join(output,lang+'.json'),JSON.stringify({lang,width,sourceSHA256:sha,segments:lines.map(([key])=>key),returned:page.url()},null,2));
    await page.close();
  }
}finally{await browser.close();}
