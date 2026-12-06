// Run with Node 22+ and an extracted checkout of the recorded Mac sync commit.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const commit='02c7be342d79cbcdb19f20cf0958d5e2b5034893';
const mac=resolve(process.argv[2] || '');
if(!process.argv[2]) throw Error('Pass the extracted Mac checkout at '+commit);
const current=fileURLToPath(new URL('../../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
async function walk(dir){
  const paths=[];
  for(const entry of await readdir(resolve(mac,dir),{withFileTypes:true})){
    const path=dir+'/'+entry.name;
    if(entry.isDirectory()) paths.push(...await walk(path));
    else {assert(entry.isFile(),path);paths.push(path);}
  }
  return paths;
}
const sources=(await Promise.all(['apps/web/src','apps/web/data','apps/web/public/practice-audio'].map(walk))).flat().sort();
const digest=createHash('sha256');
for(const path of sources) digest.update(path+'\0'+hash(await readFile(resolve(mac,path)))+'\n');
const fingerprint=digest.digest('hex');
assert.equal(fingerprint,'0b6512efca7057a071540da106519ead45ee028c148f05a67139d4204bea0568','Mac application/data/audio snapshot differs');
// Report only file and line references, never input values, requests or credentials.
const authEvidence={loginLinks:[],inviteRequestCallers:[],providerCallbackLiterals:[]};
for(const path of sources.filter(path=>path.startsWith('apps/web/src/')&&path.endsWith('.mjs'))){
  const rows=(await readFile(resolve(mac,path),'utf8')).split('\n');
  for(const [i,line] of rows.entries()){
    const at={path,line:i+1};
    if(/['"]\/(?:zh|en)\/login['"]/.test(line))authEvidence.loginLinks.push(at);
    if(/fetch\(['"]\/auth-v2\/invite\/request['"]/.test(line))authEvidence.inviteRequestCallers.push(at);
    if(/\/(?:api\/)?(?:auth|oauth|login)(?:-v2)?\/callback(?:[/'"?]|$)|redirect_uri/i.test(line))authEvidence.providerCallbackLiterals.push(at);
  }
}
const routerTestPath='apps/web/test/router.test.mjs';
const routerTest=(await readFile(resolve(mac,routerTestPath),'utf8')).split('\n');
const line=routerTest.findIndex(s=>s.includes('/api/auth/callback/provider'));
assert.ok(line>=0&&authEvidence.loginLinks.length&&authEvidence.inviteRequestCallers.length);
authEvidence.syntheticCallback={path:routerTestPath,line:line+1};
authEvidence.scope='Literal references in the pinned public application modules only. The test provider and invite request do not establish a deployed callback.';
const moduleAt=(root,name)=>import(pathToFileURL(resolve(root,'apps/web/src',name+'.mjs')).href);
async function source(root){
  const [portal,film,video,practice,original,router]=await Promise.all(['portal-routes','film-library','video-study-library','practice/application','originals-application','create-router'].map(name=>moduleAt(root,name)));
  const books=JSON.parse(await readFile(resolve(root,'apps/web/data/originals-catalogue.json')));
  return {router:router.createRouter,books,owners:[portal.createPublicPortalApplication(),film.createFilmLibrary(),video.createVideoStudyLibrary(),original.createOriginalsApplication({books}),practice.createPracticeApplication()]};
}
const [old,now]=await Promise.all([source(mac),source(current)]);
const cases=[];
const add=(path,status=200,method='GET',headers={},bytesHash=null)=>cases.push({path,status,method,headers,bytesHash});
for(const path of ['/films','/films/','/films/api/catalogue','/videos','/videos/','/videos/api/catalogue','/zh/practice','/zh/practice/','/zh/library','/zh/library/','/_dharmagate/portal/style.css','/_dharmagate/portal/navigation.js','/_dharmagate/portal/excerpts.js','/practice/portal.css','/practice/portal.js','/practice','/practice/','/practice/timer','/practice/sounds','/practice/history','/practice/audio/licenses.json','/canon/originals','/canon/originals/','/canon/originals/client.js','/canon/originals/style.css']){
  add(path);add(path,200,'HEAD');add(path,405,'POST');
}
const practiceSource=await readFile(resolve(mac,'apps/web/src/practice/application.mjs'),'utf8');
const scripts=new Set([...practiceSource.matchAll(/'(\/practice\/[a-z-]+\.m?js)':/g)].map(match=>match[1]));
assert.equal(scripts.size,20);
for(const path of scripts) add(path);
for(const book of old.books) {
  for(const [index,frame] of book.frames.entries()){
    add('/canon/originals/'+book.id+'?page='+(index+1),200,index===0?'GET':'HEAD');
    add(frame.imageUrl,503,index===0?'GET':'HEAD');
  }
  add('/canon/originals/'+book.id+'?page='+(book.frames.length+1),400);
}
add('/canon/originals/absent',404);
const background=(await moduleAt(mac,'practice/background-catalogue')).BACKGROUND_TRACKS;
const instruments=(await moduleAt(mac,'practice/instrument-catalogue')).INSTRUMENT_SOUNDS;
for(const track of [...background,...instruments]) add(track.recording.mediaUrl,503);
for(const file of (await readdir(resolve(mac,'apps/web/public/practice-audio'))).filter(name=>name.endsWith('.mp3'))){
  const bytes=await readFile(resolve(mac,'apps/web/public/practice-audio',file));
  const path='/practice/audio/'+file;
  add(path,200,'GET',{},hash(bytes));
  add(path,206,'GET',{range:'bytes=2-12'},hash(bytes.subarray(2,13)));
  add(path,304,'GET',{'if-none-match':'"'+hash(bytes)+'"'});
  add(path,416,'GET',{range:'bytes='+bytes.length+'-'});
}
async function replay(router,owners,input){
  const request=new Request('https://local.invalid'+input.path,{method:input.method,headers:input.headers});
  const env={},ctx={};let received;
  const dispatch={async fetch(req,bindings,context){
    assert.equal(req,request);assert.equal(bindings,env);assert.equal(context,ctx);
    for(const owner of owners){
      const response=await owner.fetch(req,bindings,context);
      if(response){received=response;return received;}
    }
    throw Error('Missing source route '+input.path);
  }};
  const result=await router(dispatch,'<main>Landing</main>',{worldEntry:true,brandEntry:true}).fetch(request,env,ctx);
  assert.equal(result,received,'outer router replaced '+input.path);
  assert.equal(result.status,input.status,input.method+' '+input.path);
  const bytes=Buffer.from(await result.arrayBuffer());
  if(input.bytesHash) assert.equal(hash(bytes),input.bytesHash,input.path);
  if(input.method==='HEAD') assert.equal(bytes.length,0,input.path);
  return Object.fromEntries(['content-type','allow','content-range','etag'].map(name=>[name,result.headers.get(name)]));
}
const report=[];
for(const input of cases){
  const before=await replay(old.router,old.owners,input);
  assert.deepEqual(await replay(now.router,old.owners,input),before,input.path);
  const today=await replay(now.router,now.owners,input);
  assert.deepEqual(today,before,input.path);
  report.push({method:input.method,path:input.path,headers:input.headers,status:input.status,...(input.bytesHash?{bytesSha256:input.bytesHash}:{})});
}
console.log(JSON.stringify({commit,fingerprint,sourceFiles:sources.length,authEvidence,requests:report.length,replaysPerRequest:3,storage:'unbound',report},null,2));
