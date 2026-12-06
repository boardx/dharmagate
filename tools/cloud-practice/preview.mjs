import {sendPreviewResponse} from './send-preview-response.mjs';
import {createServer} from 'node:http';
import {localBrandAssets} from './local-brand-assets.mjs';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createPracticeApplication} from '../../apps/web/src/practice/application.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {practiceCanonReader} from './practice-canon-reader.mjs';
import {createPracticePortalWorker} from '../../apps/web/src/practice-portal.mjs';
import {draftProgramDecision} from '../../apps/web/src/earth/quiet-hall-program.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {campusPairRoom} from './campus-pair-room.mjs';
import {walkSeatService} from './walk-seat-service.mjs';
const hosts=new Set(['127.0.0.1','::1','localhost','0.0.0.0']);
export async function startPreview({host='127.0.0.1',port=8787,media,canonXml,worldLandingHtml,brandEntry=false}={}){
 if(canonXml&&!['127.0.0.1','::1','localhost'].includes(host))throw Error('Local canon preview requires loopback');
 if(media&&!['127.0.0.1','::1','localhost'].includes(host))throw Error('Local media preview requires loopback');
 if(!hosts.has(host))throw Error('HOST must be a loopback host or explicit 0.0.0.0');
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('PORT must be an integer from 0 to 65535');
 const research=JSON.parse(await readFile(new URL('../../apps/web/data/practice-research.json',import.meta.url),'utf8'));
 const reader=canonXml?await practiceCanonReader(canonXml):null;
 const portal=reader?createPublicPortalApplication():null;
 const fallback={async fetch(request){
   if(reader){
     const owned=await reader.fetch(request)??await portal.fetch(request);
     if(owned)return owned;
   }
   return new URL(request.url).pathname==='/'?new Response(null,{status:307,headers:{location:'/practice/timer','cache-control':'no-store'}}):
     new Response('此地址不在本地开发预览范围内。',{status:404,headers:{'content-type':'text/plain;charset=utf-8','cache-control':'no-store'}});
 }};
 const practice=createPracticePortalWorker(fallback,{practice:createPracticeApplication({research,media})});
 const earth=createMonasteryEntry(practice,{enabled:true,hallProgramDecision:host==='0.0.0.0'?undefined:draftProgramDecision});
 if(brandEntry&&typeof worldLandingHtml!=='string')throw Error('DG_WORLD_LANDING_HTML must identify the local home document');
 const env=brandEntry?{ASSETS:localBrandAssets}:{};
 const app=worldLandingHtml===undefined?earth:createRouter(earth,worldLandingHtml,{worldEntry:true,brandEntry});
 const walkSeats=host!=='0.0.0.0'?walkSeatService():null;
 const campusPair=walkSeats?campusPairRoom():null;
 const server=createServer(async(req,res)=>{
  try{
   // Use a fixed local origin; incoming Host and absolute targets cannot select a remote origin.
   if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return}
   const method=req.method||'GET';
   if(!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(method)){res.writeHead(405,{allow:'GET, HEAD'});res.end();return}
   req.resume();
   if(campusPair&&req.url==='/monastery/earth/campus-pair'){campusPair(req,res);return;}
   const seatPath=/^\/monastery\/earth\/walk-seats\/([a-z]+)$/.exec(req.url);
   if(walkSeats&&seatPath){walkSeats(req,res,seatPath[1]);return;}
   const request=new Request(new URL(req.url,'http://127.0.0.1'),{method,headers:req.headers});
   const response=await app.fetch(request,env,{});
   await sendPreviewResponse(response,method,res);
  }catch{if(res.headersSent||res.destroyed){res.destroy();return;}res.writeHead(500,{'content-type':'text/plain;charset=utf-8','cache-control':'no-store'});res.end('本地预览请求失败。')}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>{server.removeListener('error',reject);resolve()})});
 const address=server.address(),urlHost=host==='::1'?'[::1]':host==='0.0.0.0'?'127.0.0.1':host;
 return {server,url:'http://'+urlHost+':'+address.port,host,port:address.port,async close(){await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections()})}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const worldLandingHtml=process.env.DG_WORLD_LANDING_HTML?await readFile(process.env.DG_WORLD_LANDING_HTML,'utf8'):undefined;
 const preview=await startPreview({host:process.env.HOST||'127.0.0.1',port:process.env.PORT===undefined?8787:Number(process.env.PORT),canonXml:process.env.DG_PRACTICE_CANON_XML,worldLandingHtml,brandEntry:process.env.DG_HOME_BRAND_ENTRY==='1'});
 console.log(JSON.stringify({preview:preview.url+'/practice/timer',host:preview.host,scope:'practice-and-emei-text-guides',noProductionServices:true}));
 let closing=false;for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{if(closing)return;closing=true;preview.close().then(()=>{process.exitCode=0}).catch(error=>{console.error(error.message);process.exitCode=1})});
}
