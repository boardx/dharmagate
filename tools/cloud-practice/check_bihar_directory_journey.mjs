import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {startGlobePreview} from './globe-preview.mjs';

const [build,out]=process.argv.slice(2);
assert.ok(build&&out,'Supply the Cesium build and evidence folder.');
await mkdir(out,{recursive:true});
const host=await startGlobePreview({build});
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const cases=[];
try{
  for(const [lang,touch] of [['zh',true],['en',false]]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,javaScriptEnabled:!touch,viewport:{width:touch?390:1024,height:800}});
    const activate=async loc=>{
      const href=await loc.evaluate(a=>new URL(a.getAttribute('href'),document.baseURI).href);
      await Promise.all([page.waitForURL(href),touch?loc.tap():loc.press('Enter')]);
    };
    const directory='/monastery/earth?lang='+lang+'&q=DG-28&region=asia&view=text';
    await page.goto(host.origin+directory);
    await activate(page.locator('#DG-28 [data-rajgir-entry]'));
    assert.equal(new URL(page.url()).hash,'#rajgir-index');
    for(const id of ['venu','ajatashatru','ashokan','baithka','caves']){
      await activate(page.locator('svg a[href="#rajgir-'+id+'"]'));
      await activate(page.locator('[data-landmark-reading="'+id+'"]'));
      assert.match(await page.locator('blockquote').innerText(),/ambavane/);
      await activate(page.locator('[data-directory-language]'));
      assert.equal(new URL(page.url()).searchParams.get('landmark'),id);
      await activate(page.locator('[data-directory-language]'));
      await activate(page.locator('[data-bihar-return]'));
      assert.equal(new URL(page.url()).hash,'#rajgir-'+id);
      assert.equal(new URL(page.url()).searchParams.get('q'),'DG-28');
      cases.push({lang,touch,place:'Rajgir',landmark:id,returned:'#rajgir-'+id});
    }
    await page.locator('[aria-labelledby=rajgir-index]').screenshot({path:join(out,lang+'-rajgir.png')});
    await activate(page.locator('[data-trail-entry=baithka]'));
    for(const stop of ['baithka','caves']){
      const figure=page.locator('[data-rajgir-geometry="'+stop+'"]');
      const initial=await figure.innerHTML();
      await figure.screenshot({path:join(out,lang+'-'+stop+'-oblique.png')});
      await activate(page.locator('[data-trail-view]'));
      assert.notEqual(await figure.innerHTML(),initial);
      assert.equal(new URL(page.url()).searchParams.get('trail'),stop+'-plan');
      await activate(page.locator('[data-trail-reading]'));
      await activate(page.locator('[data-directory-language]'));
      await activate(page.locator('[data-directory-language]'));
      await activate(page.locator('[data-bihar-return]'));
      assert.equal(new URL(page.url()).searchParams.get('trail'),stop+'-plan');
      assert.equal(new URL(page.url()).hash,'#rajgir-scene');
      cases.push({lang,touch,scene:stop,readingReturn:stop+'-plan',source:'ASI §3.2 p.45'});
      await activate(page.locator('[data-trail-next]'));
    }
    await activate(page.locator('a[href$="#rajgir-trail"]'));
    await activate(page.locator('a[href="#bihar-nalanda"]'));
    await activate(page.locator('a[href*="/campus?"][href*="fromArea=nalanda"]').first());
    await activate(page.locator('main nav a').filter({hasText:lang==='zh'?'English':'中文'}).first());
    await activate(page.locator('main nav a').filter({hasText:lang==='zh'?'中文':'English'}).first());
    await activate(page.locator('nav a[href*="#bihar-nalanda"]'));
    assert.equal(new URL(page.url()).hash,'#bihar-nalanda');
    await activate(page.locator('[data-bihar-read=nalanda]'));
    assert.match(await page.locator('blockquote').innerText(),/nāḷandāyaṁ/);
    await activate(page.locator('[data-bihar-return]'));
    await activate(page.locator('nav a[href*="#DG-28"]').first());
    assert.equal(new URL(page.url()).hash,'#DG-28');
    await activate(page.locator('#DG-28 [data-site-primary]'));
    assert.ok(new URL(page.url()).pathname.endsWith('/campus'));
    await activate(page.locator('[data-directory-return]'));
    assert.equal(new URL(page.url()).hash,'#DG-28');
    cases.push({lang,touch,place:'Nalanda',reading:'DN 11',guideReturn:'#bihar-nalanda',directoryReturn:'#DG-28'});
    await page.close();
  }
  const p=await browser.newPage();
  await p.goto(host.origin+'/preview/globe?lang=en&q=DG-28&region=asia&view=text');
  await p.locator('#sites button[data-site=DG-28]').click();
  await p.locator('[data-site-primary=DG-28]').click();
  await p.locator('[data-map-return]').click();
  const dest=new URL(p.url());
  for(const [key,value] of Object.entries({site:'DG-28',lang:'en',view:'text',q:'DG-28',region:'asia'}))
    assert.equal(dest.searchParams.get(key),value);
  for(const context of ['landmark=wrong','landmark=caves&landmark=venu']){
    await p.goto(host.origin+'/monastery/earth/sites/DG-28?lang=en&reading=rajgir&'+context);
    assert.match(await p.locator('[data-bihar-return]').getAttribute('href'),/#bihar-rajgir$/);
  }
  await writeFile(join(out,'journeys.json'),JSON.stringify({chromium:browser.version(),cases,mapReturn:
    Object.fromEntries([...dest.searchParams].filter(([k])=>k!=='mapState'))},null,2));
  console.log('Ten landmark readings, two campus and directory journeys, a text-map return and bounded deep links passed.');
}finally{await browser.close();await host.close();}
