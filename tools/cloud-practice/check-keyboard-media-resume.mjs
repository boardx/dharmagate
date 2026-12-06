import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';
import {startStewardPreview} from './steward-preview.mjs';

const out=process.argv[2];
assert.ok(out,'Supply a JSON output file');
const dir=await mkdtemp(join(tmpdir(),'dg-keyboard-media-'));
let host,browser;
try{
  await provisionDevelopmentAccounts(join(dir,'credentials'));
  host=await startStewardPreview({credentialFile:join(dir,'credentials/bindings.json')});
  browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const cases=[];
  for(const width of [1024,390]){
    const context=await browser.newContext({viewport:{width,height:844}});
    const page=await context.newPage();
    async function reach(selector){
      for(let i=0;i<45;i++){
        if(await page.evaluate(selector=>document.activeElement.matches(selector),selector))return;
        await page.keyboard.press('Tab');
      }
      throw Error('Keyboard did not reach '+selector);
    }
    async function follow(selector,destination){
      await reach(selector);
      await Promise.all([page.waitForURL(host.origin+destination),page.keyboard.press('Enter')]);
    }
    const item='/practice/media/recorded-bowl-struck';
    await page.goto(host.origin);
    await follow('a[href="/practice/media"]','/practice/media');
    await follow('a[href="'+item+'"]',item);
    await page.waitForFunction(()=>document.querySelector('audio').readyState>=2);
    await reach('#remember');await page.keyboard.press('Space');
    assert.equal(await page.locator('#remember').isChecked(),true);
    await page.reload();
    await reach('#player');await page.keyboard.press('Space');
    await page.waitForFunction(()=>!player.paused&&player.currentTime>.25,{},{timeout:5000});
    await page.keyboard.press('Space');
    await page.waitForFunction(()=>player.paused);
    const position=await page.locator('audio').evaluate(el=>el.currentTime);
    await page.reload();
    await page.locator('#resume').waitFor();
    await reach('#resume');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('#resume').hidden);
    const state=await page.evaluate(()=>({active:document.activeElement.id||document.activeElement.tagName,
      paused:player.paused,time:player.currentTime}));
    cases.push({width,position,...state});
    await writeFile(out,JSON.stringify(cases,null,2)+'\n');
    assert.equal(state.active,'player');
    assert.ok(state.paused&&Math.abs(state.time-position)<0.1);
    await page.keyboard.press('Space');
    await page.waitForFunction(t=>!player.paused&&player.currentTime>t+.1,position,{timeout:5000});
    await context.close();
  }
}finally{await browser?.close();await host?.close();await rm(dir,{recursive:true,force:true});}
