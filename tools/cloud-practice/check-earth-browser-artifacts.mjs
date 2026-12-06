// node tools/cloud-practice/check-earth-browser-artifacts.mjs MAC_CHECKOUT WS_WRAPPER
// Starts only the bundled loopback development host. No deployment or provider API.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const [mac,ws]=process.argv.slice(2);
if(!mac||!ws)throw Error('Pass the extracted Mac checkout and a local ws/wrapper.mjs');
const root=fileURLToPath(new URL('../../',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const assets=[
  ['globe-preview-client','/preview/globe/local-map.js','d0b5ede3fb399f9a353cdde1770f0d7360e854266e00c1ed54a4b1fe8b9dd46e'],
  ['globe-voice-client','/preview/globe/globe-voice-client.js','f015ac6e8fb6ecdef262de4325fa3b34ce04bc00a45bf59e38e905c7421f375d'],
];
const child=spawn(process.execPath,[resolve(root,'tools/cloud-practice/fixed-room-preview.mjs'),resolve(ws)],{
  stdio:['ignore','pipe','inherit'],env:{PATH:process.env.PATH}
});
const closed=once(child,'close');
const lines=createInterface({input:child.stdout});
const timer=setTimeout(()=>child.kill(),15000);
try{
  const line=await lines[Symbol.asyncIterator]().next();
  assert(!line.done,'local host failed to start');
  const {origin}=JSON.parse(line.value);
  assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const fetchBytes=async route=>{
    const response=await fetch(origin+route,{redirect:'error',signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,200,route);
    return Buffer.from(await response.arrayBuffer());
  };
  const html=(await fetchBytes('/preview/globe?lang=en')).toString();
  const report=[];
  for(const [name,route,macSha256] of assets){
    const path='apps/web/src/earth/'+name+'.mjs';
    const [old,current,served]=await Promise.all([readFile(resolve(mac,path)),readFile(resolve(root,path)),fetchBytes(route)]);
    assert.equal(hash(old),macSha256,path+' in Mac checkout');
    assert.deepEqual(served,current,'served JS drifted from '+path);
    report.push({path,developmentRoute:route,macSha256,macBytes:old.length,servedSha256:hash(served),servedBytes:served.length});
  }
  assert(html.includes(assets[0][1]),'map page does not reference the measured route');
  const map=await fetchBytes(assets[0][1]);
  assert(map.includes(Buffer.from(assets[1][1])),'map does not reference voice route');
  console.log(JSON.stringify({macCommit:'02c7be342d79cbcdb19f20cf0958d5e2b5034893',report,
    source:'Mac browser source and actual loopback response bytes',productionVersions:null,productionBindingIdentity:null,productionRouteOwner:null},null,2));
}finally{
  clearTimeout(timer);lines.close();child.kill();await closed;
}
