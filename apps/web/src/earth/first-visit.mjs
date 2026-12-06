import {summitCourtBlocks,summitZoneNavigation,summitTextWalk} from './summit-courtyards.mjs';
import {fayinReading} from './dharma-drum-fayin.mjs';
import {gardenPath,gardenBlocks,gardenCue} from './bodh-gaya-garden.mjs';
import {forestTrail,tushitaForest,forestCue} from './tushita-forest.mjs';
import {museumAxis,museumBlocks,museumCue} from './buddha-museum-axis.mjs';
import {tongdosaCourts,tongdosaCue} from './tongdosa-courts.mjs';
import {songgwangBlocks,songgwangCue} from './songgwangsa-valley.mjs';
import {visitDaylight,summitDaylight,visitTile,visitSurface} from './visit-environments.mjs';
import {regionAnchor,routeSwitcher,walkAreaMap} from './first-visit-regions.mjs';
import {canyonPath,canyonBlocks,canyonCue} from './deer-park-canyon.mjs';
import {hamletMap,lowerHamletBlocks,lowerHamletCue,plumVisitor} from './plum-village-hamlets.mjs';
import {fayinBlocks,fayinCue,fayinProfile} from './dharma-drum-fayin.mjs';
import {koyasanGaran,koyasanCue} from './koyasan-garan.mjs';
import {emeiRegions} from './emei-region.mjs';
import {visitNavigation,walkModeControls} from './walk-navigation.mjs';
import {walkRecoveryControls} from './walk-recovery.mjs';
import {walkTerrain} from './nalanda-campus-model.mjs';
import {walkTutorial,walkTouchPads} from './walk-tutorial.mjs';
import {walkScripts} from './walk-loader.mjs';
import {featuredGuidesEn} from './featured-guides-en.mjs';
import {observationText} from './observation-stops.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';

