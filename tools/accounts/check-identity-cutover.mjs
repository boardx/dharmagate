// Offline reconciliation. Supply server-authoritative exports from one snapshot.
// Print aggregate discrepancies only, never subjects, resource IDs, or session material.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

function index(rows, fields, problems, issue, roleField=false){
  const result=new Map();
  if(!Array.isArray(rows))throw Error('INVALID_SNAPSHOT');
  for(const row of rows){
    if(!row||fields.some(key=>typeof row[key]!=='string'||!row[key].trim())||
       roleField&&!['member','editor','reviewer'].includes(row.role)){
      problems[issue]++;continue;
    }
    const key=JSON.stringify(fields.map(f=>row[f]));
    if(result.has(key))problems[issue]++;
    else result.set(key,row);
  }
  return result;
}

export function compareIdentityCutover(before,after){
  const problems={invalidMemberships:0,invalidOwnership:0,missingMemberships:0,extraMemberships:0,
    changedRoles:0,missingPrivateResources:0,extraPrivateResources:0,changedOwners:0,unmappedOwners:0};
  const membershipFields=['tenant','subject'],resourceFields=['tenant','resource'];
  function read(snapshot){
    if(!snapshot||typeof snapshot!=='object')throw Error('INVALID_SNAPSHOT');
    const members=index(snapshot.memberships,membershipFields,problems,'invalidMemberships',true);
    const owned=index(snapshot.privateResources,resourceFields,problems,'invalidOwnership');
    for(const row of owned.values()){
      if(typeof row.owner!=='string'||!members.has(JSON.stringify([row.tenant,row.owner])))problems.unmappedOwners++;
    }
    return {members,owned};
  }
  const original=read(before),next=read(after);
  function compare(a,b,field,missing,extra,changed){
    for(const [key,row] of a){
      if(!b.has(key))problems[missing]++;
      else if(b.get(key)[field]!==row[field])problems[changed]++;
    }
    for(const key of b.keys())if(!a.has(key))problems[extra]++;
  }
  compare(original.members,next.members,'role','missingMemberships','extraMemberships','changedRoles');
  compare(original.owned,next.owned,'owner','missingPrivateResources','extraPrivateResources','changedOwners');
  return {matches:Object.values(problems).every(n=>n===0),memberships:original.members.size,privateResources:original.owned.size,problems};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==4)throw Error();
    const [before,after]=await Promise.all(process.argv.slice(2).map(async file=>JSON.parse(await readFile(file,'utf8'))));
    const result=compareIdentityCutover(before,after);console.log(JSON.stringify(result));
    if(!result.matches)process.exitCode=1;
  }catch{console.error('Expected two valid local identity snapshot files.');process.exitCode=2;}
}
