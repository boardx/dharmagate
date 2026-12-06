import {storageKey} from '../catalog-model.mjs';
import {evaluateRights} from '../rights-policy.mjs';

const kinds=['original','normalized','ocr','transcript','thumbnail'];
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
class StorageFault extends Error {}
const fail=(status,code)=>{throw Object.assign(new StorageFault(code),{status,code});};
const headers={'cache-control':'private, no-store','vary':'Cookie, Origin','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const prefix=({tenantId,sourceId,assetId,contentVersion})=>[tenantId,sourceId,assetId,contentVersion].join('/');
const manifestKey=pin=>'private-manifests/'+prefix(pin)+'.json';
export function publicAssetKey(pin,kind,sha256){
  return 'public/'+storageKey({...pin,kind,sha256}).slice('private/'.length);
}
async function readBytes(stream,limit){
  if(!stream?.getReader)fail(400,'BODY_REQUIRED');
  const reader=stream.getReader(),parts=[];let size=0;
  try{
    for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>limit){await reader.cancel();fail(413,'SIZE_LIMIT');}parts.push(value);}
  }finally{reader.releaseLock();}
  const out=new Uint8Array(size);let offset=0;for(const p of parts){out.set(p,offset);offset+=p.byteLength;}
  return out;
}
async function readVerified(bucket,key,expected,size){
  const object=await bucket.get(key);
  if(!object||object.key!==key||object.size!==size){await object?.body?.cancel();fail(503,'OBJECT_UNVERIFIED');}
  const bytes=await readBytes(object.body,size);
  if(bytes.byteLength!==size||await sha(bytes)!==expected)fail(503,'OBJECT_UNVERIFIED');
  return bytes;
}
async function getManifest(bucket,pin,maxBytes){
  const key=manifestKey(pin),object=await bucket.get(key);
  if(!object)return {entries:[],etag:null};
  if(object.key!==key||!object.etag||object.size>196608){await object.body?.cancel();fail(503,'MANIFEST_UNVERIFIED');}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBytes(object.body,196608)));
  if(data.format!==1||data.path!==prefix(pin)||!Array.isArray(data.entries)||!data.entries.length||data.entries.length>256)fail(503,'MANIFEST_UNVERIFIED');
  const seen=new Set(),byKind=new Map();
  for(const r of data.entries){
    if(!r||Object.keys(r).length!==(Object.hasOwn(r,'dependencySha256')?9:8)||Object.hasOwn(r,'dependencySha256')&&!digest(r.dependencySha256)||!digest(r.originalSha256)||!id(r.receiptId)||seen.has(r.receiptId)||!kinds.includes(r.kind)||!digest(r.sha256)||!digest(r.proofSha256)||
      !Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>maxBytes||!Number.isSafeInteger(r.rightsVersion)||r.rightsVersion<1||
      !Number.isSafeInteger(r.at)||r.at<0||r.originalSha256!==(r.kind==='original'?r.sha256:byKind.get('original'))||
      byKind.has(r.kind)&&byKind.get(r.kind)!==r.sha256)fail(503,'MANIFEST_UNVERIFIED');
    seen.add(r.receiptId);byKind.set(r.kind,r.sha256);
  }
  return {entries:data.entries,etag:object.etag};
}

