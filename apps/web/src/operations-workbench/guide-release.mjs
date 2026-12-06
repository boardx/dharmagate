import {evaluateRights} from '../rights-policy.mjs';
import {fail} from './model.mjs';

const assetPattern=/^\/assets\/public\/[A-Za-z0-9_-]{1,100}\/([A-Za-z0-9_-]{1,100})\/[A-Za-z0-9_-]{1,100}\/(?:original|normalized|ocr|transcript|thumbnail)$/;
export function assetPath(input){
  if(input===undefined||input==='')return null;
  if(typeof input!=='string'||!assetPattern.test(input))fail(400,'INVALID_PUBLIC_ASSET');
  return input;
}
export async function checkGuideAsset(path,{ledger,storage,origin,clock,env,method='HEAD'}){
  const id=assetPattern.exec(path)?.[1];
  if(!id||!ledger?.getCurrent||!storage?.fetch)fail(409,'GUIDE_ASSET_UNVERIFIED');
  async function rights(){
    const row=await ledger.getCurrent(id);
    if(row?.assetId!==id||!['public_display','download'].every(p=>evaluateRights(row,p,clock()).allowed))fail(409,'GUIDE_ASSET_UNVERIFIED');
    return [row.rightsVersion,row.evidence.snapshotSha256,row.dependencyStamp??null];
  }
  const grant=await rights();
  const response=await storage.fetch(new Request(new URL(path,origin),{method}),env);
  const etag=response?.headers.get('etag');
  if(response?.status!==200||!/^"[a-f0-9]{64}"$/.test(etag||'')||JSON.stringify(grant)!==JSON.stringify(await rights())){
    await response?.body?.cancel();fail(409,'GUIDE_ASSET_UNVERIFIED');
  }
  return {pin:JSON.stringify([path,...grant,etag]),response};
}
