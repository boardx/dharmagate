import {walkTranslationDepth} from './walk-interruptions.mjs';
import {segmentRooms} from './nalanda-segment-rooms.mjs';
import {campusPath} from './nalanda-campus-model.mjs';
import {directoryFilters} from './directory-filters.mjs';
import {mapContext} from './entry-actions.mjs';
import {firstVisitSection} from './first-visit.mjs';
import {walkTouchStyle} from './walk-tutorial.mjs';

// Use only for a walk with a documented horizontal plan scale.
export function visitorRadiusAtScale(feetPerUnit){
  return 0.28/(feetPerUnit*0.3048);
}

export function renderMonasteryWalk(url,{id,path,sample,sources,title,intro,facts,scope,measurementNotes,relatedWalk}){
  const en=url.searchParams.get('lang')==='en',lang=en?'en':'zh',n=Number(en),t=(z,e)=>en?e:z;
  const params=new URLSearchParams({lang});
  for(const [key,value] of Object.entries({...directoryFilters(url),...mapContext(url)}))if(value)params.set(key,value);
  const room=url.searchParams.getAll('segment').length===1&&segmentRooms.find(item=>item.part===url.searchParams.get('segment')&&campusPath+item.suffix===path);
  const href=(target,stop,language=lang)=>{const query=new URLSearchParams(params);query.set('lang',language);if(room&&target===path)query.set('segment',room.part);if(stop)query.set('note',stop.id);return target+'?'+query.toString().replaceAll('&','&amp;');};
  const note=(_,i)=>href(path,sample.stops[i])+'#observation-title';
  const selected=sample.stops.find(s=>s.id===url.searchParams.get('note'));
  const depth=walkTranslationDepth(url);
  const languageDepth=Number.isSafeInteger(depth+1)?'&amp;translated='+(depth+1):'';
  const returnDepth=depth?'&amp;translated='+depth:'';
  const heading=title[n];
  const segmentReturn=room?'<a data-segment-return href="'+href(campusPath)+(room.part==='east'?'&amp;destination=east':'')+'#stop-'+room.stop+'">'+t('回到本段校园观察点','Return to this campus observation')+'</a> · ':'';
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+heading+'</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f2e9;color:#243d30;font:1rem/1.6 system-ui,sans-serif}main{max-width:50rem;margin:auto;padding:1rem}a{color:#27513f}button{min-height:44px;font:inherit}canvas{width:100%;height:clamp(14rem,38vh,23rem)}[hidden]{display:none!important}'+walkTouchStyle+'</style><main><nav>'+segmentReturn+'<a data-campus-record-return data-'+id.toLowerCase()+'-return href="'+href(campusPath)+'#nalanda-building-'+id+'">'+t('返回校园登记','Return to the campus record')+' · '+id+'</a></nav><h1>'+heading+'</h1>'+
    '<p>'+intro[n]+'</p>'+
    (relatedWalk?'<p><a data-related-walk href="'+href(relatedWalk.path)+'">'+relatedWalk.label[n]+'</a></p>':'')+
    '<section id="evidence"><h2>'+t('形制与分期','Form and periods')+'</h2><p>'+facts[n]+'</p><p>'+scope[n]+'</p><ul>'+
    sources.map(([link,z,e])=>'<li><a href="'+link+'">'+t(z,e)+'</a></li>').join('')+'</ul>'+(measurementNotes?measurementNotes(lang):'')+'</section>'+
    '<a id="route-text-link" href="'+note(null,0)+'">'+t('阅读路线','Read the route')+'</a>'+
    (selected?'<section id="observation-title" tabindex="-1"><h2>'+selected.name[n]+'</h2><p>'+selected.note[n]+'</p><a data-observation-language hreflang="'+(en?'zh':'en')+'" href="'+href(path,selected,en?'zh':'en')+languageDepth+'#observation-title">'+t('English','中文')+'</a> · <a data-return-stop href="'+href(path)+returnDepth+'#stop-'+selected.id+'">'+t('返回本站','Return to this stop')+'</a></section>':'')+
    firstVisitSection('DG-28',null,lang,note,null,note,sample)+'</main></html>';
}
