import {diamondEditions} from '../../apps/web/src/diamond-sutra-comparison.mjs';
import {startHeartWorkbench} from './heart-witness-workbench.mjs';

// Host supplies a live, per-edition decision for local noncommercial display and comparison.
export function startDiamondWorkbench(options){
  return startHeartWorkbench({...options,catalog:{editions:diamondEditions,
    assets:diamondEditions.map(e=>({editionId:e.id,sha256:e.sha256})),requiresRights:true}});
}

// The operator supplies a separately reviewed JSON array of current grants.
// Missing, revoked, expired, wrongly scoped and unreadable grants fail closed.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [directory,database,rightsFile]=process.argv.slice(2);
  if(!directory||!database||!rightsFile)throw Error('Pass XML directory, SQLite database, and noncommercial development rights file');
  const host=await startDiamondWorkbench({directory,database,password:process.env.DG_ALIGNMENT_EDITOR_PASSWORD,
    async resolveRights({id}){
      const grants=JSON.parse(await readFile(rightsFile,'utf8'));
      if(!Array.isArray(grants))return null;
      const matches=grants.filter(g=>g?.id===id);
      const grant=matches.length===1&&matches[0];
      return grant?.purpose==='local-noncommercial-comparison'&&Number.isFinite(grant.expiresAt)&&grant.expiresAt>Date.now()?grant:null;
    }});
  console.log(host.origin+'/canon/originals/compare?witnesses=diamond-sutra');
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>void host.close());
}
