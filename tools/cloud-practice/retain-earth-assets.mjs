// Local only. Capture the recovered entry/room module closures and the actual public scene responses.
// node retain-earth-assets.mjs capture SOURCE_TREE STORE
// node retain-earth-assets.mjs verify STORE MANIFEST_SHA256
import assert from 'node:assert/strict';
import {ownedModuleImports} from './dependencies.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {registerHooks} from 'node:module';
import {link,mkdir,readFile,realpath,unlink,writeFile} from 'node:fs/promises';
import {relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const origin='http://127.0.0.1';
const javascript=type=>/^(?:text|application)\/javascript(?:;|$)/i.test(type);
function browserImports(path,body){
  return ownedModuleImports(body).map(specifier=>{
    const target=new URL(specifier,new URL(path,origin));
    assert.equal(target.origin,origin,'Browser dependency is outside local asset scope: '+specifier);
    return target.pathname+target.search;
  });
}
const args=process.argv.slice(2),action=args.shift();
const self=fileURLToPath(import.meta.url);
const sources={earth:'apps/web/src/earth/monastery-entry.mjs',room:'apps/web/src/earth/fixed-practice-room.mjs'};
if(action==='graph'){
  const [root,name]=args;
  const names=new Set();
  registerHooks({load(url,ctx,next){
    const result=next(url,ctx);
    if(url.startsWith('file:')){
      const path=relative(root,fileURLToPath(url));
      assert(!path.startsWith('..'+sep)&&path!=='..','Unexpected dependency outside source tree: '+path);
      names.add(path);
    }
    return result;
  }});
  await import(pathToFileURL(resolve(root,sources[name])));
  console.log(JSON.stringify([...names].sort()));
}else if(action==='capture'){
  assert.equal(args.length,2);
  const root=await realpath(args[0]),store=resolve(args[1]);
  await mkdir(store,{recursive:true});
  async function retain(body){
    const bytes=Buffer.from(body),sha256=digest(bytes);
    const target=resolve(store,sha256),temp=resolve(store,'.'+randomUUID());
    // A racing capture must never replace a retained version, including after an interrupted run.
    await writeFile(temp,bytes,{flag:'wx'});
    try{
      try{await link(temp,target);}catch(error){if(error.code!=='EEXIST')throw error;}
      assert.equal(digest(await readFile(target)),sha256);
    }finally{await unlink(temp);}
    return {sha256,bytes:bytes.length};
  }
  const manifest={schema:2,scope:'local development source modules and public scene bodies',modules:{},responses:{},
    upstream:{deployedEarthWorker:null,deployedRoomWorker:null,actualBindings:null,previousHealthyDeployment:null}};
  for(const name of Object.keys(sources)){
    const paths=JSON.parse(execFileSync(process.execPath,[self,'graph',root,name],{encoding:'utf8'}));
    const entries={};
    for(const path of paths)entries[path]=await retain(await readFile(resolve(root,path)));
    manifest.modules[name]={entry:sources[name],files:entries};
  }
  const entry=await import(pathToFileURL(resolve(root,sources.earth)));
  const {rankedSiteIds}=await import(pathToFileURL(resolve(root,'apps/web/src/earth/site-directory-data.mjs')));
  assert.equal(rankedSiteIds.size,10);
  const {createPracticeApplication}=await import(pathToFileURL(resolve(root,'apps/web/src/practice/application.mjs')));
  const practice=createPracticeApplication();
  const app=entry.createMonasteryEntry({fetch:async request=>(await practice.fetch(request))??new Response(null,{status:404})},{enabled:true});
  const prefix='/monastery/earth',campus=prefix+'/sites/DG-28/campus';
  const pending=new Set([prefix+'/map-interaction.css',prefix+'/directory-interaction.js',campus+'/detail/temple-3.json',campus+'/detail/m9.json',
    '/preview/globe/fixed-practice-panel.js','/preview/globe/globe-practice-client.js','/preview/globe/particle-gate.js','/preview/globe/visit-metrics.js']);
  for(const lang of ['en','zh']){
    pending.add(prefix+'?lang='+lang);pending.add(campus+'?lang='+lang);
    for(const id of rankedSiteIds)pending.add(prefix+'/sites/'+id+'?lang='+lang);
  }
  const walkSites=new Set(),requiredModules=new Set();
  for(const path of pending){
    const url=new URL(path,origin),response=await app.fetch(new Request(url));
    assert.equal(response.status,200,path);
    const bytes=Buffer.from(await response.arrayBuffer()),type=response.headers.get('content-type');
    manifest.responses[path]={...await retain(bytes),type};
    if(javascript(type)){
      for(const dependency of browserImports(path,bytes.toString())){
        requiredModules.add(dependency);pending.add(dependency);
      }
    }
    if(!type?.startsWith('text/html'))continue;
    const html=bytes.toString();
    for(const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)){
      const script=new URL(m[1].replaceAll('&amp;','&'),url);
      assert.equal(script.origin,origin);pending.add(script.pathname+script.search);
      if(script.pathname.endsWith('/first-walk.js'))walkSites.add(script.pathname.split('/').at(-2));
    }
    for(const m of html.matchAll(/<a\b[^>]*\bdata-region-target="[^"]+"[^>]*\bhref="([^"]+)"/g)){
      const destination=new URL(m[1].replaceAll('&amp;','&'),url);
      if(destination.origin===origin&&destination.pathname===url.pathname)pending.add(destination.pathname+destination.search);
    }
  }
  for(const path of requiredModules)assert(javascript(manifest.responses[path]?.type),'Missing JavaScript dependency: '+path);
  assert.deepEqual([...walkSites].sort(),[...rankedSiteIds].sort());
  manifest.rankedSites=[...rankedSiteIds].sort();
  const id=await retain(Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
  console.log(JSON.stringify({manifestSha256:id.sha256,earthModules:Object.keys(manifest.modules.earth.files).length,
    roomModules:Object.keys(manifest.modules.room.files).length,responses:Object.keys(manifest.responses).length}));
}else if(action==='verify'){
  assert.equal(args.length,2);
  const [store,id]=args;
  assert.match(id,/^[a-f\d]{64}$/);
  const bytes=await readFile(resolve(store,id));assert.equal(digest(bytes),id);
  const manifest=JSON.parse(bytes);assert([1,2].includes(manifest.schema));
  const entries=[...Object.values(manifest.responses),...Object.values(manifest.modules).flatMap(group=>Object.values(group.files))];
  for(const entry of entries){
    assert.match(entry.sha256,/^[a-f\d]{64}$/);
    const content=await readFile(resolve(store,entry.sha256));
    assert.equal(content.length,entry.bytes);assert.equal(digest(content),entry.sha256);
  }
  const missingStaticImports=[];
  for(const [path,response] of Object.entries(manifest.responses)){
    if(!javascript(response.type))continue;
    const body=await readFile(resolve(store,response.sha256),'utf8');
    for(const dependency of browserImports(path,body)){
      if(!javascript(manifest.responses[dependency]?.type))missingStaticImports.push({path,dependency});
    }
  }
  if(manifest.schema===2)assert.equal(missingStaticImports.length,0,'Missing retained browser imports: '+JSON.stringify(missingStaticImports));
  console.log(JSON.stringify({manifestSha256:id,missingStaticImports,verifiedEntries:entries.length,distinctBlobs:new Set(entries.map(e=>e.sha256)).size}));
}else throw Error('Use capture SOURCE_TREE STORE or verify STORE MANIFEST_SHA256');
