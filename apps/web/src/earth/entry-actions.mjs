// This function is also served to the standalone map client.
export function sitePrimaryAction(id, en) {
  const path='/monastery/earth/sites/'+id;
  if(id==='DG-28') return {path:path+'/campus',anchor:'',label:en?'Enter the ancient campus':'进入古代校园'};
  if(id==='DG-01') return {path,anchor:'#visit-areas',label:en?'Choose a walking area':'选择步行片区'};
  if(id==='DG-25' || id==='DG-30' || id==='DG-24' || id==='DG-59' || id==='DG-57' || id==='DG-71' || id==='DG-52' || id==='DG-23' || id==='DG-61') return {path,anchor:'#first-walk',label:en?'Open the first-person visit':'进入第一人称初访'};
  return {path,anchor:'#site-title',label:en?'Open site details':'打开地点档案'};
}

// Return parameters contain only a known origin, focus target and optional tab-local camera key.
export function mapContext(url) {
  const one = key => url.searchParams.getAll(key).length===1 && url.searchParams.get(key);
  if(one('from')!=='map') return {};
  const focus=['list','unlocated'].includes(one('focus'))?one('focus'):'marker';
  const key=one('mapState');
  return {from:'map',focus,...(/^[a-f0-9]{24}$/.test(key)?{mapState:key}:{})};
}
export function mapReturnHref(id,lang,point,filters,context) {
  const params=new URLSearchParams({site:id,lang,focus:context.focus||'marker'});
  if(context.textView)params.set('view','text');
  if(context.mapState)params.set('mapState',context.mapState);
  if(id==='DG-01' && ['baoguo','wannian','huazang'].includes(point))params.set('point',point);
  for(const [key,value] of Object.entries(filters))if(value)params.set(key,value);
  return '/preview/globe?'+params;
}
