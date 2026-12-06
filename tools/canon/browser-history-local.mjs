import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';
const books=JSON.parse(await readFile(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url)));
const app=createOriginalsApplication({books}),origin='https://local.invalid';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 await page.route('**/*',async route=>{
   const path=route.request().url();assert.equal(new URL(path).origin,origin);
   const response=await app.fetch(new Request(path));
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 await page.goto(origin+'/canon/originals');
 await page.getByRole('link',{name:/兩部漢文短本/}).click();
 for(const [edition,locator,oldLine] of [['T08n0250','0847c10',89],['T08n0251','0848c06',150]]){
   await page.getByRole('link',{name:'正文起首 · '+locator}).click();
   const current=page.url();
   await page.getByRole('link',{name:'2024R3'}).click();
   assert.ok(page.url().includes('0d38ba58fa679383cc2208ecaebec5af18b78304'));
   const target=await page.getByRole('link',{name:'在固定版本的原件查看此行'}).getAttribute('href');
   assert.ok(target.endsWith(edition+'.xml#L'+oldLine));
   await page.screenshot({path:process.argv[2]+'/'+edition+'-history.png'});
   await page.getByRole('link',{name:'本館固定版本'}).click();assert.equal(page.url(),current);
   await page.getByRole('link',{name:'兩部漢文短本',exact:true}).click();
 }
 console.log('Both fixed citations visited through catalogue; 2024R3 source rows 89 and 150; current URLs restored.');
}finally{await browser.close();}
