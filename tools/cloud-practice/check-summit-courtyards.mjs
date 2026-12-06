import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const output=process.argv[2];assert.ok(output,'Supply an evidence directory');
await mkdir(output,{recursive:true});
const origin='http://dharmagate.local',app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const sessions=[];
try{
  for(const touch of [false,true]){
    const size=touch?{width:390,height:844}:{width:1000,height:760};
    const ctx=await browser.newContext({viewport:size,isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
    await ctx.addInitScript(()=>{
      const proto=WebGLRenderingContext.prototype,live=new Map();
      for(const name of ['Program','Shader','Buffer','Texture']){
        const made=proto['create'+name],deleted=proto['delete'+name],set=new Set();
        live.set(name,set);
        proto['create'+name]=function(...args){
          const object=made.apply(this,args);
          if(object&&this.canvas.id==='campus-canvas')set.add(object);
          return object;
        };
        proto['delete'+name]=function(object){const result=deleted.call(this,object);set.delete(object);return result};
      }
      window.walkObjects=()=>Object.fromEntries([...live].map(([kind,set])=>[kind,set.size]));
    });
    await ctx.route('**/*',async route=>{
      const req=route.request();assert.equal(new URL(req.url()).origin,origin);
      const res=await app.fetch(new Request(req.url(),{headers:{'accept-encoding':'identity'}}));
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p),act=control=>touch?control.tap():control.press('Enter');
    await p.goto(origin+'/monastery/earth?lang='+(touch?'zh':'en'));
    await act(p.locator('#DG-01 [data-directory-prototype]'));await act(p.locator('[data-walk-summit-gate]'));
    const select=p.locator('#campus-quality'),canvas=p.locator('#campus-canvas'),panel=p.locator('#summit-zones');
    await select.waitFor();assert.ok(!await canvas.isVisible());
    await select.selectOption('low');await act(p.locator('#campus-start'));await canvas.waitFor();await act(p.locator('#walk-skip'));
    const state=()=>canvas.evaluate(c=>{
      const gl=c.getContext('webgl'),pose=gl.getUniform(gl.getParameter(gl.CURRENT_PROGRAM),gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'camera'));
      const rect=c.getBoundingClientRect();
      const visible=Math.max(0,Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top))/rect.height;
      return {focused:document.activeElement===c,visible,live:walkObjects(),x:pose[0],z:pose[1],yaw:pose[2],side:document.querySelector('#emei-gate-side').dataset.side,
        passage:document.querySelector('#emei-gate-side').dataset.stage,zone:document.querySelector('#summit-zones').dataset.zone,
        ratio:c.width/c.clientWidth};
    });
    const actual=[];
    async function jump(zone){
      const b=panel.locator('[data-summit-zone="'+zone+'"]');
      await b.scrollIntoViewIfNeeded();
      await act(b);const payload=await state();
      assert.ok(payload.focused);
      assert.equal(payload.zone,zone);assert.equal(await b.getAttribute('aria-pressed'),'true');
      assert.ok(Math.abs(payload.x-Number(await b.getAttribute('data-x')))<.001);
      assert.ok(Math.abs(payload.z-Number(await b.getAttribute('data-z')))<.001);
      assert.ok(payload.ratio<.8);
      if(!process.argv.includes('--baseline-focus'))assert.ok(payload.visible>.98,JSON.stringify(payload));
      return payload;
    }
    async function drive(dir,to){
      const key={north:'w',south:'s',east:'d',west:'a'}[dir];
      if(touch){
        await canvas.evaluate(c=>c.scrollIntoView({block:'start'}));
        const box=await p.locator('#touch-walk').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
        const dx=dir==='east'?31:dir==='west'?-31:0,dy=dir==='north'?-31:dir==='south'?31:0;
        for(const [type,ox,oy] of [['touchStart',0,0],['touchMove',dx,dy]])await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[{id:1,x:x+ox,y:y+oy}]});
      }else{await canvas.focus();await p.keyboard.down(key);}
      try{
        await p.waitForFunction(({dir,to})=>{
          const v=document.querySelector('#campus-canvas').dataset;
          return dir==='north'?+v.z<=to:dir==='south'?+v.z>=to:dir==='east'?+v.x>=to:+v.x<=to;
        },{dir,to},{timeout:80000});
      }finally{
        if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.keyboard.up(key);
      }
      await p.waitForTimeout(200);return state();
    }
    if(process.argv.includes('--baseline-focus')){
      const measurement=await jump('tea');
      console.log(JSON.stringify({input:touch?'touch':'keyboard',size,...measurement}));
      await ctx.close();continue;
    }
    const entrance=await state();assert.ok(entrance.z>10);
    await drive('north',-6.5);
    for(let n=1;n<=5;n++){
      const start=await state();assert.equal(start.zone,'gate');assert.notEqual(start.passage,'crossed');
      const crossed=await drive('north',-11.55);
      assert.equal(crossed.zone,'court');assert.equal(crossed.passage,'crossed');
      let walked;
      if(n===1){
        const hall=await drive('north',-17);assert.equal(hall.zone,'hall');
        const back=await drive('south',-12.2);assert.equal(back.zone,'court');
        const tea=await drive('east',4.85);assert.equal(tea.zone,'tea');
        await canvas.screenshot({path:join(output,(touch?'touch':'keyboard')+'-tea.png')});
        walked={hall,back,tea};
      }
      const jumps={};for(const id of ['hall','tea','court','gate'])jumps[id]=await jump(id);
      await act(p.locator('#campus-close'));
      const closed=await canvas.evaluate(c=>({dimensions:[c.width,c.height],focus:document.activeElement.id,objects:walkObjects()}));
      assert.deepEqual(closed.dimensions,[1,1]);assert.equal(closed.focus,'campus-start');
      assert.ok(Object.values(closed.objects).every(count=>count===0),JSON.stringify(closed));
      await act(p.locator('#campus-start'));await canvas.waitFor();
      const resumed=await state();
      assert.equal(await select.inputValue(),'low');
      assert.equal(resumed.zone,'gate');assert.ok(resumed.focused&&resumed.visible>.98);
      assert.ok(resumed.live.Buffer>0&&resumed.live.Texture>0&&resumed.live.Program===1);
      for(const key of ['x','z','yaw'])assert.equal(resumed[key],jumps.gate[key]);
      actual.push({n,start,crossed,walked,jumps,closed,resumed});
    }
    await act(p.locator('#campus-close'));assert.ok(!await canvas.isVisible());
    sessions.push({input:touch?'Chromium CDP touch':'keyboard',size,entrance,lowBeforeStart:true,rounds:actual});
    await writeFile(join(output,touch?'touch.json':'keyboard.json'),JSON.stringify(sessions.at(-1),null,2)+'\n');
    console.log(JSON.stringify({input:sessions.at(-1).input,rounds:actual.length,physicalCrossings:actual.length,explicitJumps:actual.length*4,walkedAllFour:true}));
    await ctx.close();
  }
}finally{await browser.close();}
