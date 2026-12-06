const pinned='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/sn/sn56/sn56.11_root-pli-ms.json';
const sourceId='UNESCO-WHC-927-maps';
const components=[
  {id:'927-001',name:['乔堪地塔','Chaukandi Stupa'],latitude:25+22/60+27/3600,longitude:83+1/60+25/3600,area:'2.02'},
  {id:'927-002',name:['鹿野苑考古遗迹区','Archaeological remains of Sarnath'],latitude:25+22/60+51/3600,longitude:83+1/60+28/3600,area:'6.03'}
];
export const sarnathPosition={latitude:components[1].latitude,longitude:components[1].longitude,sourceId};

export function sarnathGuide(tr,readHref){
  const names=components.map(c=>tr(...c.name));
  // Project the two published reference points onto local north/east axes.
  // The diagram contains no path, parcel geometry, or surveyed monument outline.
  const [south,north]=components;
  const height=115,cos=Math.cos((north.latitude+south.latitude)/2*Math.PI/180);
  const east=height*(north.longitude-south.longitude)*cos/(north.latitude-south.latitude);
  const labels=components.map((c,i)=>'<li><a href="#sarnath-'+c.id+'">'+c.id+' · '+names[i]+'</a></li>').join('');
  const pins=components.map((c,i)=>'<a href="#sarnath-'+c.id+'" aria-label="'+names[i]+'"><circle cx="'+(i?65+east:65)+'" cy="'+(i?36:151)+'" r="9" fill="#724e39"/><text x="101" y="'+(i?40:155)+'" font-size="15" fill="#2a3c32">'+c.id+'</text></a>').join('');
  return '<section id="sarnath-guide" tabindex="-1"><h2>'+tr('鹿野苑两处遗产组成区','Two heritage components at Sarnath')+'</h2><p>'+
    tr('从两个公布的参考点辨认遗址。目录图钉取 927-002 考古遗迹区；乔堪地塔另列为 927-001。','Locate the two components by their published reference points. The directory pin marks the archaeological remains (927-002). Chaukandi Stupa has its own reference point (927-001).')+
    ' <a href="#source-'+sourceId+'">'+tr('遗产地图与坐标','Heritage map and coordinates')+'</a></p>'+
    '<details id="sarnath-plan"><summary>'+tr('打开遗址方位示意','Open the site orientation diagram')+'</summary><svg viewBox="0 0 230 175" width="230" role="group" aria-label="'+tr('鹿野苑两个参考点，北向上','Two Sarnath reference points, north up')+'"><text x="10" y="23">↑ N</text>'+pins+'</svg><ol>'+labels+'</ol><p>'+
    tr('示意按两点的相对方位绘制。实地入口、地块边界和可通行路线请查官方地图与现场指引。','The diagram plots the relative positions of the two points. Use official maps and local guidance for entrances, parcel boundaries and access.')+'</p></details>'+
    components.map((c,i)=>'<section><h3 id="sarnath-'+c.id+'" tabindex="-1">'+names[i]+'</h3><p>'+c.id+' · '+c.area+' ha · '+c.latitude.toFixed(5)+'° N, '+c.longitude.toFixed(5)+'° E</p><p>'+
      (i?tr('瓦拉纳西县政府的遗址导览记有达美克塔下部的花卉雕饰。狮子柱头现藏鹿野苑考古博物馆。本站借《转法轮经》的地点句对读鹿野苑，遗迹区坐标无法确定古代说法的具体位置。','The district guide notes floral carvings on the lower part of Dhamekh Stupa. The Lion Capital is in the Sarnath Archaeological Museum. Read the setting of the first discourse alongside this site; the component coordinates do not identify the spot where a sermon was given.'):
      tr('世界遗产中心单列这座佛塔。数字导览将其与北侧的发掘区分开标记。','The World Heritage Centre lists this stupa separately from the excavated area to its north.'))+
      '</p>'+(i?'<p><a href="#source-sarnath-excursions">'+tr('县政府遗址导览','District visitor guide')+'</a> · <a href="#source-sarnath-museum">'+tr('博物馆资料','Museum record')+'</a> · <a data-sarnath-read href="'+readHref+'">'+tr('读《转法轮经》的地点句','Read the setting of the first discourse')+'</a></p>':'')+
      '<a href="#sarnath-guide">'+tr('回到两区导览','Return to both components')+'</a></section>').join('')+'</section>';
}

export function sarnathPassage(tr,back){
  return '<article><h2 id="sarnath-reading" tabindex="-1">'+tr('《转法轮经》· 鹿野苑的地点句','Setting of the Discourse on Turning the Wheel')+'</h2><p>SN 56.11 §1.1 · SuttaCentral · Mahāsaṅgīti</p>'+
    '<blockquote lang="pi">Ekaṁ samayaṁ bhagavā bārāṇasiyaṁ viharati isipatane migadāye.</blockquote><p>'+
    tr('地点句说世尊住在波罗奈附近仙人堕处的鹿野苑。这里的“鹿野苑”是经文地名；两处现代遗产组成区各有独立坐标。','The passage places the Buddha at Isipatana in the Deer Park near Bārāṇasī. This is the literary setting. The two modern heritage components each have their own coordinates.')+
    '</p><p><a href="'+pinned+'">'+tr('固定巴利底本','Pinned Pali source')+'</a> · <a href="https://suttacentral.net/sn56.11/en/sujato#1.1">'+tr('Sujato 比丘英译','Bhikkhu Sujato’s English translation')+'</a></p>'+
    '<a data-sarnath-return href="'+back+'#sarnath-927-002">'+tr('返回鹿野苑考古遗迹区','Return to the archaeological remains')+'</a></article>';
}
