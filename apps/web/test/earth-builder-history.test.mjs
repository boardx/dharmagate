import assert from 'node:assert/strict';
import test from 'node:test';
import {createBuilderHistory,hasUnsavedBuilderLayouts,serializeBuilderLayout} from '../src/earth/builder-history.mjs';

const seat={kind:'bench',x:1,z:2,turn:0};

test('undo and redo restore edited and deleted items without changing prior snapshots',()=>{
  const history=createBuilderHistory([]);
  const original=[seat];
  const rotated=[{...seat,turn:1}];
  assert.equal(history.replace(original),true);
  assert.equal(history.replace([seat]),false);
  history.replace(rotated);
  history.replace([]);
  assert.equal(history.undo(),true);
  assert.deepEqual(history.items,rotated);
  history.undo();
  assert.deepEqual(history.items,original);
  history.redo();
  assert.deepEqual(history.items,rotated);
  history.replace([{...seat,x:3}]);
  assert.equal(history.redo(),false);
  assert.deepEqual(original,[seat]);
});

test('limit history to forty committed edits',()=>{
  const history=createBuilderHistory([]);
  for(let i=0;i<52;i++)history.replace([{...seat,x:i}]);
  for(let i=0;i<40;i++)assert.ok(history.undo());
  assert.equal(history.undo(),false);
  assert.equal(history.items[0].x,11);
});

test('saved checkpoints recognise undone edits and preserve drafts in other templates',()=>{
  const a=createBuilderHistory([seat]),b=createBuilderHistory([]);
  const layouts=new Map([['a',a],['b',b]]);
  const first={template:'a',data:serializeBuilderLayout('a',a.items)};
  assert.equal(hasUnsavedBuilderLayouts(layouts,first,null),false);
  a.replace([]);
  assert.equal(hasUnsavedBuilderLayouts(layouts,first,null),true);
  a.undo();
  assert.equal(hasUnsavedBuilderLayouts(layouts,first,null),false);
  b.replace([seat]);
  const second={template:'b',data:serializeBuilderLayout('b',b.items)};
  assert.equal(hasUnsavedBuilderLayouts(layouts,first,null),true);
  assert.equal(hasUnsavedBuilderLayouts(layouts,second,first),false);
});
