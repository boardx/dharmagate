// Local storage implementation for the operations rights inventory and quarantine contract.
import {cleanupKinds,assetId} from '../../apps/web/src/operations-workbench/managed-rights.mjs';
import {safeId} from '../../apps/web/src/operations-workbench/model.mjs';
import {createRightsGuard} from '../../apps/web/src/rights-policy.mjs';

export function openQuarantine(db){
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS dg_media_objects (
   id INTEGER PRIMARY KEY, asset TEXT NOT NULL, kind TEXT NOT NULL, object_name TEXT NOT NULL,
   generation TEXT NOT NULL, payload BLOB NOT NULL, quarantined INTEGER NOT NULL DEFAULT 0,
   UNIQUE(asset,kind,object_name,generation));
 CREATE TABLE IF NOT EXISTS dg_media_paths (
   object INTEGER NOT NULL REFERENCES dg_media_objects(id), path INTEGER NOT NULL, asset TEXT NOT NULL,
   source TEXT NOT NULL, version TEXT NOT NULL, grant_version INTEGER NOT NULL, withdrawn INTEGER NOT NULL DEFAULT 0,
   PRIMARY KEY(object,path,asset));
 CREATE INDEX IF NOT EXISTS dg_media_origin ON dg_media_paths(asset,source,version,grant_version);
 CREATE TABLE IF NOT EXISTS dg_media_closed_inventory (
   asset TEXT NOT NULL, source TEXT NOT NULL, version TEXT NOT NULL, grant_version INTEGER NOT NULL, kind TEXT NOT NULL,
   PRIMARY KEY(asset,source,version,grant_version,kind));
 CREATE TABLE IF NOT EXISTS dg_media_receipts (
   token TEXT PRIMARY KEY, generation TEXT NOT NULL, status TEXT NOT NULL, receipt_id TEXT NOT NULL);`);
 function transaction(body){
  db.exec('BEGIN IMMEDIATE');
  try{const result=body();db.exec('COMMIT');return result}
  catch(error){db.exec('ROLLBACK');throw error}
 }
 const refArgs=p=>[p.assetId,p.sourceId,p.sourceVersion,p.rightsVersion];
 const ref='p.asset=? AND p.source=? AND p.version=? AND p.grant_version=?';
 function objectRow(target){
  return db.prepare('SELECT id,quarantined FROM dg_media_objects WHERE asset=? AND kind=? AND object_name=? AND generation=?')
   .get(target.assetId,target.kind,target.objectId,target.generation);
 }
 function quarantineIfUnreferenced(pin){
  return transaction(()=>{
   const receipt=db.prepare('SELECT token,generation,status,receipt_id AS receiptId FROM dg_media_receipts WHERE token=?').get(pin.token);
   if(receipt)return receipt;
   const target=objectRow({...pin,assetId:pin.targetAssetId});
   let status='already_absent';
   if(target){
    const changed=db.prepare('UPDATE dg_media_paths AS p SET withdrawn=1 WHERE object=? AND '+ref).run(target.id,...refArgs(pin));
    if(!changed.changes)throw Error('TARGET_DEPENDENCY_CHANGED');
    // Each path is an independently authorized use, with conjunctive parent grants.
    // One revoked parent invalidates its whole path, irrespective of other parents.
    const shared=db.prepare('SELECT path FROM dg_media_paths WHERE object=? GROUP BY path HAVING max(withdrawn)=0 LIMIT 1').get(target.id);
    if(shared)status='retained_shared';
    else{
     db.prepare('UPDATE dg_media_objects SET quarantined=1 WHERE id=?').run(target.id);
     status='quarantined';
    }
   }
   const receiptId='q-'+pin.token;
   db.prepare('INSERT INTO dg_media_receipts VALUES(?,?,?,?)').run(pin.token,pin.generation,status,receiptId);
   return {token:pin.token,generation:pin.generation,status,receiptId};
  });
 }
 return {
  // The ingest caller supplies immutable bytes and authoritative dependency paths.
  add({assetId:id,kind,objectId,generation,payload,paths}){
   if(!assetId(id)||!cleanupKinds.includes(kind)||!safeId(objectId)||!safeId(generation)||!(payload instanceof Uint8Array)||
    !Array.isArray(paths)||!paths.length||paths.some(path=>!Array.isArray(path)||!path.length||path.some(p=>!assetId(p.assetId)||!safeId(p.sourceId)||!safeId(p.sourceVersion)||!Number.isSafeInteger(p.rightsVersion)||p.rightsVersion<1)))throw Error('INVALID_MEDIA_INVENTORY');
   transaction(()=>{
    const row=db.prepare('INSERT INTO dg_media_objects(asset,kind,object_name,generation,payload) VALUES(?,?,?,?,?)').run(id,kind,objectId,generation,payload);
    const append=db.prepare('INSERT INTO dg_media_paths(object,path,asset,source,version,grant_version) VALUES(?,?,?,?,?,?)');
    const closed=db.prepare('SELECT 1 FROM dg_media_closed_inventory WHERE asset=? AND source=? AND version=? AND grant_version=? AND kind=?');
    paths.forEach((path,i)=>path.forEach(pin=>{
     if(closed.get(...refArgs(pin),kind))throw Error('WITHDRAWN_INVENTORY');
     append.run(row.lastInsertRowid,i,...refArgs(pin));
    }));
   });
  },
  readRightsInventory(pin){
   return transaction(()=>{
    db.prepare('INSERT OR IGNORE INTO dg_media_closed_inventory VALUES(?,?,?,?,?)').run(...refArgs(pin),pin.kind);
    const targets=db.prepare('SELECT DISTINCT o.asset AS assetId,o.object_name AS objectId,o.generation FROM dg_media_objects o JOIN dg_media_paths p ON p.object=o.id WHERE o.kind=? AND '+ref+' ORDER BY 1,2,3 LIMIT 301').all(pin.kind,...refArgs(pin));
    return {complete:targets.length<=300,targets};
   });
  },
  cleanupAdapters:Object.fromEntries(cleanupKinds.map(k=>[k,{quarantineIfUnreferenced}])),
  async read(target,{ledger,purpose}){
   const row=objectRow(target);
   if(!row||row.quarantined)return null;
   const paths=new Map();
   for(const p of db.prepare('SELECT path,asset,grant_version AS version,withdrawn FROM dg_media_paths WHERE object=? ORDER BY path,asset').all(row.id)){
    if(!paths.has(p.path))paths.set(p.path,[]);
    paths.get(p.path).push(p);
   }
   for(const refs of paths.values()){
    if(refs.some(p=>p.withdrawn))continue;
    // A superseding grant cannot silently authorize material drawn under an older grant.
    const guard=createRightsGuard({ledger:{async getCurrent(id){
     const record=await ledger.getCurrent(id);
     return record?.rightsVersion===refs.find(p=>p.asset===id)?.version?record:null;
    }}});
    try{
     return await guard.read({assetIds:refs.map(p=>p.asset),purpose},
      ()=>db.prepare('SELECT payload FROM dg_media_objects WHERE id=? AND quarantined=0').get(row.id)?.payload??null);
    }catch{continue}
   }
   return null;
  },
 };
}
