// R10 audit rows recorded region "asia" and position null for all six IDs.
// Preserve the published angular precision; it describes the listing, not survey error.
function listed(component,zh,en,ns,ew){
  const dms=(text)=>{
    const parts=text.slice(1).trim().split(/\s+/).map(Number);
    return (/[SW]/.test(text[0])?-1:1)*(parts[0]+parts[1]/60+(parts[2]||0)/3600);
  };
  return {component,zh,en,ns,ew,latitude:dms(ns),longitude:dms(ew)};
}
function review(property,components,chosen){
  const sourceId='UNESCO-WHC-'+property+'-maps',part=components.find(c=>c.component===chosen);
  return {sourceId,previous:{region:'asia',position:null,audit:'DharmaGate-81-sites-audit-r10.json'},
    components,chosen:chosen??null,position:part?{latitude:part.latitude,longitude:part.longitude,sourceId}:null};
}
export const regionalReviews={
  'DG-04':review(1279,[listed('1279-001','台怀片区','Taihuai component','N39 1 50.00','E113 33 48.00')],'1279-001'),
  'DG-18':review(912,[listed('912-001','宝顶山摩崖造像','Baodingshan cliffside carvings','N29 45','E105 47')],'912-001'),
  'DG-19':review(707,[listed('707-001','布达拉宫','Potala Palace','N29 39 19.746','E91 7 6.305'),
    listed('707-002','大昭寺','Jokhang Temple Monastery','N29 39 0.893','E91 8 1.637')]),
  'DG-28':review(1502,[listed('1502','那烂陀寺考古遗址','Nalanda Mahavihara archaeological site','N25 8 12','E85 26 38')],'1502'),
  'DG-32':review(666,[listed('666rev','蓝毗尼佛诞生地遗产地','Lumbini birthplace property','N27 28 8.004','E83 16 33.996')],'666rev'),
  'DG-49':review(592,[listed('592-001','婆罗浮屠佛塔','Borobudur Temple','S7 36 28.001','E110 12 13.9')],'592-001'),
};
export function regionalReviewHtml(id,lang){
  const item=regionalReviews[id];
  if(!item)return '';
  const en=lang==='en',t=(zh,english)=>en?english:zh;
  const resolution=t('坐标按来源记法显示。它标识所列遗产构成部分。现场入口、步道配准及定位误差仍待核。',
    'Coordinates retain the precision of the listing and identify the named property component. Entrance coordinates, walk alignment and survey accuracy remain unverified.');
  const status=item.chosen?t('地图采用下列遗产参考点。','The map uses the following heritage reference point.'):
    t('保留拉萨地区标记。档案含两个不同地点，分别列点，整条档案仍无单一图钉。','Lhasa retains its regional label. This archive covers two distinct locations, listed separately, with no single pin for the combined entry.');
  return '<section data-regional-review><h3>'+t('地区标记复核','Regional marker review')+'</h3><p>'+
    t('旧记录仅列亚洲地区，未存坐标。','The previous record listed Asia and contained no coordinates.')+' '+status+'</p><ul>'+
    item.components.map(p=>'<li>'+p[en?'en':'zh']+' · '+p.component+' · '+p.ns+' / '+p.ew+'</li>').join('')+'</ul><p>'+
    resolution+' <a href="#source-'+item.sourceId+'">'+t('遗产坐标出处','Heritage coordinate source')+'</a></p></section>';
}
