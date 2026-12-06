import {campusPath,campusStops} from './nalanda-campus-model.mjs';
import {mountCampusPair} from './nalanda-pair.mjs';

const court=campusStops.find(stop=>stop.id==='m9-court');

export function m9LightPage(url){
  const en=url.searchParams.get('lang')==='en',lang=en?'en':'zh',t=(zh,english)=>en?english:zh;
  const title=t('M9 轻量同行','M9 lightweight meeting');
  return '<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main><h1>'+title+'</h1><p>'+t('以 M9 院庭为集合点。加入后同伴可看到此集合点。','Meet at the M9 courtyard. Joining shares this meeting point with your partner.')+'</p><section id="campus-start" tabindex="-1"><h2>'+court.name[+en]+'</h2><p>'+court.note[+en]+'</p></section><div id="meeting-controls"></div><a id="walk-view" href="'+campusPath+'?lang='+lang+'#stop-m9-court">'+t('打开三维步道','Open the 3D walk')+'</a></main><script type="module" src="'+campusPath+'/m9-light.js"></script></html>';
}

function mountLight(pair,stop){
  const [west,east,north,south]=stop.bounds;
  const walk=document.getElementById('walk-view');
  walk.addEventListener('click',()=>{
    const fragment=new URLSearchParams(location.hash.slice(1));
    const returning=fragment.get('meetAt')===stop.id&&/^[a-f0-9-]{36}$/.test(fragment.get('campusPair')||'');
    walk.hash=returning?location.hash:'#stop-'+stop.id;
  });
  const controls=document.getElementById('meeting-controls');
  const meeting=pair(controls,Number(document.documentElement.lang==='en'),[stop],()=>({x:(west+east)/2,z:(north+south)/2,stop:stop.id}));
  window.addEventListener('pagehide',()=>meeting?.close());
}
export const m9LightSource='('+mountLight.toString()+')('+mountCampusPair.toString()+','+JSON.stringify(court)+');';
