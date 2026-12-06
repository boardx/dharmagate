// Local development only. Bind on loopback and use only checked upstream CC BY files.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Readable} from 'node:stream';
import {createEvidenceSearchHandler} from '../../apps/web/src/evidence-search/http.mjs';
import {createTibetanMarpaSearch,marpaRights,marpaVersion,marpaFiles} from '../../apps/web/src/evidence-search/tibetan-marpa.mjs';

export async function startTibetanDevelopment(directory){
  const permissions=new Map(Object.entries(marpaFiles).map(([leaf,sha256])=>{
    const editionId='marpa-'+leaf;
    return [editionId,{editionId,sha256,commit:marpaVersion,proof:marpaRights,status:'active',revision:'bo-dev-cc-by4',display:true,search:true}];
  }));
  let reads=0;
  const tibetanSearch=await createTibetanMarpaSearch({readFile:path=>readFile(join(directory,path),'utf8'),
    readGrant:({editionId})=>{reads++;return permissions.get(editionId);},
    authorizeRequest:async(_,context)=>({allow:true,principalId:'local-public-reader',revision:'local-1',resourceAuthorized:permissions.get(context.editionId)?.status==='active'})});
  const app=createEvidenceSearchHandler({enabled:true,service:tibetanSearch.service,tibetanSearch,scopeLabel:'开发范围为《玛尔巴传》藏文转录的两个固定文件。'});
  const server=await startEvidenceDevelopmentServer(app);
  return {...server,reads:()=>reads,permissions};
}

export async function startEvidenceDevelopmentServer(app){
  let origin;
  const server=createServer(async(req,res)=>{
    try{
      if(req.headers.host!==new URL(origin).host||!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400).end();return;}
      const headers=new Headers(req.headers);
      if(headers.get('origin')===origin)headers.set('origin','https://dharmagate.us');
      const reqInit={method:req.method,headers};
      if(req.method==='POST'){reqInit.body=Readable.toWeb(req);reqInit.duplex='half';}
      const response=await app.fetch(new Request('https://dharmagate.us'+req.url,reqInit));
      if(!response){res.writeHead(404).end();return;}
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
    }catch{res.writeHead(500).end();}
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  origin='http://127.0.0.1:'+server.address().port;
  return {origin,close:()=>new Promise(done=>{server.close(done);server.closeAllConnections();})};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error('Pass the pinned classical-tibetan-corpus directory');
  const app=await startTibetanDevelopment(process.argv[2]);console.log(app.origin+'/resources/search');
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>void app.close());
}
