import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createPracticeOnline,activityPath} from './practice-online.mjs';

test('ongoing interaction rolls forward at five minutes and stops on tab blur',async()=>{
  const app=createPracticeOnline({db:{exec(){},prepare(){}}});
  const code=await (await app.fetch(new Request('http://localhost'+activityPath+'.js'))).text();
  let time=0,next=0,focused=true;
  const handlers={},ticks=new Map(),pulses=[];
  const doc={hidden:false,hasFocus:()=>focused,querySelector:()=>({dataset:{practiceOnline:'fixture'}}),
    addEventListener:(event,fn)=>{handlers[event]=fn;}};
  runInNewContext(code,{document:doc,window:{addEventListener:doc.addEventListener},
    performance:{now:()=>time},crypto,URLSearchParams,
    setTimeout:(fn,ms)=>{const id=++next;ticks.set(id,{fn,at:time+ms});return id;},
    clearTimeout:id=>ticks.delete(id),
    fetch:async(url,{body})=>{pulses.push(Object.fromEntries(body));return {ok:true};}});
  handlers.keydown({isTrusted:false});
  assert.equal(ticks.size,0);
  for(time=0;time<=310000;time+=1000){
    if(time%10000===0)handlers.keydown({isTrusted:true});
    for(const [id,tick] of ticks){if(tick.at<=time){ticks.delete(id);tick.fn();}}
  }
  focused=false;handlers.blur();
  handlers.keydown({isTrusted:true});
  await new Promise(resolve=>setImmediate(resolve));
  const starts=pulses.filter(x=>x.ms==='0'),ends=pulses.filter(x=>x.finish==='1');
  assert.equal(starts.length,2);assert.equal(ends.length,2);
  const finishOf=id=>Number(ends.find(event=>event.id===id)?.ms);
  assert.notEqual(starts[0].id,starts[1].id);
  assert.deepEqual(starts.map(x=>finishOf(x.id)),[300000,11000]);assert.equal(ticks.size,0);
});
