import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createD1OperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';

test('a duplicate that loses its write race must satisfy the live transactional guard to read the winner receipt',async()=>{
  let winnerCommitted=false,batches=0;
  const guard={bind(){return this;}};
  const db={
    prepare(sql){return {bind(){return this;},first(){
      if(sql.includes('FROM dg_ops_requests') && winnerCommitted)return {digest:'digest',result:JSON.stringify({status:'open'})};
      return null;
    }};},
    async batch(statements){
      batches++;
      if(!winnerCommitted){winnerCommitted=true;throw Error('write conflict');}
      assert.deepEqual(statements,[guard]);
      throw Error('role was removed before duplicate receipt');
    }
  };
  const store=createD1OperationsStore(db,{mutationGuard:()=>guard});
  await assert.rejects(store.commit({requestId:'req',digest:'digest',expectedRevision:0,task:{id:'task',owner:'reader'},
    event:{},result:{status:'open'}},{actor:{subject:'reader'},revalidate:async()=>{}}),/role was removed/);
  assert.equal(batches,2);
});
