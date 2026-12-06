import test from 'node:test';
import assert from 'node:assert/strict';
import {renderClueActivity} from '../src/earth/clue-activity.mjs';

const ctx={stop:'gallery',key:'a'.repeat(64),lang:'zh',fragment:'clue-gallery-'+'a'.repeat(64),path:'/monastery/earth/sites/DG-28/campus/clues'};
const payload={stop:ctx.stop,key:ctx.key,language:'zh',publication:'approved',attribution:'合成编者',revision:'r1',sourceLayer:'machine',
  question:'<你会核对哪项？>',choices:[{label:'甲',explanation:'核对行号'},{label:'乙',explanation:'核对版本'}],publicLink:true};
const html=overrides=>renderClueActivity({...ctx,payload:{...payload,...overrides}});
test('solo clue activity requires matching public revision metadata and distinguishes machine text from interpretation',()=>{
  assert.match(html(),/机器译文/);assert.match(html(),/编者释义/);assert.match(html(),/&lt;你会核对哪项？&gt;/);
  assert.match(html(),/独自查看出处/);assert.doesNotMatch(html({publicLink:false}),/可复制给同伴/);
  for(const patch of [{publication:'draft'},{key:'b'.repeat(64)},{stop:'cell'},{language:'en'},{revision:''},{sourceLayer:'unknown'},
        {choices:[payload.choices[0],payload.choices[0]]}])assert.equal(html(patch),'');
});
