// Browser-discovered anchors from the original five Mac handlers, compared with today's implementations.
// Usage: node check-source-entry-links.mjs MAC_CHECKOUT CURRENT_CHECKOUT OUT
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const [mac,current,out]=process.argv.slice(2);assert.ok(out);
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const seed=['/zh/library','/zh/practice','/films','/videos','/practice','/practice/timer','/practice/sounds','/practice/history','/canon/originals','/canon/originals/nijl-200019041?page=1','/canon/originals/kyoto-rb00009556?page=1'];
const modules=['portal-routes','film-library','video-study-library','originals-application','practice/application'];
const names=['portal','films','videos','originals','practice'];
function digest(s){return createHash('sha256').update(s).digest('hex');}
async function checkPin(){
  const files=[];
  async function walk(dir){for(const entry of await readdir(join(mac,dir),{withFileTypes:true})){const p=dir+'/'+entry.name;if(entry.isDirectory())await walk(p);else files.push(p);}}
  for(const dir of ['apps/web/src','apps/web/data','apps/web/public/practice-audio'])await walk(dir);
  const rows=await Promise.all(files.sort().map(async p=>p+'\0'+digest(await readFile(join(mac,p)))+'\n'));
  const hash=digest(rows.join(''));assert.equal(hash,'0b6512efca7057a071540da106519ead45ee028c148f05a67139d4204bea0568');
  return {commit:'02c7be342d79cbcdb19f20cf0958d5e2b5034893',files:files.length,sha256:hash};
}
async function open(root){
  const [portal,films,videos,originals,practice]=await Promise.all(modules.map(m=>import(pathToFileURL(resolve(root,'apps/web/src/'+m+'.mjs')).href)));
  const books=JSON.parse(await readFile(resolve(root,'apps/web/data/originals-catalogue.json')));
  const owners=[portal.createPublicPortalApplication(),films.createFilmLibrary(),videos.createVideoStudyLibrary(),originals.createOriginalsApplication({books}),practice.createPracticeApplication()];
  let origin;
  const srv=createServer(async(req,res)=>{
    try{
      if(req.headers.host!==new URL(origin).host||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(400).end();return;}
      const request=new Request(origin+req.url,{method:req.method,headers:req.headers});
      for(const [i,owner] of owners.entries()){
        const response=await owner.fetch(request,{});
        if(response){res.writeHead(response.status,{...Object.fromEntries(response.headers),'x-development-source-owner':names[i]});res.end(Buffer.from(await response.arrayBuffer()));return;}
      }
      // Deliberately no fallback HTML for missing owners or unavailable remote applications.
      res.writeHead(501,{'cache-control':'no-store'}).end();
    }catch{res.writeHead(500).end();}
  });
  await new Promise((ok,fail)=>{srv.once('error',fail);srv.listen(0,'127.0.0.1',ok);});
  origin='http://127.0.0.1:'+srv.address().port;
  return {origin,close:()=>new Promise(done=>{srv.close(done);srv.closeAllConnections();})};
}
const relative=u=>u.pathname+u.search+u.hash;
async function inventory(root){
  const host=await open(root),ctx=await browser.newContext(),page=await ctx.newPage();
  await ctx.route(url=>url.origin!==host.origin,route=>route.abort());
  const anchors=[],external={},destinations=new Map();
  try{
    for(const from of seed){
      const response=await page.goto(host.origin+from);
      assert.equal(response.status(),200,from);
      const extracted=await page.locator('a[href]').evaluateAll(nodes=>nodes.map(a=>({url:a.href,label:(a.textContent||a.getAttribute('aria-label')||'').trim().slice(0,120)})));
      const seen=new Set();
      for(const {url,label} of extracted){
        const u=new URL(url);
        if(!['http:','https:'].includes(u.protocol))continue;
        if(u.origin!==host.origin&&u.origin!=='https://dharmagate.us'){external[u.hostname]=(external[u.hostname]||0)+1;continue;}
        const to=relative(u);if(seen.has(to))continue;seen.add(to);
        anchors.push({from,to,label,sourceOwner:response.headers()['x-development-source-owner']});
      }
    }
    for(const {to} of anchors){
      const u=new URL(to,host.origin),path=u.pathname+u.search;
      if(destinations.has(path))continue;
      const res=await page.request.get(host.origin+path);
      const type=res.headers()['content-type']||'',owner=res.headers()['x-development-source-owner']||null;
      const markup=owner&&res.ok()&&type.includes('text/html')?await res.text():null;
      const ids=markup===null?null:await page.evaluate(markup=>Array.from(new DOMParser().parseFromString(markup,'text/html').querySelectorAll('[id]'),e=>e.id),markup);
      destinations.set(path,{owner,status:res.status(),ids});
    }
    for(const anchor of anchors){
      const u=new URL(anchor.to,host.origin),dest=destinations.get(u.pathname+u.search);
      anchor.targetOwner=dest.owner;anchor.httpStatus=dest.status;
      anchor.state=!dest.owner?'outside-five-handlers':dest.status!==200?'handler-status-'+dest.status:!u.hash?'opens':
        dest.ids?.includes(decodeURIComponent(u.hash.slice(1)))?'anchor-found':'fragment-needs-client-check';
    }
    return {anchors,externalReferencesByHost:external};
  }finally{await ctx.close();await host.close();}
}
async function clickRoutes(root,mobile){
  const host=await open(root),ctx=await browser.newContext({viewport:{width:mobile?390:1080,height:800},isMobile:mobile,hasTouch:mobile}),page=await ctx.newPage();
  await ctx.route(url=>url.origin!==host.origin,route=>route.abort());
  const rows=[];
  try{
    for(const [from,selector] of [
       ['/zh/library','a[href="/canon/originals"]'],['/zh/practice','a[href="/practice/timer"]'],
       ['/zh/practice','a[href="/practice/sounds"]'],['/zh/practice','a[href="/practice/history"]'],
       ['/zh/library','a[href="/videos"]'],['/videos','a[href="/films"]'],
       ['/videos','.start a[href^="#v-"]'],['/videos','.topics a[href*="kind="]'],
       ['/videos','a[href="/videos/api/catalogue"]'],['/films','a[href="/films/api/catalogue"]']
    ]){
      await page.goto(host.origin+from);const link=page.locator(selector).first();await link.waitFor();
      const to=new URL(await link.getAttribute('href'),page.url());
      if(mobile)await link.tap();else{await link.focus();await link.press('Enter');}
      await page.waitForURL(to.href);
      if(to.hash)assert.equal(await page.locator('[id="'+decodeURIComponent(to.hash.slice(1))+'"]').count(),1);
      else if(to.pathname.includes('/api/'))assert.ok(JSON.parse(await page.locator('body').innerText()).items.length>0);
      else {
        const heading=page.getByRole('heading').first();await heading.waitFor({timeout:7000}).catch(async error=>{throw Error(JSON.stringify({from,to:relative(to),mobile,title:await page.title(),text:(await page.locator('body').innerText()).slice(0,220),main:await page.locator('main').evaluateAll(ms=>ms.map(m=>[m.hidden,m.innerText.slice(0,80)]))})+' '+error);});
      }
      rows.push({from,to:relative(to),input:mobile?'touch':'keyboard'});
    }
    return rows;
  }finally{await ctx.close();await host.close();}
}
try{
 const baseline=await checkPin();
 const [prior,today]=await Promise.all([inventory(mac),inventory(current)]);
 const held=new Map(today.anchors.map(a=>[a.from+'\0'+a.to,a]));
 const changed=prior.anchors.filter(a=>['opens','anchor-found'].includes(a.state)&&!['opens','anchor-found'].includes(held.get(a.from+'\0'+a.to)?.state)).map(a=>({from:a.from,to:a.to,previous:a.state,current:held.get(a.from+'\0'+a.to)?.state??'link-not-emitted'}));
 assert.deepEqual(changed,[],'A working link from the recovered source is no longer reachable');
 const paths=[...new Set(prior.anchors.map(row=>row.to))];
 const gestures=(await Promise.all([clickRoutes(current,false),clickRoutes(current,true)])).flat();
 const baselineGestures=(await Promise.all([clickRoutes(mac,false),clickRoutes(mac,true)])).flat();
 assert.deepEqual(gestures,baselineGestures,'Legacy interactive destinations changed');
 await mkdir(out,{recursive:true});
 await writeFile(join(out,'source-links.json'),JSON.stringify({baseline,seeds:seed,baselineDistinctTargets:paths.length,prior,today,changed,gestures,baselineGestures},null,2));
}finally{await browser.close();}
