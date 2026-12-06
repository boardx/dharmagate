// Optional loopback fault probes for check-earth-rollback.mjs.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

export async function directoryAsset(origin,inject){
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage();
    const missing='/monastery/earth/development-missing-directory-script.js';
    if(inject)await page.route('**/directory-interaction.js*',async route=>{
      const failure=await route.fetch({url:origin+missing});
      assert.equal(failure.status(),404);
      await route.fulfill({response:failure});
    });
    const loaded=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/directory-interaction.js'));
    await page.goto(origin+'/monastery/earth?lang=en');
    const asset=await loaded;
    assert.equal(asset.status(),inject?404:200);
    const ids=await page.locator('li[id^="DG-"]').evaluateAll(rows=>rows.map(r=>r.id));
    assert.equal(ids.length,81);assert.equal(new Set(ids).size,81);
    return {path:new URL(asset.url()).pathname+new URL(asset.url()).search,status:asset.status(),mapped:inject?missing:null,
      scriptSha256:inject?null:createHash('sha256').update(await asset.body()).digest('hex'),directoryIds:ids};
  }finally{await browser.close();}
}

export async function lobbyHandshake(root,wsPath,fixture,lobby,inject){
  const {WebSocket}=await import(pathToFileURL(wsPath).href);
  // Render this revision's recovered globe client inside its existing one-point synthetic map host.
  execFileSync(process.env.PYTHON||'python',['-c',
    'from pathlib import Path; import sys; import test_directory_history as d; Path(sys.argv[1]).write_text(d.DirectoryHistoryTest().gate_shell())',
    fixture],{cwd:join(root,'tools/cloud-practice')});
  const child=spawn(process.execPath,[join(root,'tools/cloud-practice/fixed-room-preview.mjs'),wsPath,fixture],
    {stdio:['ignore','pipe','inherit'],env:{...process.env,DG_FIXED_ROOM_LINK:'direct'}});
  const exited=once(child,'exit');
  const lines=createInterface({input:child.stdout});
  let peer,browser;
  try{
    const first=await lines[Symbol.asyncIterator]().next();
    assert.ok(!first.done,'fixed-room-preview did not start');
    const {origin}=JSON.parse(first.value);
    const {chromium}=createRequire(import.meta.url)('playwright');
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
    const page=await browser.newPage();
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+lobby);
    const heading=page.locator('#sample-title');
    await page.waitForFunction(()=>document.querySelector('#sample-title')?.textContent==='Huazang Temple at the Golden Summit · Schematic gate');
    await page.locator('#room-join').waitFor({state:'visible'});
    const map={site:new URL(page.url()).searchParams.get('site'),point:new URL(page.url()).searchParams.get('point'),
      observation:await heading.innerText(),joinControlVisible:await page.locator('#room-join').isVisible()};
    const login=await fetch(origin+'/development/login',{method:'POST',headers:{origin}});
    assert.equal(login.status,200);
    const cookie=login.headers.getSetCookie()[0].split(';')[0];
    peer=new WebSocket(origin.replace('http:','ws:')+'/preview/globe/room',{origin,headers:{cookie},handshakeTimeout:5000});
    await once(peer,'open');
    const room=new URL(lobby,origin).searchParams.get('room');
    // Deliberately incompatible payload: the candidate client sends roomName, the original contract reads room.
    const frame=inject?{type:'join',roomName:room}:{type:'join',room};
    const reply=once(peer,'message',{signal:AbortSignal.timeout(5000)});
    peer.send(JSON.stringify(frame));
    const result=JSON.parse((await reply)[0].toString());
    assert.equal(result.type,inject?'error':'welcome');
    assert.equal(result.room,room);
    if(inject)assert.equal(result.code,'wrong_room');
    return {map,room,requestKeys:Object.keys(frame),reply:result.type,code:result.code??null};
  }finally{
    peer?.terminate();await browser?.close();lines.close();child.kill();await exited;
  }
}
