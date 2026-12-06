// Public, original observation notes. The external archaeological sources are cited by the route notes.
import {campusStops} from './nalanda-campus-model.mjs';
import {routeNotesHref} from './walk-text-route.mjs';
import {createCampusClues,campusCluesPath} from './campus-clues.mjs';
import {attachCitationLocations} from '../evidence-search/citation-locations.mjs';

const questions={
  gallery:{
    question:['哪个观察能帮你从回廊找到示例僧房？','Which detail helps you find the example cell from the gallery?'],
    choices:[
      [['浅色门框的开放门洞','The open doorway with pale jambs'],['导览用浅色门框标出可通行的门洞。','The guide marks the passable opening with pale jambs.']],
      [['以双横木封闭的邻室门面','The nearby doorways with double rails'],['这两扇门封闭。沿回廊向东寻找开放的门洞。','These two doorways are closed. Follow the gallery east to find the open doorway.']],
    ]},
  cell:{
    question:['从示例僧房怎样返回主轴？','How do you return from the example cell to the main axis?'],
    choices:[
      [['向西跨门槛，向南下阶，经西门离开','Cross the sill west, descend south and take the west gate'],['这是本文记录的回程顺序。','These are the return steps in the source note.']],
      [['从封闭邻室寻找出口','Go through a closed neighbouring cell'],['导览让你原路退回回廊，再下阶回到主轴。','The guide takes you back through the same gallery and down the steps.']],
    ]},
};
// The exercise interpretation applies only to the exact original text it describes.
const questionSources={
  gallery:'59aa751a82a92907ece7b665efe5810372ba919b935ad5619ee796b6ceb7d1ce',
  cell:'15afabf26b4160777cb9390ebf12ff79dc7854ac8c27bfc338ed1d534d247a84',
};
const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(n=>n.toString(16).padStart(2,'0')).join('');

