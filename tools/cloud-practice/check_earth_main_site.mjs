// Local route integration: real library and originals handlers, recovered navigation, explicitly injected host responses.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createPublicPortalWorker} from '../../apps/web/src/portal-routes.mjs';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';
import {siteNavigation} from '../../apps/web/src/site-navigation.mjs';
import {accountAccessRecovery} from '../../apps/web/src/account-auth/access-recovery.mjs';

const out=process.argv[2];
if(!out)throw Error('Usage: node check_earth_main_site.mjs RESULT_JSON');
const origin='https://dharmagate.us';
const {chromium}=createRequire(import.meta.url)('playwright');
const books=JSON.parse(await readFile(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url)));
const originals=createOriginalsApplication({books});
const injectedHome=lang=>'<!doctype html><html lang="'+lang+'">'+siteNavigation('')+'<main><a href="/monastery?lang='+lang+'">Earth</a></main></html>';
const upstream=createPublicPortalWorker({async fetch(request){
  const p=new URL(request.url).pathname;
  if(p==='/zh'||p==='/en')return new Response(injectedHome(p.slice(1)),{headers:{'content-type':'text/html;charset=utf-8'}});
  if(p==='/account'||p==='/en/account')return accountAccessRecovery(request,new Response(null,{status:401}));
  if(p==='/zh/login'||p==='/en/login')return new Response('Injected sign-in endpoint',{headers:{'content-type':'text/plain'}});
  return await originals.fetch(request) || new Response(null,{status:404});
}},{unifiedNavigation:true});
const app=createMonasteryEntry(upstream,{enabled:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const page=await browser.newPage();
await page.route('**/*',async route=>{
  const req=route.request();
  if(new URL(req.url()).origin!==origin){await route.abort();return}
  const res=await app.fetch(new Request(req.url(),{method:req.method(),headers:req.headers()}),{},{});
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
});
try{
  const routes=[];
  for(const lang of ['zh','en']){
    await page.goto(origin+'/'+lang);
    await page.getByRole('link',{name:'Earth',exact:true}).click();
    await page.locator('#DG-23 [data-site-primary]').click();
    await page.locator('nav a[href*="#DG-23"]').first().click();
    assert.equal(new URL(page.url()).hash,'#DG-23');
    await page.locator('[data-main-site]').click();
    assert.equal(new URL(page.url()).pathname,'/'+lang);
    await page.goto(origin+(lang==='en'?'/en/account':'/account'));
    await page.locator('a[href="/'+lang+'/login"]').click();
    assert.equal(await page.locator('body').innerText(),'Injected sign-in endpoint');
    routes.push({lang,home:'/'+lang,site:'DG-23',signInPath:'/'+lang+'/login',signInHandler:'injected'});
  }
  await page.goto(origin+'/zh');
  await page.locator('a[href="/zh/library"]').first().click();
  await page.locator('a[href="/canon/originals"]').first().click();
  assert.equal(new URL(page.url()).pathname,'/canon/originals');
  await page.goBack();
  assert.equal(new URL(page.url()).pathname,'/zh/library');
  await writeFile(out,JSON.stringify({routes,library:{route:'/zh/library',originals:'/canon/originals',registeredEditions:books.map(b=>b.id)},
    host:'locally injected home with recovered siteNavigation',world:'full upstream world and session unavailable'},null,2)+'\n');
}finally{await browser.close()}
