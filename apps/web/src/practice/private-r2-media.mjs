import {storageKey} from '../catalog-model.mjs';
import {r2MediaResponse} from './r2-media.mjs';

const formats=new Map([['audio/mpeg','audio'],['audio/mp4','audio'],['audio/ogg','audio'],['video/mp4','video'],['video/webm','video']]);

export function privateR2Catalogue({assets,identity}){
 if(!Array.isArray(assets)||typeof identity?.resolve!=='function'||typeof identity?.canReadPrivate!=='function')throw TypeError('Private media requires an identity boundary');
 return assets.map(asset=>{
  const {id,title,author,license,tenantId,sourceId,assetId,contentVersion,ownerId,bytes,mime,digest}=asset;
  const kind=formats.get(mime);
  if(!kind||typeof ownerId!=='string'||!ownerId||!Number.isSafeInteger(bytes)||bytes<=0)throw TypeError('Invalid private media descriptor');
  const recording={bytes,sha256:digest,storageKey:storageKey({tenantId,sourceId,assetId,contentVersion,kind:'normalized',sha256:digest})};
  return {id,title,author,license,assetId,kind,digest,privateMedia:true,sourceId,contentVersion,
   async canRead(request){
    const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
    if(origin&&origin!==new URL(request.url).origin||site&&!['none','same-origin'].includes(site))return false;
    return identity.canReadPrivate(await identity.resolve(request,tenantId),{ownerId,tenantId});
   },
   read(request,env){return r2MediaResponse(request,recording,env?.PRIVATE_MEDIA,{}, {mime,privateMedia:true})}
  };
 });
}
