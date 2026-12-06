import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

const output=process.argv[2];assert.ok(output,'Supply a development recording directory');
await mkdir(output,{recursive:true});
const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const temp=await mkdtemp(join(tmpdir(),'summit-frames-'));
const origin='http://dharmagate.local',frames=[],writes=[],checks=[];
try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  await ctx.route('**/*',async route=>{
    const r=route.request();assert.equal(new URL(r.url()).origin,origin);
    const reply=await app.fetch(new Request(r.url(),{headers:{'accept-encoding':'identity'}}));
    await route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
  });
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p);
  await p.goto(origin+'/monastery/earth?lang=en');
  await p.locator('#DG-01 [data-directory-prototype]').tap();
  await p.locator('[data-walk-summit-gate]').tap();await p.locator('#campus-start').tap();
  const canvas=p.locator('#campus-canvas'),still=p.locator('#summit-static-particles');
  await canvas.waitFor();await p.locator('#walk-skip').tap();await p.locator('#campus-quality').selectOption('low');
  const canvasTop=()=>canvas.evaluate(c=>c.scrollIntoView({block:'start'}));
  await canvasTop();
  async function state(label){
    await p.waitForTimeout(190);
    const row=await canvas.evaluate(c=>{
      const gl=c.getContext('webgl'),program=gl.getParameter(gl.CURRENT_PROGRAM);
      const uniform=n=>gl.getUniform(program,gl.getUniformLocation(program,n));
      return {camera:[...uniform('camera')],pitch:uniform('pitch'),eye:uniform('eye'),ground:Number(c.dataset.ground),phase:uniform('gatePhase'),stage:document.querySelector('#emei-gate-side').dataset.stage};
    });
    checks.push({label,...row});return row;
  }
  async function touch(type,x,y){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]});}
  async function move(direction,until){
    await canvasTop();const box=await p.locator('#touch-walk').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await touch('touchStart',x,y);await touch('touchMove',x,y-direction*31);
    try{await p.waitForFunction(({direction,until})=>direction*(Number(document.querySelector('#campus-canvas').dataset.z)-until)<=0,
      {direction,until},{timeout:120000});}finally{await touch('touchEnd');}
  }
  async function snap(name){await canvas.screenshot({path:join(output,name+'.png')});}
  cdp.on('Page.screencastFrame',e=>{
    const name='frame-'+String(frames.length).padStart(5,'0')+'.jpg';
    frames.push({name,t:e.metadata.timestamp});
    writes.push(writeFile(join(temp,name),Buffer.from(e.data,'base64')));
    void cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});
  });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:82,maxWidth:390,maxHeight:844,everyNthFrame:2});
  const far=await state('far');assert.equal(far.stage,'far');await snap('far');
  await move(1,-4.1);const near=await state('near');assert.equal(near.stage,'near');assert.ok(near.phase>0);await snap('near');
  await still.check();await canvasTop();const fixed=await state('manual-static');assert.equal(fixed.phase,0);
  await snap('near-static');const stationary=await canvas.screenshot();await p.waitForTimeout(300);assert.ok(stationary.equals(await canvas.screenshot()));
  await move(1,-9.0);const inside=await state('crossed');assert.equal(inside.stage,'crossed');assert.equal(inside.phase,0);await snap('crossed');
  await move(-1,-4.0);assert.equal((await state('step-back')).stage,'near');
  await still.uncheck();await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>document.querySelector('#summit-static-particles').disabled);assert.ok(await still.isDisabled());assert.ok(await still.isChecked());
  await move(1,-9.0);const reduced=await state('system-reduced-crossing');assert.equal(reduced.phase,0);assert.equal(reduced.stage,'crossed');
  for(const row of checks){assert.equal(row.camera[2],far.camera[2]);assert.equal(row.pitch,far.pitch);assert.ok(Math.abs(row.eye-row.ground-1.5)<.0001);}
  await cdp.send('Page.stopScreencast');await Promise.all(writes);assert.ok(frames.length>10);
  const list=frames.map((f,i)=>"file '"+f.name+"'"+(i+1<frames.length?'\nduration '+Math.max(.01,frames[i+1].t-f.t):'')).join('\n');
  await writeFile(join(temp,'timeline.txt'),list+'\n');
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','concat','-safe','0','-i',join(temp,'timeline.txt'),'-vf','scale=390:844:force_original_aspect_ratio=decrease,pad=390:844:(ow-iw)/2:(oh-ih)/2','-pix_fmt','yuv420p',join(output,'summit-walk.mp4')]);
  // Return to the near side and walk past the left post, outside the opening. Leave the raised landing via its accessible incline.
  await move(-1,7);await canvas.focus();
  await p.keyboard.down('a');
  try{await p.waitForFunction(()=>Number(document.querySelector('#campus-canvas').dataset.x)<-2.75);}
  finally{await p.keyboard.up('a');}
  await move(1,-9.1);const bypass=await state('left-side bypass');
  assert.ok(bypass.camera[0]<-2.6);assert.notEqual(bypass.stage,'crossed');
  const result={scope:'development Chromium touch emulation, SwiftShader; original summit walk',version:browser.version(),viewport:'390x844',frames:frames.length,seconds:frames.at(-1).t-frames[0].t,checks};
  await writeFile(join(output,'result.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}finally{await browser.close();await rm(temp,{recursive:true,force:true});}
