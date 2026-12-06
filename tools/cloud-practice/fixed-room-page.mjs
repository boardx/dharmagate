import {globePreviewPage} from './globe-preview.mjs';
import {fixedRoomControls} from './fixed-room-controls.mjs';
import {huazangMapReference} from '../../apps/web/src/earth/huazang-guide.mjs';
export function roomPage(en){
 const {latitude,longitude,source}=huazangMapReference;
 const label=en?'Golden Summit · Huazang Temple':'金顶华藏寺';
 const anchor={latitude,longitude};
 const sample={id:'DG-01',name:label,label:en?'Schematic gate':'示意山门',sources:[source],anchor,gate:{},defaultPoint:'huazang',
  childPoints:[{id:'huazang',label,anchor,description:en?'Temple-area map reference':'寺院片区参考点'}]};
 return globePreviewPage(en,{samples:[sample],roomControls:fixedRoomControls(en),base:'/sdk/'});
}
