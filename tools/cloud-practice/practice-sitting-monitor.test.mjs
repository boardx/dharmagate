import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createMeditationTimer} from '../../apps/web/src/practice/timer.mjs';
import {monitorSitting} from './practice-sitting-monitor.mjs';

test('restored progress and uncertain wall time stay outside the new sitting interval', async()=>{
  let wall=100000,mono=0;
  const timer=createMeditationTimer({wallNow:()=>wall,monotonicNow:()=>mono});
  const window={},pulses=[];
  runInNewContext('('+monitorSitting.toString()+')()',{
    document:{getElementById:()=>null,querySelector:()=>({dataset:{practiceSitting:'test-only'}})},window,URLSearchParams,crypto,
    fetch:async(_url,{body})=>{pulses.push({ms:Number(body.get('ms')),finish:body.get('finish')==='1'});return {ok:true};}
  });
  function sample(){
    const s=timer.snapshot();
    window.dgPracticeSittingSample(s.state==='running'&&s.phase==='meditation',s.meditationElapsedMs);
    return s;
  }
  timer.configure({minutes:2,preparationSeconds:0});
  timer.restore({elapsedSeconds:47});sample();timer.resume();sample();
  wall+=2300;mono+=2300;sample();
  wall+=60000;mono+=1;assert.equal(sample().clockUncertain,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(pulses,[{ms:0,finish:false},{ms:2300,finish:true}]);
});
