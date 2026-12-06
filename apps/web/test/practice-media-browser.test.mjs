import assert from 'node:assert/strict';
import test from 'node:test';
import {createPracticeApplication} from '../src/practice/application.mjs';
import {createPublicPortalApplication} from '../src/portal-routes.mjs';
import {mountMediaPlayer} from '../src/practice/media-player.mjs';

const base='/practice/media';
const req=(path,init)=>new Request(new URL(path,'https://synthetic.invalid'),init);
const media={id:'video-demo',digest:'b'.repeat(64),kind:'video',title:'测试视频',author:'测试作者',license:'开发样本',source:'https://source.invalid/video',assetId:'media-1'};
const track={assetId:'track-1',mediaAssetId:media.assetId,mediaId:media.id,mediaDigest:media.digest,source:'https://source.invalid/track',label:'测试字幕',lang:'zh-CN'};
function fixture(){
 const grants=new Map();
 for(const id of [media.assetId,track.assetId])grants.set(id,{assetId:id,status:'approved',rightsVersion:1,expiresAt:null,
  evidence:{snapshotSha256:'a'.repeat(64),reviewedBy:'fixture'},permissions:{public_display:'allowed',metadata_index:'allowed'}});
 const cues=[{startMs:1250,endMs:2400,text:'样本 <回向>'}];
 const opts={additionalMedia:[media],tracks:[track],ledger:{getCurrent(id,request){
  if(request.headers.get('X-Fixture-Reader')!=='yes')return null;
  return grants.get(id);
 }},loadCues:async()=>cues,readMedia:async(id,request)=>{
  assert.equal(id,media.id);
  assert.equal(request.headers.get('range'),'bytes=1-2');
  return new Response(new Uint8Array([8,9]),{status:206,headers:{'content-type':'video/mp4','content-range':'bytes 1-2/5','set-cookie':'do-not-forward'}});
 }};
 const get=(app,path,options={})=>app.fetch(req(path,{headers:{'X-Fixture-Reader':'yes',...options}}));
 return {grants,opts,get,cues};
}
test('hub opens the recorded media index and a real range-readable item has an honest missing track state',async()=>{
 const app=createPracticeApplication(),hub=createPublicPortalApplication();
 assert.ok((await (await hub.fetch(req('/zh/practice'))).text()).includes('href="/practice/media"'));
 const list=await(await app.fetch(req(base))).text();
 assert.ok(list.includes('recorded-bowl-struck'));
 assert.ok(list.includes('recorded-temple-bell'));
 const html=await(await app.fetch(req(base+'/recorded-bowl-struck'))).text();
 assert.match(html,/暂无可用字幕/);
 assert.doesNotMatch(html,/<track |autoplay/);
 const src=html.match(/<audio[^>]+src="([^"]+)"/)[1];
 const range=await app.fetch(req(src,{headers:{range:'bytes=1-2'}}));
 assert.equal(range.status,206);
 assert.equal((await range.arrayBuffer()).byteLength,2);
 assert.equal((await app.fetch(req(base+'/recorded-bowl-struck/captions.vtt'))).status,404);
 assert.equal((await app.fetch(req(base,{method:'POST'}))).status,405);
 assert.equal(await (await app.fetch(req(base,{method:'HEAD'}))).text(),'');
});
test('a licensed sample matches a segment and provides a same-origin video, guarded Range stream and WebVTT source',async()=>{
 const {get,opts}=fixture(),app=createPracticeApplication({media:opts});
 const results=await(await get(app,base+'?q='+encodeURIComponent('回向'))).text();
 assert.match(results,/video-demo\?t=1250/);
 assert.match(results,/00:00:01.250/);
 assert.match(results,/样本 &lt;回向&gt;/);
 assert.ok(results.includes(track.source));
 const html=await(await get(app,base+'/'+media.id+'?t=1250')).text();
 assert.match(html,/<video[^>]+playsinline/);
 assert.match(html,/<track [^>]+captions\.vtt/);
 assert.ok(html.includes(media.source));
 const stream=await get(app,base+'/'+media.id+'/stream',{range:'bytes=1-2'});
 assert.equal(stream.status,206);
 assert.equal(stream.headers.get('content-range'),'bytes 1-2/5');
 assert.equal(stream.headers.get('cache-control'),'private, no-store');
 assert.equal(stream.headers.has('set-cookie'),false);
 assert.equal(stream.headers.has('access-control-allow-origin'),false);
 const vtt=await get(app,base+'/'+media.id+'/captions.vtt');
 assert.match(vtt.headers.get('content-type'),/text\/vtt/);
 assert.match(await vtt.text(),/00:00:01.250 --> 00:00:02.400\n样本 &lt;回向&gt;/);
 assert.equal((await app.fetch(req(base+'/'+media.id+'/stream'))).status,404);
});
test('revocation during track load, lost index permission and denied private source withhold content on old links',async()=>{
 const {get,opts,grants,cues}=fixture();
 grants.get(track.assetId).permissions.metadata_index='denied';
 let app=createPracticeApplication({media:opts});
 assert.doesNotMatch(await(await get(app,base+'?q=样本')).text(),/data-seek=/);
 assert.equal((await get(app,base+'/'+media.id+'/captions.vtt')).status,200);
 grants.get(track.assetId).permissions.metadata_index='allowed';
 opts.loadCues=async()=>{grants.get(track.assetId).status='withdrawn';return cues};
 app=createPracticeApplication({media:opts});
 assert.equal((await get(app,base+'/'+media.id+'/captions.vtt')).status,404);
 assert.doesNotMatch(await(await get(app,base+'/'+media.id+'?q=样本')).text(),/<track |样本 &lt;回向&gt;/);
 grants.get(media.assetId).status='withdrawn';
 assert.doesNotMatch(await(await get(app,base)).text(),/video-demo/);
 assert.equal((await get(app,base+'/'+media.id+'/stream')).status,404);
 assert.equal((await get(app,base+'/'+media.id+'?t=1250')).status,404);
});
test('opt-in position storage is versioned, survives a visit without playback and seeks without autoplay',()=>{
 function node(){const listeners=new Map();return{hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn),fire(name,event={}){listeners.get(name)?.(event)}}}
 const table=Object.fromEntries(['player','remember','resume','media-status','retry-media'].map(id=>[id,node()]));
 const player=Object.assign(table.player,{dataset:{media:'demo',digest:media.digest},duration:60,currentTime:0,readyState:1});
 const link=Object.assign(node(),{dataset:{seek:'1250',media:'demo'}});
 player.focus=()=>{};
 const key='dharmagate.media.position.demo.'+media.digest;
 const data=new Map([[key,'18']]);
 const win=Object.assign(node(),{location:{href:'https://synthetic.invalid/practice/media/demo'},localStorage:{
  getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}});
 mountMediaPlayer({getElementById:id=>table[id],querySelectorAll:()=>[link]},win);
 assert.equal(player.currentTime,0);
 win.fire('pagehide');
 assert.equal(data.get(key),'18');
 table.resume.fire('click');
 assert.equal(player.currentTime,18);
 link.fire('click',{preventDefault(){}});
 assert.equal(player.currentTime,1.25);
 table.remember.checked=false;
 table.remember.fire('change');
 win.fire('pagehide');
 assert.equal(data.has(key),false);
});

