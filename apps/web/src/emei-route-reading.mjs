// DG-01 offers independent reading during a visit. It makes no historical association between this sutra and a temple.
const notesPath='/monastery/earth/sites/DG-01/route-notes';
const work='T08n0251',line=work+':0848c08';
const commit='8ebac86d00719479db5777dc6cd77ba111c3067a',sourceSha='f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761';
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export function emeiReadingEntry(back,lang){
  const q=new URLSearchParams({unit:work,page:'1',emeiStop:back});
  const en=lang==='en';
  return '<section aria-labelledby="optional-reading"><h2 id="optional-reading">'+(en?'Optional sutra reading':'可选读经')+'</h2><p>'+
    (en?'Read line 0848c08 in Xuanzang’s Chinese Heart Sutra, CBETA T08n0251. This is a reading choice for the visit.':'可在此停读玄奘译《般若波羅蜜多心經》，版本为 CBETA T08n0251，定位 0848c08。此处为参访者自选阅读。')+
    '</p><a data-emei-scripture href="/canon/zh?'+esc(q.toString())+'#'+encodeURIComponent(line)+'">'+(en?'Open the Chinese source line':'打开这行经文')+'</a></section>';
}
export function emeiReadingReturn(url){
  const value=url.searchParams.getAll('emeiStop');
  if(value.length!==1||value[0].length>1200||url.searchParams.get('unit')!==work)return '';
  let target;try{target=new URL(value[0],url.origin);}catch{return ''}
  if(target.origin!==url.origin||target.pathname!==notesPath||target.hash!=='#route-observation')return '';
  const p=target.searchParams;
  if(!['foothill','mid-slope','summit'].includes(p.get('area'))||!['1','2'].includes(p.get('stop'))||
     !['zh','en'].includes(p.get('lang'))||p.get('view')!=='text')return '';
  const allowed=['area','stop','lang','view','q','region','content','walk','rank','from','focus','mapState'];
  if([...p.keys()].some(k=>!allowed.includes(k)||p.getAll(k).length!==1))return '';
  const href=notesPath+'?'+p.toString()+'#route-observation',en=p.get('lang')==='en';
  return '<p><a id="emei-reading-return" href="'+esc(href)+'" data-source-commit="'+commit+'" data-source-sha="'+sourceSha+'">'+
    (en?'Return to this Mount Emei route stop':'读完返回峨眉山原观察点')+'</a></p>';
}