const areas={'DG-25':'intro-walk','DG-30':'intro-walk','DG-24':'intro-walk','DG-59':'intro-walk','DG-57':'intro-walk','DG-71':'intro-walk','DG-52':'intro-walk','DG-23':'intro-walk','DG-61':'walk','DG-01':'foothill'};
const emeiGateZ=-8;
const emeiArea={baoguo:'foothill',wannian:'mid-slope',huazang:'summit'};
export const supportsFirstVisit=id=>Object.hasOwn(areas,id);
function route(id,point){
  const area=id==='DG-01'&&Object.hasOwn(emeiArea,point)?emeiArea[point]:areas[id];
  const notes=featuredGuidesEn[id].areas[area];
  const stops=notes.stops.map((_,i)=>{
    const zh=observationText(notes,i,'zh'),en=observationText(notes,i,'en');
    const bend=id==='DG-25'?gardenPath[i===0?1:gardenPath.length-1]:id==='DG-30'?forestTrail[i===0?1:forestTrail.length-1]:id==='DG-71'?canyonPath[i===0?4:64]:null;
    const z=bend?bend[1]:i===0?6:id==='DG-24'?museumAxis.outlook:id==='DG-23'?fayinProfile.at(-1)[0]:-4;
    const x=bend?bend[0]:0;
    return {id:'visit-'+i,z,name:[zh[0],en[0]],note:[zh[1],en[1]],bounds:[x-1.3,x+1.3,z-1,z+1]};
  });
  if(id==='DG-71')stops[0].canyonPath=canyonPath;
  if(id==='DG-30'){
    stops[0].canyonPath=forestTrail;
    stops[0].arrivalText=[['已回到林径入口。','Back at the forest entrance.'],['已到学习区林外停点。','At the study terrace outside the trees.']];
  }
  if(id==='DG-23')stops[0].distanceProfile=fayinProfile;
  return {area,stops};
}
function blocks(id,area){
  if(id==='DG-25')return gardenBlocks();
  if(id==='DG-30')return tushitaForest();
  if(id==='DG-24')return museumBlocks();
  if(id==='DG-59')return tongdosaCourts();
  if(id==='DG-57')return songgwangBlocks();
  if(id==='DG-71')return canyonBlocks();
  if(id==='DG-52')return koyasanGaran();
  if(id==='DG-23')return fayinBlocks();
  if(id==='DG-61')return lowerHamletBlocks();
  const path=[.82,.70,.51],green=[.35,.49,.30],stone=[.53,.50,.43],wood=[.46,.32,.21];
  const finishes=new Map([[path,'gravel'],[green,'foliage'],[stone,'rock'],[wood,'wood']]);
  const box=(x,z,width,depth,height,color,solid=true,base=0)=>({x,z,width,depth,height,color,solid,base,finish:finishes.get(color)});
  const list=[box(2,1,25,29,.05,[.54,.63,.44],false,-.10),box(0,4,2.5,20,.04,path,false,-.04)];
  if(id==='DG-01'){
    // The broad incline joins the lower path at z=6 and the higher landing at z=-2.
    // A short exposed bank outside the walking route shares its mesh with the slope check.
    list.push({...box(-3.4,10.6,2.4,1.2,.05,stone,false,-.08),rise:1.2});
    list.push({...box(0,2,4.4,8,.04,path,false,-.04),rise:.96},
      box(0,-7,4.4,10,1,path,false,-.04));
  }
  const terrain=walkTerrain(list);
  for(const z of [6,-4]){
    const foot=terrain.ground(1.6,z);
    list.push(box(1.6,z,.16,.16,1.5,wood,true,foot),box(1.6,z,.85,.12,.36,[.9,.72,.32],true,foot+1.18));
  }
  if(id==='DG-01'){
    for(const x of [-5,5])for(const z of [-5,1,7]){
      if(area==='summit' && x===5 && z===-5)continue;
      list.push(box(x,z,1.6,1.4,.8,stone),{...box(x,z,1.2,1.1,area==='summit'?1.3:2.2,green,true,.8),shape:'drum'});
    }
    if(area==='foothill'){
      for(const [x,z,h] of [[-6.8,4,1.8],[-6.1,.6,2.5],[-6.6,-2.8,3.1],[-7.1,-6,3.6]]){
        list.push({...box(x,z,1.5,3.5,h,[.37,.48,.32]),rise:.55});
      }
    }else if(area==='summit'){
      list.push(...summitCourtBlocks(box));
      // Low exposed ridges below the east edge of the raised outlook.
      for(const [x,z,w,d,h] of [[4.1,-4.9,1.1,3.4,.40],[5.4,-6.1,1.4,3.6,.55],[7.2,-7.9,1.8,4.4,.69]]){
        list.push({...box(x,z,w,d,h,[.53,.55,.49]),rise:.18,finish:'rock'});
      }
    }
    // The original schematic's low sill and overhead lintel leave the passage open.
    const landing=terrain.ground(0,emeiGateZ);
    const gateBeam=(...args)=>({...box(...args),finish:area==='summit'?'gate-particles':'wood'});
    list.push(box(0,emeiGateZ,4.4,.5,.15,stone,false,landing),gateBeam(-1.7,emeiGateZ,.4,.4,2.4,wood,true,landing),
      gateBeam(1.7,emeiGateZ,.4,.4,2.4,wood,true,landing),gateBeam(0,emeiGateZ,4.4,.7,.42,wood,true,landing+2.4),
      // Low return wall on the gate's eastern flank, within the authored landing.
      box(1.7,-9.15,.4,2.0,1.05,stone,true,landing),box(1.85,-10.1,.62,.36,1.05,stone,true,landing));
  }
  return list;
}

