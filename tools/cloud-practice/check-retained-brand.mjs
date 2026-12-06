// Browser regression for a supplied home with active scripts and inert templates.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startPreview} from './preview.mjs';
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const title='旧首页',literal='<main></main></head>';
const source='<html lang="zh-CN"><head><script>window.legacyHome='+JSON.stringify(literal)+'</script></head><body>'+
 '<template><main>模板</main></template><main><h1>'+title+'</h1><a href="/zh/practice">修学</a></main></body></html>';
const results=[];
async function check(html,{width,expectBrand,csp=false}){
 const host=await startPreview({port:0,worldLandingHtml:html,brandEntry:true});
 const page=await browser.newPage({viewport:{width,height:width===320?568:900}});
 try{
  const response=await page.goto(host.url+'/');
  const nav=page.locator('main > nav[data-dg-brand-entry]');
  assert.equal(await nav.count(),Number(expectBrand));
  assert.equal(await page.evaluate(()=>window.legacyHome),csp?undefined:literal);
  assert.equal(await page.getByRole('heading',{name:title}).count(),1);
  assert.equal(await page.getByRole('link',{name:'修学'}).count(),1);
  if(expectBrand){
    const card=nav.locator('a').first();
    const style=await card.evaluate(a=>{
      const s=getComputedStyle(a);
      return {ink:s.color,paper:s.backgroundColor,gold:s.borderTopColor,arch:s.borderTopLeftRadius,rightArch:s.borderTopRightRadius,
       foot:s.borderBottomRightRadius,columns:getComputedStyle(a.parentElement).gridTemplateColumns,
       lastCardBottom:a.parentElement.lastElementChild.getBoundingClientRect().bottom,firstImageWidth:a.querySelector('img').getBoundingClientRect().width};
    });
    assert.deepEqual([style.ink,style.paper,style.gold],['rgb(32, 60, 49)','rgb(247, 241, 227)','rgb(151, 119, 70)']);
    assert.equal(style.arch,style.rightArch);assert.ok(parseFloat(style.arch)>parseFloat(style.foot));assert.ok(style.lastCardBottom<page.viewportSize().height);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');await cdp.send('CSS.enable');
    const {root}=await cdp.send('DOM.getDocument');
    const fonts={};
    for(const tag of ['strong','small']){
      const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-dg-brand-entry] '+tag});
      const {fonts:used}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
      fonts[tag]=used.filter(f=>f.glyphCount>0).map(f=>f.familyName);
    }
    await cdp.detach();
    assert.ok(fonts.strong.some(name=>name.includes('Noto Serif CJK')));assert.ok(fonts.small.some(name=>name.includes('Noto Sans CJK')));
    results.push({width,...style,fonts});
  }else{
    assert.equal(await page.locator('link[href$="brand/entry.css"]').count(),0);
    assert.equal(await page.locator('main a[data-world-entry]').count(),1);
    results.push({width,cspPreserved:true,legacyScriptBlocked:true,textEntry:true});
  }
  return await response.text();
 }finally{await page.close();await host.close();}
}
try{
 const once=await check(source,{width:320,expectBrand:true});
 assert.equal(await check(once,{width:1440,expectBrand:true}),once);
 await check(source.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'">'),{width:320,expectBrand:false,csp:true});
 console.log(JSON.stringify({results,retainedHomeUnchangedOnReentry:true}));
}finally{await browser.close();}
