import {pujiReading} from './puji-guide.mjs';
import {firstVisitSection} from './first-visit.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';
import {walkTouchStyle} from './walk-tutorial.mjs';
import {visitSurface,visitTile} from './visit-environments.mjs';

export const putuoPath='/monastery/earth/sites/DG-02/mechanism-preview';
const sample={
  area:'courtyard',script:putuoPath+'/walk.js',
  stops:[
    {id:'approach',z:6,name:['门前步道','Gate approach'],note:['沿浅色路径经过两根木柱之间的门洞。','Follow the pale path through the opening between the two posts.'],bounds:[-1.5,1.5,5,7]},
    {id:'court',z:-4,name:['门内庭院','Inner courtyard'],note:['在庭院端点停步，转身可沿原路走回门前。','Pause at the end of the courtyard and turn back toward the gate.'],bounds:[-1.5,1.5,-5,-3]}
  ]
};
// Original block geometry in model units; it is independent of terrain, imagery and temple surveys.
function block(x,z,width,depth,height,color,finish,solid=true,base=0){return {x,z,width,depth,height,color,finish,solid,base};}
const wood=[.46,.29,.18],stone=[.55,.55,.48],gold=[.85,.68,.34];
const blocks=[
  block(0,2,20,31,.05,[.52,.63,.44],'foliage',false,-.1),
  block(0,5.5,3.3,19,.04,[.86,.76,.57],'gravel',false,-.04),
  block(0,-4.8,9,6,.05,[.76,.7,.56],'gravel',false,-.05),
  block(-1.65,2,.36,.45,2.7,wood,'wood'),block(1.65,2,.36,.45,2.7,wood,'wood'),
  block(0,2,4.6,.75,.34,wood,'wood',true,2.7),
  block(-3.8,2,3.9,.5,.9,stone,'rock'),block(3.8,2,3.9,.5,.9,stone,'rock'),
  block(0,-8,9,.5,.9,stone,'rock')
];
for(const stop of sample.stops)blocks.push(block(1.5,stop.z,.14,.14,1.4,wood,'wood'),block(1.5,stop.z,.65,.14,.28,gold,'wood',true,1.15));
export const putuoClient=()=>walkClientSource(blocks,sample.stops,visitNavigation,{tile:visitTile,surface:visitSurface});
export function renderPutuoPreview(url){
  const en=url.searchParams.get('lang')==='en',lang=en?'en':'zh',n=en?1:0,tr=(z,e)=>en?e:z;
  const selected=sample.stops.find(s=>s.id===url.searchParams.get('note'));
  const href=(stop,l=lang)=>putuoPath+'?lang='+l+(stop?'&amp;note='+stop.id+'#observation-title':'');
  const note=(_,i)=>href(sample.stops[i]);
  const archive='/monastery/earth/sites/DG-02?lang='+lang;
  const title=tr('普陀山 · 步行机制样板','Mount Putuo · walking prototype');
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title>'+
    '<style>*{box-sizing:border-box}body{background:#f5f2e9;color:#203a30;font:1rem/1.65 system-ui,sans-serif}main{max-width:48rem;margin:auto;padding:1rem}h1,h2,h3{font-family:serif}nav{display:flex;gap:1rem;flex-wrap:wrap}button,a,select{font:inherit}button{min-height:44px}a{color:#27513f}canvas{width:100%;height:clamp(14rem,38vh,23rem)}[hidden]{display:none!important}.walk-pad{display:flex;gap:.4rem;flex-wrap:wrap}'+walkTouchStyle+'</style><main><nav><a data-exit-preview href="'+archive+'">'+tr('退出到普陀山档案','Exit to the Mount Putuo profile')+'</a><a href="'+href(selected,en?'zh':'en')+'">'+tr('English','中文')+'</a></nav><h1>'+title+'</h1>'+
    '<p id="evidence">'+tr('地点名称取自道场目录 DG-02。门洞、庭院与地面均为原创机制示意，现场形制、坐标和开放情况待核。','The site name comes from directory record DG-02. The gate, courtyard and ground are original prototype geometry. Site layout, coordinates and visitor access await verification.')+'</p>'+
    '<a id="route-text-link" href="'+href(selected||sample.stops[0])+'">'+tr('阅读文字路径','Read the text path')+'</a>'+
    (selected?'<section id="observation-title" tabindex="-1"><h2>'+selected.name[n]+'</h2><p>'+selected.note[n]+'</p><a href="'+href(null)+'#first-walk">'+tr('返回步道入口','Back to the walk entrance')+'</a></section>':'')+
    firstVisitSection('DG-02',null,lang,note,null,note,sample)+'<p><a data-puji-reading href="#puji-reading">'+tr('停步读《慈经》','Pause to read the discourse')+'</a></p>'+pujiReading(n,'#first-walk')+'</main></html>';
}
