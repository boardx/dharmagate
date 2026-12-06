import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {walkSeatService} from './walk-seat-service.mjs';

test('site-scoped leases expire and a stale owner cannot release a replacement',()=>{
  let clock=0;
  const service=walkSeatService(()=>clock),alice=randomUUID(),bob=randomUUID();
  function send(site,owner,action,id,z,origin='http://localhost:9900'){
    const result={};
    service({method:action?'POST':'GET',socket:{localPort:9900},headers:{origin,'x-walk-owner':owner,
      'x-walk-action':action,'x-walk-seat':id,'x-walk-x':'0','x-walk-z':String(z)}},{
      writeHead(status){result.status=status;},end(json){result.body=JSON.parse(json);}
    },site);
    return result;
  }
  assert.equal(send('nalanda',alice,'sit','gate',12).status,422);
  assert.equal(send('nalanda',alice,'sit','gate',9,'https://elsewhere.invalid').status,403);
  assert.equal(send('nalanda',alice,'sit','gate',9).status,200);
  assert.equal(send('nalanda',bob,'sit','gate',9).status,409);
  assert.equal(send('nalanda',alice,'sit','path',6.5).status,409);
  assert.deepEqual(send('foothill').body,{occupied:[]});
  assert.equal(send('nalanda',bob,'sit','path',6.5).status,200);
  assert.deepEqual(send('nalanda').body,{occupied:['gate','path']});
  clock+=20000;
  assert.equal(send('nalanda',alice,'renew','gate',9).status,409);
  assert.equal(send('nalanda',bob,'sit','gate',9).status,200);
  send('nalanda',alice,'stand','gate',9);
  assert.deepEqual(send('nalanda').body,{occupied:['gate']});
});
