export const rajgirSurvey = {
  id:'nma-rajgir-monuments', institution:'National Monuments Authority · Government of India',
  title:'Old and new Rajgriha · Chapter 3 · geographic coordinates and Saptaparni trail',
  kind:'map-reference', href:'https://www.nma.gov.in/showfile.php?lang=2&level=2&lid=2159&ls_id=1741&nma_type=0'
};

// All latitudes are 25° N and all longitudes 85° E, as recorded in Chapter 3.
const places = [
  ['venu','竹林塔','Venu Van Stupa',0,55.29,25,6.51],
  ['ajatashatru','阿阇世塔','Ajatashatru Stupa',1,3.72,25,15.04],
  ['ashokan','阿育王塔','Ashokan Stupa',1,13.10,24,51.95],
  ['baithka','Jarasandh 石座','Jarasandh ka Baithka',0,43.75,25,4.16],
  ['caves','七叶窟','Saptaparni Caves',0,25.34,24,38.59]
];

export function rajgirReadingOrigin(url){
  const values=url.searchParams.getAll('landmark');
  return values.length===1?places.find(([id])=>id===values[0]):null;
}

export function rajgirLandmarks(en,archive) {
  const tr=(zh,english)=>en?english:zh;
  const entries=[], markers=[];
  for (const [index,[id,zh,english,latMin,latSec,lonMin,lonSec]] of places.entries()) {
    const label=tr(zh,english);
    // Local equirectangular projection; zero is south-west of every listed point.
    const x=24+5*(lonMin*60+lonSec-1478)*Math.cos(25*Math.PI/180);
    const y=278-5*(latMin*60+latSec-23);
    markers.push('<a href="#rajgir-'+id+'" aria-label="'+label+'"><circle cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="13" fill="#24534a"/><text x="'+x.toFixed(2)+'" y="'+(y+4).toFixed(2)+'" text-anchor="middle" fill="white" font-size="13">'+(index+1)+'</text></a>');
    entries.push('<li id="rajgir-'+id+'" tabindex="-1"><strong>'+label+'</strong> · <span dir="ltr">25°'+latMin+'′'+latSec.toFixed(2)+'″ N, 85°'+lonMin+'′'+lonSec.toFixed(2)+'″ E</span> · <a data-landmark-reading="'+id+'" href="'+archive+'&amp;reading=rajgir&amp;landmark='+id+'#bihar-reading">'+tr('对照 DN 2 的芒果园地名','Compare the Mango Grove setting in DN 2')+'</a></li>');
  }
  return '<section aria-labelledby="rajgir-index"><h4 id="rajgir-index" tabindex="-1">'+tr('王舍城五处古迹的位置','Five recorded monuments at Rajgir')+'</h4><p>'+
    tr('点图按印度国家文物管理局登记的古迹坐标绘制。竹林塔的位置与整座竹林园的边界分别处理。','The plot follows the monument coordinates in India’s National Monuments Authority record. The Venu Van point identifies the stupa within the wider Bamboo Grove area.')+
    ' <a href="#source-nma-rajgir-monuments">'+tr('查原坐标与步道说明','Check the coordinate and trail record')+'</a></p>'+
    '<svg viewBox="0 0 230 290" width="230" style="max-width:100%;height:auto" role="group" aria-label="'+tr('王舍城古迹地理索引，北朝上','Geographical index of Rajgir monuments, north up')+'"><text x="7" y="16" fill="currentColor">↑ N</text>'+markers.join('')+'</svg>'+
    '<ol>'+entries.join('')+'</ol><h4 id="rajgir-trail">'+tr('毗婆罗山 · 七叶窟阶道','Vaibharagiri Hill · Saptaparni stairway')+'</h4><p>'+
    tr('文物记录从 Shree Lakshmi Narayan 寺及 Kund 区起算。以下是累计级数；缺少逐段测绘轨迹、高差和当日通行记录。','The monument record counts from the Shree Lakshmi Narayan Temple and Kund complex. The counts are cumulative. Surveyed track geometry, elevation changes and current access await verification.')+'</p><ol>'+
    '<li><a href="#rajgir-baithka">'+tr('第116级 · Jarasandh 石座','Step 116 · Jarasandh ka Baithka')+'</a></li>'+
    '<li><a href="#rajgir-caves">'+tr('累计560级 · 七叶窟','Step 560 from the start · Saptaparni Caves')+'</a></li></ol>'+
    '<p><a data-trail-entry="baithka" href="'+archive+'&amp;trail=baithka-oblique#rajgir-scene">'+tr('观察石座与洞前台地','Explore the platform and cave terrace')+'</a></p>'+
    '<a href="#bihar-rajgir">'+tr('返回王舍城导览','Return to Rajgir')+'</a> · <a href="#bihar-nalanda">'+tr('查看那烂陀校园入口','Go to the Nalanda campus entry')+'</a></section>';
}