export function createAssetStorage({origin,tenantId,privateBucket,publicBucket,identity,resolveAsset,ledger,clock=Date.now,maxBytes=32*1024*1024}={}){
  if(!id(tenantId)||new URL(origin).origin!==origin||!privateBucket?.put||!privateBucket?.get||publicBucket===privateBucket||
    typeof identity?.resolve!=='function'||typeof identity.canReadPrivate!=='function'||typeof resolveAsset!=='function'||!ledger?.getCurrent||
    !Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>32*1024*1024)throw TypeError('EXPLICIT_STORAGE_BINDINGS_REQUIRED');
  async function access(request,pin,action,env){
    const resource=await resolveAsset(pin,request,env);
    if(!resource||typeof resource.ownerId!=='string'||!resource.ownerId||resource.tenantId!==pin.tenantId||resource.sourceId!==pin.sourceId||
      resource.assetId!==pin.assetId||resource.contentVersion!==pin.contentVersion)fail(404,'NOT_FOUND');
    let actor;
    if(action!=='public'){
      actor=await identity.resolve(request,pin.tenantId);
      if(!identity.canReadPrivate(actor,{tenantId:pin.tenantId,ownerId:resource.ownerId})||action==='upload'&&resource.allowUpload!==true)fail(404,'NOT_FOUND');
    }
    const rights=await ledger.getCurrent(pin.assetId,request,env);
    const purposes=action==='public'?['public_display']:action==='upload'?(pin.kind==='original'?['preserve_original']:['preserve_original','derive']):
      pin.kind==='manifest'?['metadata_index']:['download'];
    if(rights?.assetId!==pin.assetId||!purposes.every(p=>evaluateRights(rights,p,clock()).allowed))fail(404,'NOT_FOUND');
    const published=action==='public'&&resource.publicFiles?.[pin.kind];
    // The legacy receipt already pins a single root grant. A chain needs its own pin.
    const stamp=rights.dependencyStamp;
    if(stamp!=null && (typeof stamp!=='string'||!stamp.length))fail(503,'INVALID_RIGHTS_STAMP');
    const dependencySha256=stamp && stamp!==JSON.stringify([[pin.assetId,rights.rightsVersion]])
      ?await sha(new TextEncoder().encode(stamp)):null;
    return {owner:resource.ownerId,rightsVersion:rights.rightsVersion,proofSha256:rights.evidence.snapshotSha256,
      dependencySha256,publicPin:published?{bytes:published.bytes,sha256:published.sha256,rightsVersion:published.rightsVersion,proofSha256:published.proofSha256,dependencySha256:published.dependencySha256}:null};
  }
  return {async fetch(request,env){
    const url=new URL(request.url),match=/^\/(api\/assets|assets\/public)\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\/([A-Za-z]+)$/.exec(url.pathname);
    if(!match)return null;
    const [,route,sourceId,assetId,contentVersion,kind]=match,pin={tenantId,sourceId,assetId,contentVersion,kind},pub=route==='assets/public';
    try{
      if(url.origin!==origin||url.search||![sourceId,assetId,contentVersion].every(id)||!kinds.includes(kind)&&kind!=='manifest')fail(404,'NOT_FOUND');
      const write=request.method==='PUT';
      if(write?(pub||kind==='manifest'):!['GET','HEAD'].includes(request.method))fail(405,'METHOD_NOT_ALLOWED');
      if(write&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('x-dg-storage')!=='1'))fail(403,'ORIGIN_DENIED');
      const action=pub?'public':write?'upload':'read',grant=await access(request,pin,action,env);
      const confirm=async()=>{if(JSON.stringify(grant)!==JSON.stringify(await access(request,pin,action,env)))fail(409,'AUTHORITY_CHANGED');};
      const currentReceipt=r=>r.rightsVersion===grant.rightsVersion && r.proofSha256===grant.proofSha256 &&
        (r.dependencySha256??null)===(grant.dependencySha256??null);
      if(pub){
        const r=grant.publicPin;
        if(!publicBucket||kind==='manifest'||!r||!currentReceipt(r)||!digest(r.sha256)||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>maxBytes)fail(404,'NOT_FOUND');
        const bytes=await readVerified(publicBucket,publicAssetKey(pin,kind,r.sha256),r.sha256,r.bytes);await confirm();
        return file(request,bytes,r.sha256);
      }
      let manifest=await getManifest(privateBucket,pin,maxBytes);
      if(!write){
        if(!manifest.etag)fail(404,'NOT_FOUND');
        if(kind==='manifest'){await confirm();return new Response(request.method==='HEAD'?null:JSON.stringify({sourceId,assetId,contentVersion,entries:manifest.entries}),{headers:{...headers,'content-type':'application/json'}});}
        const r=manifest.entries.find(e=>e.kind===kind&&currentReceipt(e));if(!r)fail(404,'NOT_FOUND');
        const bytes=await readVerified(privateBucket,storageKey({...pin,sha256:r.sha256}),r.sha256,r.bytes);await confirm();
        return file(request,bytes);
      }
      const receiptId=request.headers.get('x-evidence-id'),expected=request.headers.get('x-content-sha256');
      const parent=kind==='original'?expected:request.headers.get('x-original-sha256');
      if(!id(receiptId)||!digest(expected)||!digest(parent))fail(400,'INVALID_UPLOAD_PIN');
      const bytes=await readBytes(request.body,maxBytes);if(!bytes.length||await sha(bytes)!==expected)fail(422,'UPLOAD_HASH_MISMATCH');
      function check(m){
        const old=m.entries.find(r=>r.receiptId===receiptId);
        if(old&&(!currentReceipt(old)||old.kind!==kind||old.sha256!==expected||old.bytes!==bytes.length||old.originalSha256!==parent))fail(409,'EVIDENCE_ID_CONFLICT');
        if(kind!=='original'&&!m.entries.some(r=>r.kind==='original'&&r.sha256===parent&&currentReceipt(r)))fail(409,'ORIGINAL_PIN_REQUIRED');
        if(m.entries.some(r=>r.kind===kind&&r.sha256!==expected))fail(409,'NEW_VERSION_REQUIRED');
        if(!old&&m.entries.length>=256)fail(409,'MANIFEST_FULL');return old;
      }
      check(manifest);await confirm();
      if(kind!=='original'){
        const original=manifest.entries.find(r=>r.kind==='original');
        await readVerified(privateBucket,storageKey({...pin,kind:'original',sha256:parent}),parent,original.bytes);
      }
      const objectKey=storageKey({...pin,sha256:expected});
      await privateBucket.put(objectKey,bytes,{sha256:expected,onlyIf:new Headers({'if-none-match':'*'})});
      // A successful put or a concurrent duplicate is admitted only after a full independent read.
      await readVerified(privateBucket,objectKey,expected,bytes.length);
      for(let retry=0;retry<5;retry++){
        const old=check(manifest);await confirm();if(old)return json({receipt:old,duplicate:true});
        const receipt={receiptId,kind,sha256:expected,bytes:bytes.length,originalSha256:parent,rightsVersion:grant.rightsVersion,proofSha256:grant.proofSha256,...(grant.dependencySha256?{dependencySha256:grant.dependencySha256}:{}),at:clock()};
        const body=JSON.stringify({format:1,path:prefix(pin),entries:[...manifest.entries,receipt]});
        const committed=await privateBucket.put(manifestKey(pin),body,{onlyIf:new Headers(manifest.etag?{'if-match':'"'+manifest.etag+'"'}:{'if-none-match':'*'})});
        if(committed){await confirm();return json({receipt,duplicate:false},201);}
        manifest=await getManifest(privateBucket,pin,maxBytes);
      }
      fail(409,'MANIFEST_CHANGED_RETRY');
    }catch(e){return json({error:e instanceof StorageFault?e.code:'STORAGE_UNAVAILABLE'},e instanceof StorageFault?e.status:503);}
  }};
}
function file(request,bytes,verifiedPublicHash){
  return new Response(request.method==='HEAD'?null:bytes,{headers:{...headers,...(verifiedPublicHash?{etag:'"'+verifiedPublicHash+'"'}:{}),'content-length':String(bytes.byteLength),'content-type':'application/octet-stream','content-disposition':'attachment'}});
}