test('an error before player mount exposes retry, keeps a deferred timestamp and preserves opted-in progress',async()=>{
 const nodes=new Map();
 function el(id){
  if(!nodes.has(id))nodes.set(id,new EventTarget());
  return nodes.get(id);
 }
 const player=Object.assign(el('player'),{duration:NaN,readyState:0,error:{code:2},dataset:{media:'demo',digest:media.digest},currentTime:0});
 let loads=0,plays=0,writes=0,rejectFirst;
 player.load=()=>{loads++;player.error=null;};
 player.play=()=>++plays===1?new Promise((resolve,reject)=>{rejectFirst=reject;}):Promise.resolve();
 const win=Object.assign(new EventTarget(),{location:{href:'https://example.invalid/practice/media/demo?t=1500'},
  localStorage:{getItem:()=>'8',setItem:()=>{writes++;}}});
 mountMediaPlayer({getElementById:el,querySelectorAll:()=>[]},win);
 assert.equal(el('retry-media').hidden,false);
 assert.match(el('media-status').textContent,/重试/);
 win.dispatchEvent(new Event('pagehide'));
 assert.equal(writes,0);
 el('retry-media').dispatchEvent(new Event('click'));
 el('retry-media').dispatchEvent(new Event('click'));
 assert.deepEqual([loads,plays],[1,1]);
 player.dispatchEvent(new Event('error'));
 el('retry-media').dispatchEvent(new Event('click'));
 rejectFirst(new Error('superseded load'));
 await Promise.resolve();
 assert.equal(el('retry-media').hidden,true);
 assert.deepEqual([loads,plays],[2,2]);
 player.duration=30;player.readyState=1;player.dispatchEvent(new Event('loadedmetadata'));
 assert.equal(player.currentTime,1.5);
 player.dispatchEvent(new Event('playing'));
 assert.equal(el('retry-media').hidden,true);
 assert.equal(el('media-status').textContent,'');
});

test('opting in without metadata keeps another tab’s newer bookmark',()=>{
 const nodes=new Map();
 function el(id){if(!nodes.has(id))nodes.set(id,new EventTarget());return nodes.get(id)}
 Object.assign(el('player'),{dataset:{media:'demo',digest:media.digest},currentTime:0,duration:NaN,readyState:0});
 let value=null;
 const win=Object.assign(new EventTarget(),{location:{href:'https://example.invalid/practice/media/demo'},
  localStorage:{getItem:()=>value,setItem:(_,position)=>{value=position}}});
 mountMediaPlayer({getElementById:el,querySelectorAll:()=>[]},win);
 value='12.5';
 el('remember').checked=true;
 el('remember').dispatchEvent(new Event('change'));
 assert.equal(value,'12.5');
});

test('playing the preview or explicitly choosing another time updates the opted-in position',()=>{
 for(const action of ['play','seeked']){
  const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,new EventTarget());return nodes.get(id)};
  const player=Object.assign(el('player'),{dataset:{media:'demo',digest:media.digest},currentTime:0,duration:25,readyState:1,paused:true});
  let stored='10';const win=Object.assign(new EventTarget(),{location:{href:'https://example.invalid/practice/media/demo?t=500'},
   localStorage:{getItem:()=>stored,setItem:(_key,value)=>{stored=value}}});
  mountMediaPlayer({getElementById:el,querySelectorAll:()=>[]},win);
  player.dispatchEvent(new Event('seeked'));win.dispatchEvent(new Event('pagehide'));
  assert.equal(stored,'10');assert.equal(player.currentTime,.5);
  player.currentTime=2;
  player.dispatchEvent(new Event(action));player.dispatchEvent(new Event('pause'));
  assert.equal(stored,'2');
 }
});