// Keep old pins when editing a text. The original route locator is part of each issued key.
export const observationEditions=[
  {stop:'gallery',sourceIndex:2,hash:'59aa751a82a92907ece7b665efe5810372ba919b935ad5619ee796b6ceb7d1ce',status:'current'},
  {stop:'cell',sourceIndex:3,hash:'15afabf26b4160777cb9390ebf12ff79dc7854ac8c27bfc338ed1d534d247a84',status:'current'},
];
async function prepare(roomBoard,editions,stops){
  const refs=new Map(),notes=new Map(),byHash=new Map(),bindings=[];
  const store={get:key=>refs.get(key),put:(key,ref)=>refs.set(key,ref)};
  for(const edition of editions){
    const {stop,hash,sourceIndex}=edition,content=questions[stop],version='M9-'+hash.slice(0,12);
    if(!content||!/^[a-f0-9]{64}$/.test(hash)||!Number.isSafeInteger(sourceIndex)||sourceIndex<0)
      throw Error('INVALID_OBSERVATION_EDITION');
    const readURL=routeNotesHref('DG-28','campus',sourceIndex,'zh');
    const citation={editionId:'DharmaGate-M9',segmentId:stop,version,sourceCommit:null,sourceSha256:hash,
      segmentSha256:hash,rightsRevision:'original-campus-note',locator:'M9 / '+stop,sourceURL:readURL,readURL};
    const result=await attachCitationLocations({ok:true,items:[{citation}]},store);
    const key=result.items[0].citationLocation.split('/').pop();
    const row={key,edition,version,content,questionVersion:'Q-'+(await digest(content)).slice(0,12)};
    bindings.push({stop,key});notes.set(key,row);byHash.set(stop+'/'+hash,row);
  }
  async function resolve(row){
    const {stop,hash}=row.edition;
    if(row.edition.status==='withdrawn')return {status:'withdrawn',code:'RESOURCE_WITHDRAWN'};
    const descriptor=refs.get(row.key);
    if(row.edition.status==='historical')return {status:'historical',descriptor};
    if(row.edition.status!=='current')return {status:'unavailable'};
    const index=stops.findIndex(s=>s.id===stop),entry=stops[index];
    const note=entry?.note?.slice();
    if(!note||await digest(note)!==hash)return {status:'historical',descriptor};
    return {status:'current',entry,note,index};
  }
  function lookup(citation){
    const row=byHash.get(citation.segmentId+'/'+citation.segmentSha256),ref=row&&refs.get(row.key);
    return ref&&Object.keys(ref).every(k=>ref[k]===citation[k])?row:null;
  }
  const service={
    async validateCitation({citation}){
      const row=lookup(citation);
      return row&&(await resolve(row)).status==='current'?{ok:true,citation:refs.get(row.key)}:{ok:false,error:'CITATION_CHANGED'};
    },
    async resolveCitationMetadata({citation}){
      const row=lookup(citation);
      return row?{ok:true,metadata:await resolve(row)}:{ok:false};
    },
  };
  const map=createCampusClues({bindings,store,service,roomBoard,localSources:true,readActivity({stop,key,lang}){
    const {content,questionVersion,edition}=notes.get(key),i=lang==='en'?1:0;
    if(questionSources[stop]!==edition.hash)return null;
    return {stop,key,language:lang,publication:'approved',revision:questionVersion,attribution:'DharmaGate',sourceLayer:'commentary',
      question:content.question[i],choices:content.choices.map(([label,why])=>({label:label[i],explanation:why[i]})),publicLink:true};
  }});
  return {...map,async source(request,key){
    const row=notes.get(key);
    if(!row)return new Response(null,{status:404});
    const en=new URL(request.url).searchParams.get('lang')==='en',i=en?1:0,lang=en?'en':'zh';
    const state=await resolve(row),version=row.version;
    if(state.status!=='current'){
      const message=state.status==='withdrawn'?(en?'The source has been withdrawn.':'出处已撤回。'):
        state.status==='historical'?(en?'The source version has changed.':'出处版本已变更。'):(en?'The source is unavailable.':'出处当前不可读。');
      return new Response(request.method==='HEAD'?null:message,{status:state.status==='withdrawn'?410:state.status==='historical'?409:503,
        headers:{'content-type':'text/plain;charset=utf-8','cache-control':'no-store'}});
    }
    const {entry,index,note}=state,title=esc(entry.name[i]);
    const body='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+'</title><main><h1>'+title+'</h1><p>DharmaGate · '+(en?'Original schematic walk commentary':'原创示意步道讲解')+' · '+version+'</p><blockquote id="segment-'+entry.id+'">'+esc(note[i])+'</blockquote><p><a href="'+esc(routeNotesHref('DG-28','campus',index,lang))+'">'+(en?'Read the stop notes and their references':'阅读停点资料与完整出处')+'</a></p><a href="'+campusCluesPath+'?lang='+lang+'#clue-'+entry.id+'-'+key+'">'+(en?'Return to this clue':'返回这条线索')+'</a></main></html>';
    return new Response(request.method==='HEAD'?null:body,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
  }};
}
export function createObservationClues({roomBoard,editions=observationEditions,stops=campusStops}={}){
  let ready;
  const get=()=>ready??=prepare(roomBoard,editions,stops);
  return {
    board:roomBoard?{path:campusCluesPath+'/room-board',async fetch(r){return (await get()).board.fetch(r);}}:null,
    async fetch(request){
      const path=new URL(request.url).pathname;
      if(path.startsWith(campusCluesPath+'/source/')){
        if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
        return (await get()).source(request,path.slice((campusCluesPath+'/source/').length));
      }
      const url=new URL(request.url);
      if(['GET','HEAD'].includes(request.method)&&url.origin!=='https://dharmagate.us'){
        return (await get()).fetch(new Request('https://dharmagate.us'+url.pathname+url.search,{method:request.method}));
      }
      return (await get()).fetch(request);
    },
    localSources:true,
  };
}
