import assert from 'node:assert/strict';
import test from 'node:test';
import {bindYardGreeting} from '../src/earth/yard-greeting.mjs';

test('private greeting attempts stay with each visitor across selection and delayed receipts', t => {
  const button=new EventTarget(), retry=new EventTarget(), status={};
  const members=new Set(['b','c']);
  const room={id:'room',self:'a',target:'b',present:id=>members.has(id),canGreet:id=>members.has(id),name:id=>id};
  const commands=[];
  const greeting=bindYardGreeting({button,retry,status,current:()=>room,tr:(_,en)=>en,
    send:command=>{commands.push(command);return true;},received:()=>assert.fail('unexpected incoming greeting')});
  t.after(()=>greeting.reset(false));
  greeting.reset(true);
  const choose=id=>{room.target=id;greeting.refresh();};
  const click=element=>element.dispatchEvent(new Event('click'));
  const confirm=(command,code)=>greeting.receive({...command,type:'yard_greet_receipt',room:room.id,code});

  choose('b');
  click(button);
  click(button);
  assert.equal(commands.length,1);
  choose('c');
  assert.equal(status.textContent,'');
  click(button);
  assert.deepEqual(commands.map(command=>command.to),['b','c']);
  confirm(commands[0],'unavailable');
  assert.match(status.textContent,/Sending a greeting to c/);
  assert.equal(retry.hidden,true);
  confirm(commands[1],'delivered');
  choose('b');
  assert.match(status.textContent,/unavailable/);
  assert.equal(retry.hidden,false);
  click(retry);
  assert.deepEqual(commands[2],commands[0]);
  choose('c');
  confirm(commands[2],'delivered');
  assert.match(status.textContent,/Greeting sent to c/);
  choose('b');
  assert.match(status.textContent,/Greeting sent to b/);

  members.delete('b');
  choose(null);
  assert.match(status.textContent,/b has left/);
  members.add('b');
  choose('b');
  assert.equal(status.textContent,'');
  assert.equal(retry.hidden,true);
});
