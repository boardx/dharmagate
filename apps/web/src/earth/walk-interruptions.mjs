// Script-free reading links carry the number of language changes since leaving the walk.
export function walkTranslationDepth(url){
  const values=url.searchParams.getAll('translated');
  const count=values.length===1&&/^[1-9]\d*$/.test(values[0])?Number(values[0]):0;
  return Number.isSafeInteger(count)?count:0;
}

// Keep the pose on this tab's source history entry, never on a shareable URL.
export function walkInterruptions(canvas,freeze,read,restore,hasWalkProgress){
  const route=location.pathname;
  const model=new URL(document.getElementById('walk-geometry').src).searchParams.get('area')||'campus';
  const nav=window.navigation;
  let material=null,leaving=false;
  const campus='/monastery/earth/sites/DG-28/campus';
  const localReturn=document.querySelector('[data-campus-record-return]');
  const previous=()=>nav?.entries()[nav.currentEntry.index-1];
  const previousState=previous()?.getState();
  const parent=previousState?.walkReading;
  const localSourceKey=localReturn && (
    (parent?.route===campus && parent.localPath===route && parent.sourceKey===previous()?.key && parent.returnAnchor===localReturn.hash && parent.sourceKey) ||
    (previousState?.localWalkNext?.path===route && previousState.localWalkNext.key) ||
    nav?.currentEntry?.getState()?.localWalkSource
  );
  function markEntry(patch){
    try{nav?.updateCurrentEntry({state:{...nav.currentEntry.getState(),...patch}});}catch{}
  }
  if(localSourceKey)markEntry({localWalkSource:localSourceKey});
  const readingAnchors=['#walk-area-map','#emei-region','#campus-buildings','#campus-survey',...Array.from(document.querySelectorAll('[data-building-record],[data-walk-reading]'),row=>'#'+row.id),'#hamlet-map','#plan','#visit','#campus-stops','#evidence','#components','#components-temple-3','#components-m9'];
  function destination(url){
    if(localReturn && url.pathname===route && url.searchParams.has('note'))return url.pathname+'?note='+encodeURIComponent(url.searchParams.get('note'));
    return [url.pathname,...['site','point','area','stop'].map(key=>url.searchParams.get(key)||'')].join('|');
  }
  function clearSaved(){
    if(history.state?.walkReading){
      const copy={...history.state};delete copy.walkReading;history.replaceState(copy,'');
    }
    const stored=nav?.currentEntry?.getState();
    if(stored?.walkReading){const copy={...stored};delete copy.walkReading;nav.updateCurrentEntry({state:copy});}
  }
  function dismissMaterial(){
    material?.remove();material=null;leaving=false;
    clearSaved();
  }
  function close(){
    dismissMaterial();
    canvas.focus({preventScroll:true});canvas.scrollIntoView({block:'start'});
  }
  document.addEventListener('focusin',event=>{
    if(material&&event.target===canvas)close();
    if(!canvas.hidden&&event.target.closest?.('input,textarea,select,[contenteditable]'))freeze();
  });
  document.addEventListener('compositionstart',()=>{if(!canvas.hidden)freeze();},true);
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href]');
    if(!link||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const url=new URL(link.href);
    if(localSourceKey && url.origin===location.origin && !link.target){
      if(link===localReturn)markEntry({campusReturn:{key:localSourceKey,path:route,anchor:localReturn.hash}});
      else if(url.pathname===route)markEntry({localWalkNext:{path:route,key:localSourceKey}});
    }
    const record=route===campus?link.closest('[data-building-record]'):null;
    const id=record?.dataset.buildingRecord;
    const localWalk=id && link.hasAttribute('data-'+id.toLowerCase()+'-walk');
    if(canvas.hidden&&(!(localWalk||link.id==='route-text-link')||!hasWalkProgress()))return;
    freeze();
    if(link.target==='_blank'||url.origin!==location.origin)return;
    if(url.pathname===route&&url.search===location.search&&readingAnchors.includes(url.hash)){
      const target=document.getElementById(url.hash.slice(1));
      if(!target)return;
      material?.remove();material=document.createElement('button');material.type='button';
      material.textContent=document.documentElement.lang==='en'?'Continue walking':'继续原位步行';
      material.dataset.walkContinue='';target.before(material);
      material.onclick=close;
      // Focus the in-page return control after the anchor's default navigation.
      requestAnimationFrame(()=>material?.focus());
      return;
    }
    const notes=url.pathname===route.replace(/\/campus$/,'')+'/route-notes';
    const observation=url.pathname===route&&url.searchParams.has('area')&&url.searchParams.has('stop');
    const clueMap=route==='/monastery/earth/sites/DG-28/campus'&&url.pathname===route+'/clues';
    const localStop=localReturn && url.pathname===route && url.searchParams.get('note');
    const localRow=localStop && document.getElementById('stop-'+localStop);
    const authoredNote=localRow?.querySelector?.('a[data-direct-observation]')?.href===url.href;
    if(!authoredNote&&!notes&&!observation&&!clueMap&&!localWalk&&url.pathname!=='/preview/globe'){clearSaved();return;}
    const stop=Number(url.searchParams.get('stop'));
    const row=authoredNote?localRow:notes&&Number.isSafeInteger(stop)&&stop>0?document.querySelectorAll('#campus-stops li')[stop-1]:null;
    const saved={route,model,sourceKey:nav?.currentEntry?.key,target:destination(url),
      returnAnchor:localWalk?'#'+record.id:row?'#'+row.id:null,localPath:localWalk?url.pathname:null,pose:read()};
    try{history.replaceState({...history.state,walkReading:saved},'');}catch{}
    try{nav?.updateCurrentEntry({state:{...nav.currentEntry.getState(),walkReading:saved}});}catch{}
    leaving=true;
  },true);
  window.addEventListener('hashchange',()=>{
    if(material&&!readingAnchors.includes(location.hash))close();
  });
  window.addEventListener('pageshow',event=>{if(event.persisted&&leaving)close();});
  function resume(){
    let saved;
    const back=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
    if(back)saved=history.state?.walkReading;
    else if(route===campus && nav && location.hash.startsWith('#nalanda-building-')){
      const handoff=previous()?.getState()?.campusReturn;
      const source=handoff && nav.entries().find(entry=>entry.key===handoff.key);
      const candidate=source?.getState()?.walkReading;
      if(candidate && candidate.sourceKey===source.key && candidate.localPath===handoff.path &&
        handoff.anchor===location.hash && candidate.returnAnchor===location.hash)saved=candidate;
    }
    else if(nav&&location.hash.startsWith('#stop-')){
      // A no-referrer notes response can redact even same-origin entry URLs.
      // The translated link counts only consecutive language changes at this stop.
      const entries=nav.entries(),index=nav.currentEntry.index;
      const hints=new URL(location.href).searchParams.getAll('translated');
      const count=hints.length===1&&/^[1-9]\d*$/.test(hints[0])?Number(hints[0]):0;
      const depth=Number.isSafeInteger(count)?count:0;
      const source=entries[index-depth-2],candidate=source?.getState()?.walkReading;
      const readers=source?entries.slice(index-depth-1,index):[];
      if(candidate&&candidate.sourceKey===source.key&&candidate.returnAnchor===location.hash&&
        readers.length===depth+1&&readers.every(entry=>!entry.url||destination(new URL(entry.url))===candidate.target))saved=candidate;
    }
    if(saved?.route!==route||saved.model!==model||!restore(saved.pose))return false;
    clearSaved();leaving=false;
    return true;
  }
  return {blocked:()=>Boolean(material)||leaving,resume,dismissMaterial};
}

export function previousWalkControl(){
  const nav=window.navigation;
  if(!nav||document.querySelector('[data-previous-walk]'))return;
  const source=nav.entries()[nav.currentEntry.index-1],saved=source?.getState()?.walkReading;
  if(!saved||saved.sourceKey!==source.key)return;
  if(!/^\/monastery\/earth\/sites\/(DG-28\/campus|DG-01|DG-23|DG-24|DG-25|DG-30|DG-52|DG-57|DG-59|DG-61|DG-71)$/.test(saved.route))return;
  if(source.url&&new URL(source.url).pathname!==saved.route)return;
  const here=new URL(location.href);
  const target=[here.pathname,...['site','point','area','stop'].map(key=>here.searchParams.get(key)||'')].join('|');
  if(saved.target!==target)return;
  const anchor=document.querySelector('main > nav')||document.getElementById('search')?.parentElement;
  if(!anchor)return;
  const button=document.createElement('button');
  button.type='button';button.dataset.previousWalk='';
  button.textContent=here.searchParams.get('lang')==='en'?'Continue previous walk':'继续刚才的步行';
  button.onclick=()=>nav.traverseTo(source.key);
  anchor.prepend(button);
}
