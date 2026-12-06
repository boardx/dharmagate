// Development regression against loopback workerd and two fresh local R2 buckets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {storageKey} from '../../apps/web/src/catalog-model.mjs';
import {publicAssetKey} from '../../apps/web/src/asset-storage/application.mjs';
const [deps,out]=process.argv.slice(2);
if(!deps||!out)throw Error('Expected dependency node_modules directory and local output directory');
const {Miniflare}=await import(resolve(deps,'miniflare/dist/src/index.js'));
const {build}=await import(resolve(deps,'esbuild/lib/main.js'));
await mkdir(out,{recursive:true});
const hash=data=>createHash('sha256').update(data).digest('hex');
const original='Synthetic original v1',publicThumbnail='Synthetic public thumbnail';
const pin={tenantId:'demo',sourceId:'local',assetId:'document',contentVersion:'v1'};
const approvedPublic={bytes:Buffer.byteLength(publicThumbnail),sha256:hash(publicThumbnail),rightsVersion:1,proofSha256:'1'.repeat(64)};
const source=`
import {createAssetStorage} from './apps/web/src/asset-storage/application.mjs';
import {createIdentityBoundary} from './apps/web/src/identity-boundary.mjs';
import {createRouter} from './apps/web/src/create-router.mjs';
const identity=createIdentityBoundary({
 readLegacySession:r=>{const id={'dg=owner':'owner@example.invalid','dg=other':'other','dg=foreign':'foreign'}[r.headers.get('cookie')];return id&&{user:{id},expires:'2099-01-01T00:00:00Z'}},
 lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId:subjectId==='foreign'?'elsewhere':tenantId,role:'member'})
});
export default {fetch(request,e,ctx){
 const assetStorage=createAssetStorage({origin:new URL(request.url).origin,tenantId:'demo',privateBucket:e.PRIVATE,publicBucket:e.PUBLIC,identity,maxBytes:512,
 resolveAsset:async pin=>pin.sourceId==='local'&&pin.assetId==='document'&&['v1','v2','fault'].includes(pin.contentVersion)&&
 ({...pin,ownerId:'owner@example.invalid',allowUpload:true,publicFiles:pin.contentVersion==='v1'?{thumbnail:JSON.parse(await (await e.PRIVATE.get('public-descriptor')).text())}:{}}),
 ledger:{getCurrent:async(assetId)=>await e.PRIVATE.head('enabled')&&({assetId,...JSON.parse(await (await e.PRIVATE.get('enabled')).text()),status:'approved',expiresAt:null,evidence:{snapshotSha256:'1'.repeat(64),reviewedBy:'dev'},permissions:{metadata_index:'allowed',public_display:'allowed',preserve_original:'allowed',download:'allowed',derive:'allowed'}})}
 });
 return createRouter({fetch:()=>new Response(null,{status:404})},'',{assetStorage}).fetch(request,e,ctx);
}};`;
const worker=resolve(out,'asset-worker.mjs');
await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',outfile:worker});
let outbound=0;
const mf=new Miniflare({modules:true,host:'127.0.0.1',port:0,modulesRoot:resolve(out),scriptPath:worker,compatibilityDate:'2025-11-18',r2Buckets:['PRIVATE','PUBLIC'],outboundService:()=>{outbound++;return new Response(null,{status:503})}});
try{
 const priv=await mf.getR2Bucket('PRIVATE'),pub=await mf.getR2Bucket('PUBLIC');
 await priv.put('enabled',JSON.stringify({rightsVersion:1}));
 await priv.put('public-descriptor',JSON.stringify(approvedPublic));
 await pub.put(publicAssetKey(pin,'thumbnail',approvedPublic.sha256),publicThumbnail);
 const base=(await mf.ready).origin;
 const path=(kind,version='v1',isPublic=false)=>base+(isPublic?'/assets/public/':'/api/assets/')+'local/document/'+version+'/'+kind;
 const get=(kind,version='v1',cookie='dg=owner',isPublic=false)=>fetch(path(kind,version,isPublic),{headers:{cookie}});
 const put=(kind,body,receipt,version='v1',parent=hash(original),expected=hash(body))=>fetch(path(kind,version),{method:'PUT',body,headers:{
   cookie:'dg=owner',origin:base,'sec-fetch-site':'same-origin','x-dg-storage':'1','x-evidence-id':receipt,'x-content-sha256':expected,'x-original-sha256':parent}});
 const status=async(p,code)=>{const r=await p;assert.equal(r.status,code,await r.clone().text());return r};
 const key=(kind,text,version='v1')=>storageKey({...pin,contentVersion:version,kind,sha256:hash(text)});
 await status(put('original',original,'proof1'),201);
 const originalKey=key('original',original);
 const first=await priv.get(originalKey);assert.equal(hash(Buffer.from(await first.arrayBuffer())),hash(original));
 await status(put('original',original,'proof1'),200);
 await status(put('original',original,'proof2'),201);
 const concurrent=await Promise.all(['proof3','proof4','proof5'].map(id=>put('original',original,id)));
 assert.deepEqual(concurrent.map(r=>r.status),[201,201,201]);
 assert.equal((await priv.head(originalKey)).version,first.version);
 const derivative='Synthetic private derivative';
 for(const kind of ['normalized','ocr','transcript','thumbnail']){
   await status(put(kind,derivative,'proof-'+kind),201);
   assert.equal(await (await priv.get(key(kind,derivative))).text(),derivative);
   assert.equal(await (await status(get(kind),200)).text(),derivative);
 }
 for(const cookie of ['','dg=other','dg=foreign']){
   for(const kind of ['manifest','original','thumbnail'])await status(get(kind,'v1',cookie),404);
 }
 assert.equal(await(await status(get('thumbnail','v1','',true),200)).text(),publicThumbnail);
 await status(get('original','v1','',true),404);
 await status(fetch(base+'/'+originalKey),404);
 await status(put('original','a changed original','new'),409);
 await status(put('ocr',derivative,'proof1'),409);
 await status(put('ocr',derivative,'wrong-parent','v1','0'.repeat(64)),409);
 await status(put('original','hash mismatch','wrong','v2',undefined,'0'.repeat(64)),422);
 await status(put('original','x'.repeat(513),'oversize','v2'),413);
 const history=async(version='v1')=>(await(await status(get('manifest',version),200)).json()).entries;
 const entries=await history();assert.equal(entries.length,9);assert.equal(new Set(entries.map(r=>r.receiptId)).size,9);
 assert.ok(entries.every(r=>r.originalSha256===hash(original)&&r.rightsVersion===1&&r.proofSha256==='1'.repeat(64)));
 await status(put('original','Synthetic original v2','proof1','v2'),201);
 assert.equal((await history('v2')).length,1);assert.deepEqual(await history(),entries);
 assert.equal(await(await get('original')).text(),original);
 await priv.put(key('original',original,'fault'),'x'.repeat(original.length));
 await status(put('original',original,'fault-proof','fault'),503);
 await status(get('manifest','fault'),404);
 await priv.put(originalKey,'x'.repeat(original.length));
 await status(get('original'),503);await status(put('original',original,'proof1'),503);assert.deepEqual(await history(),entries);
 await priv.delete('enabled');await status(get('manifest'),404);await status(get('thumbnail','v1','',true),404);
 // Restoring permission is a new authorization action, including changes in a parent grant.
 await priv.put(originalKey,original);
 const grant=async(version,parent)=>priv.put('enabled',JSON.stringify({rightsVersion:version,
   dependencyStamp:JSON.stringify([['document',version],['parent',parent]])}));
 await grant(2,1);
 await status(get('original'),404);await status(get('ocr'),404);
 await status(get('thumbnail','v1','',true),404);
 await status(put('original',original,'proof1'),409);
 await status(put('ocr',derivative,'fresh-ocr'),409);
 await status(put('original',original,'fresh-original'),201);
 await status(put('ocr',derivative,'fresh-ocr'),201);
 assert.equal(await(await status(get('ocr'),200)).text(),derivative);
 const beforeParentChange=await history();
 assert.deepEqual(beforeParentChange.slice(0,entries.length),entries);
 assert.equal(beforeParentChange.at(-1).dependencySha256,hash(JSON.stringify([['document',2],['parent',1]])));
 await priv.put('public-descriptor',JSON.stringify({...approvedPublic,rightsVersion:2,dependencySha256:beforeParentChange.at(-1).dependencySha256}));
 await status(get('thumbnail','v1','',true),200);
 await grant(2,2);
 await status(get('thumbnail','v1','',true),404);
 await status(get('original'),404);await status(get('ocr'),404);
 await status(put('original',original,'fresh-original'),409);
 await status(put('ocr',derivative,'after-parent-ocr'),409);
 assert.deepEqual(await history(),beforeParentChange);
 assert.equal(outbound,0);
 const result={host:'loopback workerd/Miniflare',buckets:2,verifiedHash:hash(original),bytes:Buffer.byteLength(original),kinds:['original','normalized','ocr','transcript','thumbnail'],
 concurrentAppends:concurrent.length,v1HistoricalReceipts:entries.length,v2HistoricalReceipts:1,duplicateRetainedObjectVersion:true,privateDenials:['anonymous','other owner','foreign tenant','public path'],tamperedReadbackStatus:503,revokedStatus:404,regrantRequiresCurrentOriginalAndDerivative:true,parentGrantRevisionIsolated:true,retainedHistoricalReceipts:beforeParentChange.length,outbound};
 await writeFile(join(out,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await mf.dispose()}
