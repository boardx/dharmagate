import {m5CellPath} from './nalanda-m5-cells.mjs';
import {routeNotesHref} from './walk-text-route.mjs';
import {campusStops,campusPath} from './nalanda-campus-model.mjs';
import {campusPlanBuildings} from './nalanda-plan-registration.mjs';

const special={
  M6:{upper:['西侧院门、砖铺院落、院中两灶和东廊依据发掘记录。上部与门宽为示意。','Excavations record a west gate, brick court, two hearths and east verandah. Heights and clearances are interpreted.'],
    access:['从西门穿过院中两处灶址之间，走入东廊。','Enter from the west and pass between the courtyard hearths to the east verandah.']},
  M1A:{upper:['北前室、院心与廊道两处隔墙见 1920–21 年发掘年报。尺寸待核。','The 1920–21 excavation report records the north antechamber, court and two verandah partitions. Dimensions are unverified.'],access:['由北门进入院心，从北廊往返北排示意房，在东、西两廊看隔墙。','Enter the north gate. Visit the representative north room from its verandah and find the partitions in the east and west verandahs.']},
  M1B:{upper:['院心尺寸、北门、环廊与南侧圣所方位有发掘记录。屋面与门宽为示意。','Excavation records give the court dimensions, north gate, enclosing verandah and southern sanctuary. Roofs and gate clearance are interpreted.'],
    access:['从北门步入小院，可沿西廊走到南廊，或由北廊穿过独立房门进出北排示例僧房。','Enter from the north. Follow the west and south galleries, or cross the north verandah to enter a sample cell through its own doorway.']},
  M8:{upper:['前后门廊、露天院与环廊按八号僧院图 9 定位；柱高与屋面为示意。','The two porches, court and surrounding verandah follow plan 9 of M8. Column heights and roofs are interpreted.'],
    access:['从西侧前门廊步入院心与环廊，可经北廊进入北排示例僧房。','Walk through the west porches into the court and follow the north verandah into a sample cell.']},

  M7:{upper:['上层混凝土院面、南廊及院廊护墙有发掘记录，柱位与廊顶待核。','Excavations document the upper concrete court, south verandah and parapet. Column positions and roof form remain unverified.'],
    access:['可穿西侧门厅到上层院面与东龛前，并沿南廊原路返回。','Enter the western hall, cross the court to the east shrine approach, and follow the southern verandah.']},
  M11:{upper:['西门廊石门与南廊石柱有发掘记录，北半保存较差。','Excavations document the stone west doorway and southern pillars. The north half was poorly preserved.'],
    access:['可穿西门过天井，经北廊进出北排示例僧房，也可沿南廊到东侧示例房。','Cross the court from the west gate and enter the northern example cell through its gallery, or take the southern colonnade to the east example.']},
  M10:{upper:['石门、院落、环柱廊和东龛依据 1933–34 年发掘记录。屋面和门洞净宽为示意。','The stone gate, court, colonnade and east shrine follow the 1933–34 excavation record. Roofs and gate clearance are interpreted.'],
    access:['可穿过中央西门，走到南廊和东龛前，也可沿北廊进出一间示例僧房。','Enter the central west doorway to visit the south gallery and east shrine, or walk the north gallery into an example cell and back.']},
  M1:{upper:['西门外阶与西廊有文献记录；屋面、门宽和各层衔接为原创示意。','The entrance stair and west gallery are documented. Roofs, door width and connections between levels are interpreted.'],
    access:['从西门入院，经北廊进入北排示例房，再经西廊原路返回。','Enter from the west gate, cross the court to the north-row sample cell and return through the west gallery.']},
  M9:{upper:['西院门、北廊、东侧及北排两间示例僧房有原创上部示意。','The west gate, north gallery, eastern sample cell and north-row example have interpreted upper structures.'],
    access:['可步入庭院与北廊。北房朝南开门，东侧示例房朝西开门，两者都可由原门返回。','From the north gallery, enter the north-row example facing north or the original eastern cell facing east. Retrace either doorway to the gallery.']},
  T3:{upper:['第五期台基与四角塔以文献为依据；角塔上部简化，中央主体形制待考。','The terrace and four corner towers follow fifth-phase evidence. Upper corner forms are simplified; the central superstructure remains unknown.'],
    access:['可从北阶登台再原路返回。','Climb the north stair and return by the same route.']},
  T14:{upper:['场景仅设方位体块，上部形制及分期待考。','A schematic mass marks the location. The upper form and building phase remain unverified.'],
    access:['可在主路观察外观。','Observe the exterior from the main path.']},
};
const skylineAccess={
  upper:['步道用低矮轮廓标出总图位置。上部形制待考。','A low outline marks the plan position. The upper form remains unverified.'],
  access:['从校园步道观察远景，或查阅平面登记。','View the outline from the campus path or consult the plan record.']
};
special.M4={
  upper:['西墙中门、院心与四周柱廊见 ASI 年报。原始门宽、屋高及各层衔接待补证。','ASI records the central west gate, courtyard and enclosing verandahs. Original door width, roof height and joins between periods remain unresolved.'],
  access:['可沿放大步道穿过西门，横过院心到东廊，或经北廊进入 Devapāla 层示例僧房。','The enlarged walk crosses the west threshold and court to the east verandah, or into a Devapāla-level sample cell through the north gallery.']
};
for(const id of ['T12','T13'])special[id]=skylineAccess;
special.M5={state:'enter',
  upper:['M4 东外墙的早期门与 M5 南廊有发掘记载。屋盖和门宽为示意。','Excavations document an early doorway in the east wall of M4 leading to the M5 south verandah. Roof and clearance are interpreted.'],
  access:['可步入早期南廊，经院心到北廊观察北排四室；另设近代东墙通路观察点。','Walk from the early south verandah across the court to view the four northern cells, or visit the separate modern east-wall approach.']};
