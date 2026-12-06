import {readFile} from 'node:fs/promises';
import {basename,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createBilaraReading,bilaraRevision,bilaraEditions} from '../../apps/web/src/evidence-search/bilara-reading.mjs';
import {startEvidenceDevelopmentServer} from './tibetan-development-host.mjs';

export async function startBilaraDevelopment(directory){
  const grants=new Map(Object.values(bilaraEditions).map(e=>[e.editionId,{editionId:e.editionId,sha:e.sha,proof:e.proof,
    commit:bilaraRevision,status:'active',display:true,search:true,revision:'pinned-development-1'}]));
  let reads=0;
  const app=await createBilaraReading({readFile:file=>readFile(resolve(directory,basename(file)),'utf8'),
    readGrant:({editionId})=>{reads++;return grants.get(editionId)},
    authorizeRequest:async(_,context)=>({allow:true,principalId:'public-local-reader',revision:'local-1',resourceAuthorized:grants.get(context.editionId)?.status==='active'})});
  return {...await startEvidenceDevelopmentServer(app),grants,reads:()=>reads};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error('Supply the directory with both pinned source files and rights documents.');
  const app=await startBilaraDevelopment(process.argv[2]);
  console.log(app.origin+'/resources/search');
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>void app.close());
}
