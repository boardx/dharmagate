import {sites} from './site-directory-data.mjs';
import {siteSources,locationStatus} from './site-evidence.mjs';

const markerKinds={};
for(const site of sites){
  const sourced=locationStatus(site.position)==='source-referenced' &&
    siteSources[site.id]?.some(source=>source.id===site.position.sourceId);
  if(site.walkUrl)markerKinds[site.id]=sourced?'walk-point':'walk-region';
  else if(sourced)markerKinds[site.id]='point';
}
export function siteMarkerInfo(id,en){
  const kind=markerKinds[id]||'region';
  switch(kind){
    case 'walk-point':return {kind,label:en?'Walkable model terrain · sourced site reference point':'可步行示意地形 · 有出处的地点参考点'};
    case 'walk-region':return {kind,label:en?'Walkable model terrain · regional location only':'可步行示意地形 · 地区级定位'};
    case 'point':return {kind,label:en?'Sourced site reference point':'有出处的地点参考点'};
    default:return {kind,label:en?'Regional location only':'地区级定位'};
  }
}
export const mapMarkerInfoSource='const markerKinds='+JSON.stringify(markerKinds)+';\nexport '+siteMarkerInfo.toString();
