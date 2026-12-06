import test from 'node:test';
import assert from 'node:assert/strict';
import {compareIdentityCutover} from '../../../tools/accounts/check-identity-cutover.mjs';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';

const source={memberships:[{tenant:'t1',subject:'actor',role:'editor'},{tenant:'t1',subject:'peer',role:'reviewer'},
  {tenant:'t2',subject:'actor',role:'member'}],privateResources:[{tenant:'t1',resource:'note:1',owner:'actor'},
  {tenant:'t2',resource:'note:1',owner:'actor'}]};
test('tenant membership and private ownership are reconciled before an identity adapter transition',()=>{
  assert.equal(compareIdentityCutover(source,structuredClone(source)).matches,true);
  const candidate=structuredClone(source);
  candidate.memberships[0].role='reviewer';
  candidate.memberships.push(candidate.memberships[2]);
  candidate.privateResources[0].owner='peer';
  candidate.privateResources[1].owner='peer';
  candidate.privateResources.push({tenant:'t1',resource:'note:3',owner:'peer'});
  const result=compareIdentityCutover(source,candidate);
  assert.equal(result.matches,false);assert.equal(result.problems.changedRoles,1);
  assert.equal(result.problems.invalidMemberships,1);assert.equal(result.problems.changedOwners,2);
  assert.equal(result.problems.unmappedOwners,1);assert.equal(result.problems.extraPrivateResources,1);
  assert.doesNotMatch(JSON.stringify(result),/note:1|actor|peer/);
});
test('membership lookup delay cannot reissue an expired legacy principal',async()=>{
  let now=1;
  const boundary=createIdentityBoundary({clock:()=>now,readLegacySession:()=>({user:{id:'owner'},expires:new Date(1000).toISOString()}),
    lookupMembership:(subjectId,tenantId)=>{now=1001;return {tenantId,subjectId,role:'reviewer'};}});
  assert.equal((await boundary.resolve(new Request('https://fixture.invalid/'),'t1')).authenticated,false);
});
