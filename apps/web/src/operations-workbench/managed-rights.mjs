import {firstBatch,firstBatchCommit} from '../canon-first-batch.mjs';
import {purposes} from '../rights-policy.mjs';
import {fail,fields,safeId,evidenceReference,reviewDate} from './model.mjs';

const intactEditions=new Map(firstBatch.map(e=>['cbeta-intact-'+e.id,e]));
export function intactEdition(sourceId){
  if(!sourceId?.startsWith('cbeta-intact-'))return null;
  const edition=intactEditions.get(sourceId);
  if(!edition)fail(400,'EDITION_NOT_IN_FIRST_BATCH');
  return edition;
}
export const cleanupKinds=['original','copy','captions','transcript','thumbnail','index','cache'];
export const rightsKey=id=>'rights.'+id;
export const assetId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,90}$/.test(id);
const text=(value,max)=>typeof value==='string' && value.trim().length>0 && value.length<=max && !/[\u0000-\u001f\u007f]/u.test(value);

export function registration(body,now,previousReviewOn=null) {
  fields(body,['sourceId','sourceVersion','contact','permissions','expiresAt','reviewOn','proof','dependsOn']);
  if(!safeId(body.sourceId)||!safeId(body.sourceVersion)||!text(body.contact,250))fail(400,'INVALID_SOURCE');
  fields(body.permissions,purposes);
  const permissions={};
  for(const purpose of purposes){
    const value=body.permissions[purpose]??'unknown';
    if(!['allowed','denied','unknown','conditional'].includes(value))fail(400,'INVALID_PERMISSION');
    permissions[purpose]=value;
  }
  const edition=intactEdition(body.sourceId);
  if(edition&&(body.sourceVersion!==firstBatchCommit||Object.entries(permissions).some(([use,state])=>
    state==='allowed'&&!['preserve_original','download','redistribution'].includes(use))))fail(400,'FIRST_BATCH_PURPOSE_OR_VERSION');
  // Earlier clients omit reviewOn. Keep any scheduled review when they revise a grant.
  const reviewOn=body.reviewOn===undefined?previousReviewOn:reviewDate(body.reviewOn);
  const expiry=body.expiresAt;
  if(expiry!==null && (!text(expiry,40)||!Number.isFinite(Date.parse(expiry))||Date.parse(expiry)<=now))fail(400,'INVALID_EXPIRY');
  if(!Array.isArray(body.dependsOn)||body.dependsOn.length>24||!body.dependsOn.every(assetId)||
     new Set(body.dependsOn).size!==body.dependsOn.length)fail(400,'INVALID_DEPENDENCIES');
  return {sourceId:body.sourceId,sourceVersion:body.sourceVersion,contact:body.contact.trim(),permissions,reviewOn,
    expiresAt:expiry===null?null:new Date(expiry).toISOString(),proof:evidenceReference(body.proof),dependsOn:[...body.dependsOn].sort()};
}

// Only expose purpose grants to readers. Contact details, operator identities and
// historical cleanup records stay in the administrative store.
export function createManagedRightsLedger(store,{authorizeMediaRead}={}) {
  return {async getCurrent(id,request,env){
    if(!assetId(id))return null;
    const rows=new Map();
    async function visit(key,path){
      if(path.has(key))return false;
      if(rows.has(key))return true;
      if(rows.size>=100)return false;
      if(request && (typeof authorizeMediaRead!=='function'||await authorizeMediaRead(key,request,env)!==true))return false;
      const row=await store.get(rightsKey(key));
      if(row?.category!=='asset-rights'||row.assetId!==key||row.status!=='approved')return false;
      rows.set(key,row);
      const next=new Set(path).add(key);
      for(const parent of row.registration.dependsOn)if(!await visit(parent,next))return false;
      return true;
    }
    if(!await visit(id,new Set()))return null;
    const root=rows.get(id),records=[...rows.values()];
    const permissions=Object.fromEntries(purposes.map(p=>[p,records.every(r=>r.registration.permissions[p]==='allowed')?'allowed':'denied']));
    const expiries=records.map(r=>r.registration.expiresAt).filter(Boolean).sort();
    const dependencyStamp=JSON.stringify(records.map(r=>[r.assetId,r.rightsVersion]).sort(([a],[b])=>a.localeCompare(b)));
    return {assetId:id,status:'approved',rightsVersion:root.rightsVersion,expiresAt:expiries[0]??null,permissions,dependencyStamp,
      evidence:{snapshotSha256:root.proof.contentSha256,reviewedBy:root.reviewedBy}};
  }};
}

export function validateTargets(list){
  if(!Array.isArray(list)||list.length>300)fail(503,'INVALID_INVENTORY');
  const unique=new Set();
  return list.map(item=>{
    if(!item||!assetId(item.assetId)||!safeId(item.objectId)||!safeId(item.generation))fail(503,'INVALID_INVENTORY');
    const key=JSON.stringify([item.assetId,item.objectId,item.generation]);
    if(unique.has(key))fail(503,'INVALID_INVENTORY');
    unique.add(key);
    return {assetId:item.assetId,objectId:item.objectId,generation:item.generation,status:'pending',attempts:0};
  });
}
