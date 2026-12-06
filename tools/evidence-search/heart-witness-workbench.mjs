// Noncommercial loopback workbench. Supply both complete, pinned CBETA XML files.
// node heart-witness-workbench.mjs DIRECTORY EDITS.sqlite [PORT]
// Set DG_ALIGNMENT_EDITOR_PASSWORD to enable local HTTP Basic editing as "editor".
import {createHash,timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {witnessCatalog} from '../../apps/web/src/heart-sutra-witnesses.mjs';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';
import {localCanonLibrary} from './local-canon-library.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const notice='Available for non-commercial use when distributed with this header intact.';
const comparePath='/canon/originals/compare';
export async function startHeartWorkbench({directory,database,port=0,password,catalog=witnessCatalog(),resolveRights,machineSuggestions}){
  const editions=[], copies=new Map();
  for(const item of catalog.editions){
    const {id,contentVersion:revision}=item, path=join(directory,id+'.xml'),raw=await readFile(path);
    const sha=catalog.assets.find(a=>a.editionId===id).sha256;
    if(hash(raw)!==sha)throw Error('Unexpected CBETA revision: '+id);
    const blob=hashGitBlob(raw);
    const converter=fileURLToPath(new URL('../canon/tei-reader.py',import.meta.url));
    const doc=JSON.parse(execFileSync('python',['-c','import json,runpy,sys; print(json.dumps(runpy.run_path(sys.argv[1])["convert"](sys.stdin.buffer.read(),sys.argv[2],sys.argv[3],sys.argv[4])))',
      converter,'T/T08/'+id+'.xml',blob,revision],{input:raw}));
    if(!doc.sourceHeaderXml.includes(notice)||doc.qualityWarnings.length)throw Error('Unsupported reading or missing original header: '+id);
    const objects=new Map(),reader=localCanonLibrary({id,raw:raw.toString(),doc,objects,edition:{sourceCommit:revision},licenseNotice:notice,
      bucket:{get(key){const bytes=objects.get(key);return bytes&&{size:bytes.length,body:new Blob([bytes]).stream()};}}});
    const lines=new Map(doc.lines.map(line=>[line.id,line]));
    // Both supported pairs have one juan. The local reader paginates every 120 lines.
    if(new Set(doc.lines.map(line=>line.juan)).size!==1)throw Error('Unexpected page layout: '+id);
    const pages=new Map(doc.lines.map((line,index)=>[line.id,1+Math.floor(index/120)]));
    copies.set(id,{id,revision,reader,lines,pages,path,sha});
    editions.push({id,workId:item.workId,label:item.label,institution:'CBETA',attribution:item.translator,licenseLabel:item.licenseLabel??notice,revision});
  }
  const admitted=async copy=>{
    try{
      if(!copy||hash(await readFile(copy.path))!==copy.sha)return false;
      if(!resolveRights)return catalog.requiresRights!==true;
      const grant=await resolveRights({id:copy.id,revision:copy.revision,sha256:copy.sha});
      return grant?.id===copy.id&&grant.revision===copy.revision&&grant.sha256===copy.sha&&grant.compare===true&&grant.display===true;
    }catch{return false;}
  };
  const expected=password&&Buffer.from('Basic '+Buffer.from('editor:'+password).toString('base64'));
  const authorized=req=>{const actual=Buffer.from(req.headers.get('authorization')||'');return expected&&actual.length===expected.length&&timingSafeEqual(actual,expected);};
  const db=new DatabaseSync(database);
  let origin,application;
  const server=createServer(async(req,res)=>{
    try{
      if(req.headers.host!==new URL(origin).host||!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400).end();return;}
      const u=new URL(req.url,origin),chunks=[];
      if(req.method==='POST'){let n=0;for await(const chunk of req){n+=chunk.length;if(n>8192){res.writeHead(413).end();return;}chunks.push(chunk);}}
      const r=new Request(u,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
      if(u.pathname===comparePath+'/edit'&&expected&&!authorized(r)){res.writeHead(401,{'www-authenticate':'Basic realm="Local edition editor"','cache-control':'no-store'}).end();return;}
      let response;
      if(u.pathname==='/canon/zh'||u.pathname.startsWith('/canon/zh/')){
        const unit=u.searchParams.get('unit')??u.pathname.match(/^\/canon\/zh\/api\/(?:unit|source|page)\/([^/]+)$/)?.[1];
        const copy=copies.get(unit);
        if(unit){if(await admitted(copy))response=await copy.reader.fetch(r);}
        else if(u.pathname==='/canon/zh')response=Response.redirect(origin+comparePath);
        else if(!u.pathname.startsWith('/canon/zh/api/'))response=await [...copies.values()][0].reader.fetch(r);
      }else response=await application.fetch(r);
      if(!response){res.writeHead(404).end();return;}
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
    }catch{res.writeHead(500).end();}
  });
  try{
    const books=JSON.parse(await readFile(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url)));
    await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
    origin='http://127.0.0.1:'+server.address().port;
    application=createOriginalsApplication({books,alignment:{origin,editions,db,machineSuggestions,
      authorizeEditor:expected?async request=>({allowed:!!authorized(request),action:'canon.align',subject:'local-editor',sessionRevision:'local',expiresAt:Date.now()+60000}):undefined,
      async resolveSegment({workId,editionId,editionRevision,segmentId}){
        const copy=copies.get(editionId),line=copy?.lines.get(segmentId);
        if(!line||!await admitted(copy))return null;
        if(catalog.requiresRights&&!(await Promise.all([...copies.values()].map(admitted))).every(Boolean))return null;
        return {workId,editionId,editionRevision,segmentId,text:line.text,locator:line.locator,sha256:hash(line.text),
          display:true,compare:true,readerPage:copy.pages.get(segmentId),readURL:'/canon/zh?unit='+editionId+'&page='+copy.pages.get(segmentId)+'#'+encodeURIComponent(segmentId)};
      }}});
  }catch(error){server.close();db.close();throw error;}
  return {origin,close:async()=>{await new Promise(done=>{server.close(done);server.closeAllConnections();});db.close();}};
}
function hashGitBlob(raw){return createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [directory,database,rawPort='0']=process.argv.slice(2);
  if(!directory||!database)throw Error('Usage: node heart-witness-workbench.mjs DIRECTORY EDITS.sqlite [PORT]');
  const host=await startHeartWorkbench({directory,database,port:Number(rawPort),password:process.env.DG_ALIGNMENT_EDITOR_PASSWORD});
  console.log(host.origin+comparePath+'?witnesses=heart-sutra');
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>void host.close());
}