export function firstVisitSection(id,point,lang,stopLink,switchLink,textLink,sample){
  const {area,stops}=sample||route(id,point),en=lang==='en'?1:0,tr=(zh,english)=>en?english:zh;
  const region=id==='DG-01'&&emeiRegions.find(r=>r.area===area);
  const foothill=region&&area==='foothill';
  const summit=region&&area==='summit';
  const qualityField=`<label${summit?' data-quality-entry hidden':''}>${tr('画质','Graphics quality')} <select id="campus-quality"><option value="normal">${tr('标准','Standard')}</option><option value="low">${tr('轻量','Lightweight')}</option></select></label>`;
  const gateVisible=foothill||(region&&area==='summit');
  const turningTrail=id==='DG-71'||id==='DG-30';
  const button=(key,zh,english)=>'<button type="button" data-action="'+key+'">'+tr(zh,english)+'</button>';
  return `<section id="first-walk"><h2>${tr('第一人称初访','First-person visit')}</h2>
${sample?'':walkAreaMap(id,lang,stops,stopLink,area)}
${id==='DG-61'?hamletMap(lang)+'<section id="lower-hamlet-walk" tabindex="-1"><h3>'+tr('下村 · 田缘与林边停点','Lower Hamlet · field margin and woodland pause')+'</h3><p>'+lowerHamletCue[en]+'</p></section>':''}
${id==='DG-71'?'<p data-canyon-route>'+canyonCue[en]+' '+tr('约 421 米为示意路线长度。','The interpreted route measures about 421 model metres.')+' <a href="#source-deer-park-habitat">'+tr('寺院 · 山地环境','Monastery · mountain setting')+'</a></p>':''}
${id==='DG-23'?'<p data-fayin-route>'+fayinCue[en]+' <a href="#source-ddm-fayin">'+tr('园区 · 法印溪与法印路','Campus guide · Fayin Stream and Road')+'</a></p>':''}
${id==='DG-30'?'<p data-tushita-route>'+forestCue[en]+' <a href="#source-tushita-travel">'+tr('中心 · 林坡与抵达方式','Centre · wooded setting and approach')+'</a> · <a href="#source-tushita-discipline">'+tr('访客纪律','Visitor conduct')+'</a></p>':''}
${id==='DG-25'?'<p data-garden-route>'+gardenCue[en]+'</p><p>'+tr('世界遗产中心记载主寺高50米、寺墙平均高11米。本模型以这两个数值设定外轮廓；印度考古局记为55米，两个高度的量测端点待核。七层收分参考考古局描述，步道、树围及塔身宽度为示意。','The World Heritage Centre gives 50 m for the temple and an average 11 m for its walls. These set the model silhouette. ASI reports 55 m, and the measurement endpoints still need reconciliation. The seven stages follow ASI’s description. Path alignment, tree enclosure and tower widths are interpreted.')+' <a href="#source-gaya-whc">UNESCO</a> · <a href="#source-gaya-asi">ASI</a></p><p>'+tr('公开资料记载园内持续有礼拜参访。数字路线止于树前观察区；寺内、栏内及礼拜空间的现场开放依管理方指引。','Public records document pilgrimage at the complex. The model route ends at the tree outlook. Access inside the temple, beyond barriers and in worship areas follows site management instructions.')+' <a href="#source-gaya-tourism">'+tr('比哈尔旅游部门','Bihar Tourism')+'</a></p>':''}
${id==='DG-24'?'<p data-museum-axis>'+museumCue[en]+' <a href="#source-fgsbmc-origin">'+tr('纪念馆 · 建筑与景观','Museum · architecture and layout')+'</a></p>':''}
${id==='DG-59'?'<p data-tongdosa-route>'+tongdosaCue[en]+' <a href="#source-tongdosa-reliquary">'+tr('国家遗产厅 · 大雄殿与戒坛','Korea Heritage Service · main hall and ordination platform')+'</a> · <a href="#source-jung-tongdosa-platform">'+tr('石台与舍利塔尺寸','Platform and reliquary dimensions')+'</a></p>':''}
${id==='DG-57'?'<p data-songgwang-route>'+songgwangCue[en]+' <a href="#source-kto-110711">'+tr('韩国观光公社 · 松广寺','Korea Tourism Organization · Songgwangsa')+'</a> · <a href="https://www.kh.or.kr/visit/en/bbsctt/list.do?bbscttSj=Songgwangsa+Temple+in+Suncheon&amp;key=2505290001&amp;orderBy=bbscttOrdr+asc&amp;sc_ctgryNm=Korean+Temple+Monasteries+%28Sansa%29+Route">'+tr('韩国文化遗产机构 · 过桥与门庭路线','Korea Heritage Agency · bridge and courtyard sequence')+'</a></p>':''}
${id==='DG-52'?'<p data-koyasan-route>'+koyasanCue[en]+' <a href="#source-koyasan-highlights">'+tr('金刚峰寺 · 伽蓝资料','Kongobu-ji · Garan guide')+'</a></p>':''}
${region?'<p data-emei-area="'+area+'"><strong>'+region.band[en]+'</strong> · '+region.view[en]+' <a data-region-return href="#emei-region">'+tr('返回山体片区图','Return to the mountain area diagram')+'</a></p>':''}
<p>${id==='DG-30'?tr('443米是原创数字路线的中心线长度。坡度、转弯与建筑外形为示意，现场课程与闭关区域依中心安排。','The original digital centreline is 443 model metres. Grades, turns and building outlines are interpreted. The centre determines access to courses and retreats.'):id==='DG-57'?tr('溪道、桥宽、岸线高度和门庭形制为原创示意，实际开放路线以寺院公告为准。','The channel, bridge width, bank height and gate are original interpretations. Consult current visitor information for access on site.'):id==='DG-71'?tr('来回步行都可开启转弯提示。','Turn cues are available in both directions.'):id==='DG-23'?tr('步道旁的金色路标标记两个观察点。上行到第二块路标后向左看建筑界面。','The two gold signs mark the observation stops. At the second sign, look left at the building frontage.'):id==='DG-52'?tr('广场、塔身比例和步道为原创示意。','The plaza, tower proportions and walking path are original interpretations.'):tr('原创步道示意。从入口沿浅色步道走向第一块金色路标，再走向下一站。距离按场景单位计算。','An original schematic path. Follow the pale path from the entrance to the first gold sign, then continue to the next stop. Distances use scene units.')}</p>
<ol id="campus-stops">${stops.map((s,i)=>'<li id="stop-'+s.id+'" data-text-notes="'+textLink(area,i)+'"><a '+(sample?.directNotes?'data-direct-observation ':'')+'href="'+stopLink(area,i)+'">'+s.name[en]+'</a>'+(id==='DG-61'&&i===1?' · '+tr('林边停点','Woodland-edge pause'):'')+'</li>').join('')}</ol>
${gateVisible?'<aside data-emei-gate><h3>'+tr('山门通行样板','Schematic gate passage')+'</h3><p>'+tr('沿步道通过第二块路标后继续直行，穿过两根门柱，原路退回即可出门。门楼、坡道与地表纹理以原创几何和程序材质生成。现场门洞坐标、高程与地形尚待测绘。','Continue beyond the second path marker, pass between the posts and retrace your steps to exit. The gate, incline and ground textures use original geometry and procedural materials. The real gate position, elevation and terrain await survey.')+'</p><a href="#walk-field-evidence">'+tr('核对此处参考坐标、高度与出处','Check reference coordinates, heights and sources')+'</a></aside>':''}
${summit?'<p>'+tr('穿过山门后沿中轴可到前庭与静殿，茶庭在前庭东侧。四区为原创灰盒步道。','Beyond the gate the central path crosses the forecourt to the quiet hall. The tea garden is east of the forecourt. All four zones form an original schematic walk.')+'</p>'+summitTextWalk(en)+qualityField:''}<button hidden type="button" id="campus-start">${tr('进入第一人称步道','Enter the first-person walk')}</button>
${turningTrail?'<div class="walk-stage" style="position:relative">':''}<canvas id="campus-canvas" width="1" height="1"${foothill?' data-entrance="foothill"':''} tabindex="0" hidden aria-label="${tr('初访步道','First-visit path')}" aria-describedby="visit-help"></canvas>${turningTrail?'<output id="canyon-cue" role="status" style="position:absolute;inset:auto .5rem .5rem .5rem;width:fit-content;max-width:calc(100% - 1rem);background:#f7f4e8ed;color:#263c29;padding:0 .45rem;pointer-events:none"></output></div>':''}${walkTouchPads(tr)}
<div hidden id="campus-controls"><button type="button" id="campus-close">${tr('关闭三维步行','Close 3D walk')}</button>${walkRecoveryControls(tr)}${walkTutorial(tr,id==='DG-25'?gardenCue[en]:id==='DG-30'?forestCue[en]:id==='DG-24'?museumCue[en]:id==='DG-59'?tongdosaCue[en]:id==='DG-57'?songgwangCue[en]:id==='DG-71'?canyonCue[en]:id==='DG-61'?lowerHamletCue[en]:id==='DG-23'?fayinCue[en]:id==='DG-52'?koyasanCue[en]:foothill?tr('沿前方浅色步道走向右手边第一块金色路标，在林缘停步望山。','Follow the pale path to the first gold sign on the right. Pause at the forest edge for the mountain view.'):'')}<p id="visit-help">${tr('A、D 或左右方向键可以侧移。按 Tab 可前往路线、观察资料或地图。','Use A, D or the left and right arrow keys to step sideways. Tab takes you to route controls, observation notes and the map.')}</p>
<div class="walk-pad">${[['forward','前进','Forward'],['back','后退','Back'],['left','左移','Left'],['right','右移','Right'],['turn-left','左转','Turn left'],['turn-right','右转','Turn right']].map(a=>button(...a)).join('')}</div>
${summit?summitZoneNavigation(en):''}${walkModeControls(tr)}${summit?'':qualityField}<div class="walk-tools"><button id="visit-pause">${tr('暂停','Pause')}</button>
<button id="visit-prev">${tr('上一站','Previous stop')}</button><button id="visit-next">${tr('下一站','Next stop')}</button>

<a id="visit-note" href="${stopLink(area,0)}">${tr('查看观察资料','Read observation notes')}</a></div>
<nav aria-label="${tr('步道资料与导航','Walk information and navigation')}">${id==='DG-23'?'<a data-fayin-reading href="#dg23-reading">'+tr('停步读经','Pause for a scripture reading')+'</a> · ':''}<a data-walk-sources href="#evidence">${tr('查看路线出处','View route sources')}</a> <a data-walk-region href="${sample?'#first-walk':regionAnchor(id)}">${sample?tr('返回入口','Return to the entrance'):tr('返回片区图','Return to the area map')}</a> <a data-walk-text-mode href="${textLink(area,0)}">${tr('文字路线','Text route')}</a></nav>
${region&&area==='summit'?'<label><input id="summit-static-particles" type="checkbox" autocomplete="off"> '+tr('静态门缘粒子','Static gate particles')+'</label>':''}${gateVisible?'<p id="emei-gate-side" data-gate-z="'+emeiGateZ+'" role="status"></p>':''}${sample?.shelter?'<p id="campus-shelter" role="status"></p>':''}<p id="visit-distance"></p>${turningTrail?'<label><input type="checkbox" id="canyon-inbound"> '+tr('沿原路返回入口','Follow the path back to the entrance')+'</label>':''}</div><p id="campus-status" role="status" hidden></p>
${id==='DG-61'?'<nav><a data-return-hamlets href="#hamlet-map">'+tr('返回三村地图','Return to the three-hamlet map')+'</a> <a href="'+plumVisitor+'">'+tr('梅村官方访客入口','Official Plum Village visitor information')+'</a></nav>':''}
${id==='DG-23'?'<noscript><p><a data-fayin-text-reading href="#dg23-reading">'+tr('阅读法印路选读经文','Read the Fayin Road scripture passage')+'</a></p></noscript>'+fayinReading(en):''}
${sample?'':routeSwitcher(id,en,switchLink)}
${walkScripts(sample?.script||'/monastery/earth/sites/'+id+'/first-walk.js?area='+area)}</section>`;
}

export function firstVisitLayout(id,area){
  const point=Object.keys(emeiArea).find(key=>emeiArea[key]===area);
  const model=route(id,point);
  return {...model,blocks:blocks(id,model.area)};
}
export function firstVisitSource(id,area){
  const model=firstVisitLayout(id,area);
  const lighting=id==='DG-01'&&area==='summit'?summitDaylight:visitDaylight[id];
  return walkClientSource(model.blocks,model.stops,visitNavigation,{lighting,tile:visitTile,surface:visitSurface,seatSite:id==='DG-01'&&model.area==='foothill'?'foothill':null});
}