for(const id of ['T2','T-SARAI'])special[id]={
  upper:['东段设有原创外部位置标记，上部形制待考。','The eastern branch has an original exterior marker; the upper form remains unverified.'],
  access:['可从南入口走到东段外部观察点。','Walk from the south entrance to the exterior observation point.']
};
const absent={upper:['步行模型尚未复原上部。','Upper structure not modelled.'],
  access:['可查平面和登记资料。','Plan and record available.']};
const accessStates={
  enter:['可进入','Enterable'],exterior:['外部观察','Exterior observation'],pending:['待补证','Evidence pending'],
};
const mapColors={enter:'#1c6549',exterior:'#855025',pending:'#525665'};
const entryName={T3:['从北阶入口登台','Enter by the north stair'],M9:['从西侧院门入院','Enter through the west gate']};
export const campusBuildings=campusPlanBuildings.map(([id,pixel])=>({
  id,pixel,group:id[0]==='M'?'monastery':'temple',state:['M1','M1A','M4','M1B','M6','M7','M8','M10','M11'].includes(id)||entryName[id]?'enter':special[id]?'exterior':'pending',...(special[id]||absent),
  stops:campusStops.filter(stop=>stop.building===id),
}));

export function renderBuildingRegister(lang,source,filters={}){
  const n=lang==='en'?1:0,t=(zh,en)=>n?en:zh;
  const name=b=>b.id==='T-SARAI'?t('萨赖寺丘','Sarai Temple / Shrine Mound'):
    (b.group==='monastery'?t('僧院 ','Monastery '):t('寺殿 ','Temple '))+b.id.slice(1);
  const details=id=>'nalanda-building-'+id;
  const reference=(id,label)=>'<a data-source-id="'+id+'" href="'+source(id)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
  const atlas=reference('isro-nalanda-atlas',t('ISRO 图集，第 36–37 页','ISRO atlas, pp. 36–37'));
  const plan=reference('vmis-nalanda-labelled-plan',t('CA&A 标注总平面','CA&A labelled site plan'));
  const nomination=reference('unesco-nalanda-nomination',t('印度提名档案 · 发掘区登记','Indian nomination dossier · excavation register'));
  const status=b=>accessStates[b.state][n];
  function mark(b,u,v){
    const ink=mapColors[b.state];
    if(b.state==='enter')return '<circle cx="'+u+'" cy="'+v+'" r="7" fill="'+ink+'"/>';
    if(b.state==='exterior')return '<rect x="'+(u-6)+'" y="'+(v-6)+'" width="12" height="12" fill="'+ink+'"/>';
    return '<path d="M '+u+' '+(v-7)+' l 7 7 -7 7 -7 -7 Z" fill="none" stroke="'+ink+'" stroke-width="2"/>';
  }
  const markers=campusBuildings.filter(b=>b.pixel).map(b=>{
    const [u,v]=b.pixel,label=b.id==='T-SARAI'?t('萨赖','Sarai'):b.id;
    return '<a href="#'+details(b.id)+'" id="bird-point-'+b.id+'" data-map-building="'+b.id+'" data-access-state="'+b.state+'" aria-label="'+name(b)+' · '+status(b)+'">'+
      '<title>'+name(b)+' · '+status(b)+'</title>'+mark(b,u,v)+
      '<text x="'+u+'" y="'+(v-9)+'" text-anchor="middle" fill="currentColor">'+label+'</text></a>';
  }).join('');
  function record(b){
    const params=new URLSearchParams({lang});
    for(const [key,value] of Object.entries(filters))if(value)params.set(key,value);
    const walk=b.stops.map(stop=>{
      const href=routeNotesHref('DG-28','campus',campusStops.indexOf(stop),lang,filters).replaceAll('&','&amp;');
      return '<p><button hidden type="button" data-building-stop="'+stop.id+'">'+
        t('前往观察站','Visit stop')+' · '+stop.name[n]+'</button> '+
        '<a data-register-stop="'+stop.id+'" href="#stop-'+stop.id+'">'+t('定位校园停点','Locate campus stop')+' · '+stop.name[n]+'</a> · '+
        '<a data-record-notes="'+stop.id+'" href="'+href+'">'+t('阅读观察资料','Read observation notes')+' · '+stop.name[n]+'</a></p>';
    }).join('');
    const location=b.id==='M1'
      ?t('CA&A 图中 M1 引线标注位于 (607, 142) 像素附近；请沿引线到 M4 与 M1A 之间的院落。放大步道使用独立局部坐标。','The M1 leader label lies near pixel (607, 142) on the CA&A plan. Follow its line to the court between M4 and M1A. The enlarged walk uses local coordinates.')
      :b.pixel?t('CA&A 总图的近似读图位置','Approximate position on the CA&A plan')+' ('+b.pixel.join(', ')+')'+
        t(' 像素，原图 768 × 511，左上角为原点。',' pixels on the 768 × 511 image, measured from the top left.')
      :t('ASI 指南记载从 M4 东南角下阶可达较早的 M5。该总图未单独标注 M5 中心。','The ASI guide describes a descent from M4’s southeast corner to the earlier M5 annexe. The CA&A plan does not mark a separate M5 centre.');
    return '<article id="'+details(b.id)+'" tabindex="-1" data-building-record="'+b.id+'"><h4>'+name(b)+' · <a href="#'+details(b.id)+'" aria-label="'+t('本条档案链接','Link to this record')+' · '+b.id+'">'+b.id+'</a></h4>'+
      '<p data-access-state="'+b.state+'"><strong>'+status(b)+'</strong></p>'+
      '<p>'+t('登记出处','Inventory source')+' · '+nomination+'</p>'+
      '<p data-plan-locator>'+location+'</p>'+
      '<p>'+t('平面依据','Plan evidence')+' · '+atlas+' · '+(b.id==='M5'?reference('asi-guide-nalanda',t('ASI 指南，M5 附区','ASI guide, Annexe Site No. 5')):plan)+'</p>'+
      (b.id==='M4'?'<p><a data-m4-walk href="'+campusPath+'/m4?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M4 西门与东廊','Enter the M4 west gate and east verandah')+'</a></p>':'')+
      (b.id==='M5'?'<p>'+reference('asi-nalanda-east-approach',t('印度考古调查局 1929–30 年报，第 137 页 · 发掘时开辟的东墙通路','ASI Annual Report 1929–30, p. 137 · excavators’ east-wall approach'))+'</p>':'')+
      (b.id==='T-SARAI'?'<p>'+t('提名档案作 Shrine Mound，图集亦标 Sarai Temple。T-SARAI 为本项目登记号。','The nomination uses Shrine Mound; the atlas also labels Sarai Temple. T-SARAI is the project identifier.')+'</p>':'')+
      '<dl><dt>'+t('上部复原','Upper structure')+'</dt><dd>'+b.upper[n]+'</dd><dt>'+t('线上开放方式','Virtual access')+'</dt><dd>'+
      b.access[n]+'</dd></dl>'+
      (b.id==='M6'?'<a data-m6-walk href="'+campusPath+'/m6?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M6 西门、砖院与东廊','Walk the M6 west gate, brick court and east verandah')+'</a>':'')+
      (b.id==='M8'?'<a data-m8-walk href="'+campusPath+'/m8?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M8 双门廊与庭院','Enter the M8 porches and courtyard')+'</a>':'')+
      (b.id==='M7'?'<a data-m7-walk href="'+campusPath+'/m7?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M7 门厅与南廊','Enter the M7 hall and southern verandah')+'</a>':'')+
      (b.id==='M11'?'<a data-m11-walk href="'+campusPath+'/m11?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M11 西门与南侧石柱廊','Enter the M11 west doorway and southern colonnade')+'</a>':'')+
      (b.id==='M1A'?'<a data-m1a-walk href="'+campusPath+'/m1a?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M1A 北前室与院廊','Enter the M1A north antechamber and verandah')+'</a>':'')+
      (b.id==='M1B'?'<a data-m1b-walk href="'+campusPath+'/m1b?'+params.toString().replaceAll('&','&amp;')+'">'+t('从 M1B 北门步入小院','Enter the M1B north gate and court')+'</a>':'')+
      (b.id==='M10'?'<a data-m10-walk href="'+campusPath+'/m10?'+params.toString().replaceAll('&','&amp;')+'">'+t('步入 M10 西门、柱廊与北排示例房','Enter the M10 west doorway, colonnade and north-row example cell')+'</a>':'')+
      (b.id==='M1'?'<a data-m1-walk href="'+campusPath+'/m1?'+params.toString().replaceAll('&','&amp;')+'">'+t('从 M1 西门步入庭院、北廊与僧房','Enter the M1 west gate, court, north gallery and cell')+'</a>':'')+
      (entryName[b.id]?'<button hidden type="button" data-building-entry="'+b.id+'">'+entryName[b.id][n]+'</button> ':'')+walk+
      (b.id==='M5'?'<p><a data-m5-walk href="'+m5CellPath+'/early-door?'+params.toString().replaceAll('&','&amp;')+'">'+t('从 M4 东墙门进入 M5 南廊','Enter M5 from the M4 east-wall doorway')+'</a></p><p><a data-m5-cells href="'+m5CellPath+'?'+params.toString().replaceAll('&','&amp;')+'">'+t('查看东侧前排僧房','Explore the eastern front row of cells')+'</a></p>':'')+
      '<p><a data-bird-back="'+b.id+'" href="#bird-point-'+b.id+'">'+t('返回鸟瞰图中该建物','Return to this building on the bird’s-eye map')+'</a></p></article>';
  }
  return '<section id="campus-buildings" tabindex="-1"><h2>'+t('发掘区建物平面与登记','Excavated buildings: plan and register')+'</h2><p>'+
    t('按印度提名档案的发掘区编号登记 11 处僧院和 6 处主要寺殿。字母 M 表示僧院，T 表示寺殿。开放方式指本项目线上步道。','The excavation inventory follows the Indian nomination dossier: 11 monastery sites (M) and six principal temple sites (T). Access describes this virtual walk.')+
    ' '+reference('unesco-nalanda-nomination',t('提名档案属性图','Nomination property map'))+'</p>'+
    '<p id="bird-legend">'+t('● 可进入　■ 外部观察　◇ 待补证。待补证表示现有资料不足以开放线上步行或外观复原，可先查阅建物登记。','● Enterable　■ Exterior observation　◇ Evidence pending. Pending sites have a record. Opening a walk or modelling their exterior requires further evidence.')+'</p><figure><svg viewBox="95 20 580 375" role="group" aria-label="'+t('建物点位，北向朝左','Building points, north to the left')+
    '" style="width:100%;background:#f0eadb" font-family="system-ui" font-size="15"><text x="110" y="55">'+t('← 北','← N')+'</text>'+
    markers+'</svg><figcaption>'+t('点位按标注总图近似定位。M5 另按与 M4 的关系登记。','Points approximate the labels on the published site plan. M5 is recorded by its relationship to M4.')+
    ' <a href="#'+details('M5')+'" id="bird-point-M5" data-map-building="M5" data-access-state="enter">'+t('● M5 附区 · 早期南廊可进入，中心待核','● M5 annexe · Early south verandah enterable, centre unconfirmed')+'</a></figcaption></figure>'+
    '<details><summary>'+t('按登记号查找','Find a building by ID')+'</summary><nav aria-label="'+t('建物索引','Building index')+'">'+
    campusBuildings.map(b=>'<a style="display:inline-flex;align-items:center;min-height:2.75rem" href="#'+details(b.id)+'">'+b.id+'</a>').join(' ')+'</nav></details>'+
    ['monastery','temple'].map(group=>'<h3>'+ (group==='monastery'?t('僧院','Monasteries'):t('主要寺殿','Principal temples'))+'</h3>'+
      campusBuildings.filter(b=>b.group===group).map(record).join('')).join('')+'</section>';
}
