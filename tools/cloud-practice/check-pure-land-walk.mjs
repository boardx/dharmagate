import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHostedEvents} from '../../apps/web/src/operations-workbench/hosted-events.mjs';
import {fail} from '../../apps/web/src/operations-workbench/model.mjs';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const out=process.argv[2];assert.ok(out,'Supply an evidence directory');
await mkdir(out,{recursive:true});
const origin='http://dharmagate.local',earth=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const calendar=createHostedEvents({origin,clock:Date.now,principal:()=>fail(401,'LOGIN_REQUIRED'),
  store:{eventCalendar:async()=>[]},headers:{'content-type':'text/html; charset=utf-8'}});
const app=createRouter(earth,'<main><h1>DharmaGate</h1></main>',{worldEntry:true,operationsWorkbench:{fetch:calendar.handle}});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const results=[];
try{
  for(const [lang,mobile] of [['zh',true],['en',false]]){
    const ctx=await browser.newContext({viewport:{width:mobile?390:1024,height:800},hasTouch:mobile});
    await ctx.route('**/*',async route=>{
      const req=route.request();assert.equal(new URL(req.url()).origin,origin);
      const res=await app.fetch(new Request(req.url(),{method:req.method()}));
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin+'/?lang='+lang);
    await p.locator('[data-monastery-entry]').click();
    assert.equal(new URL(p.url()).pathname,'/monastery/earth');
    await p.goBack();
    await p.locator('[data-world-entry]').click();
    await p.locator('[data-main-return]').click();
    assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
    for(const selector of ['[data-world-entry]','[data-world-chapters]','#pure-land a','#walk-entry'])await p.locator(selector).click();
    const view=p.locator('#view'),pose=()=>view.evaluate(v=>({...v.dataset}));
    await view.focus();
    const initial=await pose();assert.equal(initial.point,'entrance');
    const btn=action=>p.locator('[data-move="'+action+'"]');
    const codes={forward:'ArrowUp',back:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
    async function start(action){
      if(!mobile){await p.keyboard.down(codes[action]);return;}
      await btn(action).scrollIntoViewIfNeeded();
      const b=await btn(action).boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
    }
    async function stop(action,cancel=false){
      if(!mobile){await p.keyboard.up(codes[action]);return;}
      await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    }
    async function turn(direction){
      if(mobile){
        await view.scrollIntoViewIfNeeded();
        const b=await view.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
        const touch=(type,offset)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:offset===null?[]:[{id:1,x:x+offset,y}]});
        await touch('touchStart',0);
        await touch('touchMove',direction*98);
        await touch('touchEnd',null);
      }else{
        // Native keyboard activation of the accessible turn control steps by .2 radians.
        for(let i=0;i<4;i++)await btn(direction<0?'left':'right').press('Enter');
        await view.focus();
      }
      const yaw=Number((await pose()).yaw);assert.ok(Math.abs(yaw-direction*.79)<.05,JSON.stringify({yaw,direction}));
    }
    const started=Date.now();
    await p.screenshot({path:join(out,lang+'-entrance.png')});
    await start('forward');
    await p.waitForFunction(()=>document.querySelector('#view').dataset.point==='net');
    const discoveryMs=Date.now()-started,near=await pose();
    await p.waitForFunction(()=>document.querySelector('#view').dataset.contact==='net');
    await p.waitForTimeout(250);const contact=await pose();
    await p.waitForTimeout(300);assert.equal((await pose()).z,contact.z);
    assert.ok(+contact.z>=.39&&+contact.z<.52);
    await stop('forward',mobile);
    assert.equal(await btn('forward').getAttribute('aria-pressed'),'false');
    await p.screenshot({path:join(out,lang+'-net.png')});
    assert.ok((await p.locator('#reading').getAttribute('href')).includes('observation=net'));
    await start('back');
    await p.waitForFunction(()=>document.querySelector('#view').dataset.point==='entrance');
    await stop('back');const walkedBack=await pose();
    await p.locator('#reset').click();assert.deepEqual(await pose(),initial);
    await turn(-1);await start('forward');
    await p.waitForFunction(()=>document.querySelector('#view').dataset.point==='trees');
    const trees=await pose();await stop('forward');
    await p.locator('#reading').click();assert.ok(await p.locator('blockquote').isVisible());
    const departure=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('dg.pure-land.reading-position')).pose);
    const readingURL=p.url(),recipient=await ctx.newPage();
    await recipient.goto(readingURL);
    await recipient.locator('[data-resume-walk]').click();
    assert.equal(await recipient.locator('#view').getAttribute('data-point'),'entrance');
    const notice=recipient.locator('[data-return-status]');
    const before=process.env.DG_WALK_RETURN_BEFORE==='1';
    assert.equal(await notice.isVisible(),!before);
    const arrivalNotice=before?null:await notice.innerText();
    if(!before){
      assert.match(arrivalNotice,mobile?/入口/:/entrance/);
      const recipientView=recipient.locator('#view');
      assert.equal(await recipientView.getAttribute('aria-describedby'),await notice.getAttribute('id'));
      assert.ok(await recipientView.evaluate(el=>el===document.activeElement));
    }
    await recipient.close();await p.bringToFront();
    // A different passage return in the same tab must not consume the valid bookmark.
    const foreign=new URL(await p.locator('[data-resume-walk]').getAttribute('href'),p.url());
    foreign.searchParams.set('walk','ab'.repeat(12));
    await p.goto(foreign.href);
    assert.equal(await view.getAttribute('data-point'),'entrance');
    const retained=await p.evaluate(()=>Boolean(sessionStorage.getItem('dg.pure-land.reading-position')));
    assert.equal(retained,!before);
    if(before){
      console.log(JSON.stringify({lang,freshTabAtEntrance:true,notice:false,originalReturnRetained:retained}));
      await ctx.close();continue;
    }
    await p.goto(readingURL);
    await p.locator('[data-resume-walk]').click();
    assert.equal(await p.locator('[data-return-status]').isVisible(),false);
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('dg.pure-land.reading-position')),null);
    const resumed=await pose();
    for(const key of ['x','z','yaw'])assert.equal(+resumed[key],departure[key]);
    assert.equal(resumed.point,'trees');assert.equal(await p.locator('#view').evaluate(el=>el===document.activeElement),true);
    await p.locator('#reading').click();
    await p.locator('[data-return]').click();assert.equal(new URL(p.url()).hash,'#trees');
    await p.locator('#walk-entry').click();assert.deepEqual(await pose(),initial);
    await view.focus();await turn(1);await start('forward');
    await p.waitForFunction(()=>document.querySelector('#view').dataset.point==='lotuses',null,{timeout:10000}).catch(async error=>{console.error(await pose(),await btn('forward').getAttribute('aria-pressed'));throw error;});
    const lotuses=await pose();await stop('forward');
    await p.locator('#reset').click();const back=await pose();assert.deepEqual(back,initial);
    await p.locator('main>a').first().click();assert.equal(new URL(p.url()).hash,'#walk-entry');
    assert.equal(await p.locator('.tree-row').count(),7);
    await p.goto(origin+'/world/events?lang='+lang+'&page=2');
    for(const selector of ['[data-world-chapters]','#pure-land a','#net','[data-return]','[data-return]','[data-calendar-return]']){
      await p.locator(selector).click();
    }
    assert.equal(new URL(p.url()).pathname,'/world/events');assert.equal(new URL(p.url()).searchParams.get('page'),'2');
    await p.locator('[data-world-chapters]').click();await p.locator('[data-main-return]').click();
    assert.equal(new URL(p.url()).pathname,'/');assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
    assert.deepEqual(errors,[]);
    results.push({lang,mobile,calendarPageRestored:2,arrivalNotice,foreignReturnPreservedBookmark:true,departure,resumed,initial,near,discoveryMs,contact,walkedBack,trees,lotuses,back,elapsedMs:Date.now()-started});
    await ctx.close();
  }
  await writeFile(join(out,'results.json'),JSON.stringify({scope:'local development Chromium, scripted inputs, zero recruited people',results},null,2)+'\n');
  if(process.env.DG_WALK_RETURN_BEFORE!=='1')console.log('Verified both chapter entries, three proximity observations, solid collision, touch cancellation, reset and exit.');
}finally{await browser.close();}
