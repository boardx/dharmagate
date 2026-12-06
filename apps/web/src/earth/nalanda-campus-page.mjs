import {segmentRooms} from './nalanda-segment-rooms.mjs';
import {carryChapter,chapterReturnLink} from './world-chapters.mjs';
import {surveyRegister} from './nalanda-survey.mjs';
import {publicRouteIntro} from './nalanda-public-route.mjs';
import {renderBuildingRegister} from './nalanda-buildings.mjs';
import {renderCampusComparison} from './nalanda-comparison.mjs';
import {renderComponentEvidence,componentGroupForStop} from './nalanda-component-evidence.mjs';
import {walkModeControls} from './walk-navigation.mjs';
import {walkRecoveryControls} from './walk-recovery.mjs';
import {walkTutorial,walkTouchPads,walkTouchStyle} from './walk-tutorial.mjs';
import {routeOverview,timingConditions} from './route-overview.mjs';
import {mapContext,mapReturnHref} from './entry-actions.mjs';
import {walkScripts} from './walk-loader.mjs';
import {routeNotesHref} from './walk-text-route.mjs';
import {campusPath, campusStops} from './nalanda-campus-model.mjs';
import {directoryFilters} from './directory-filters.mjs';
import {isGuideTextView} from './guide-text-navigation.mjs';
import {siteSources} from './site-evidence.mjs';

export function renderCampusPage(url,{hasClues=false}={}) {
  const en=url.searchParams.get('lang')==='en', lang=en?'en':'zh';
  const tr=(zh,english)=>en?english:zh;
  const filters=directoryFilters(url);
  const destinations=url.searchParams.getAll('destination');
  const toEast=destinations.length===1&&destinations[0]==='east';
  const toM9=destinations.length===1&&destinations[0]==='m9';
  const courtIndex=campusStops.findIndex(stop=>stop.id==='m9-court');
  const origin=mapContext(url);
  const fromNalandaGuide=url.searchParams.getAll('fromArea').length===1&&url.searchParams.get('fromArea')==='nalanda';
  function link(path, language=lang, destination=toM9?'m9':toEast?'east':null) {
    const params=new URLSearchParams({lang:language});
    if(path===campusPath||path===campusPath+'/clues')carryChapter(url,'nalanda',params);
    if(path===campusPath){
      if(destination)params.set('destination',destination);
      if(fromNalandaGuide)params.set('fromArea','nalanda');
    }
    if (isGuideTextView(url)) params.set('view','text');
    for (const [key,value] of Object.entries(filters)) if (value) params.set(key,value);
    if(path.startsWith('/monastery/earth/sites/'))for(const [key,value] of Object.entries(origin))params.set(key,value);
    return path+'?'+params.toString().replaceAll('&','&amp;');
  }
  const citedStops=url.searchParams.getAll('sourceStop');
  const cited=citedStops.length===1?campusStops.findIndex(stop=>stop.id===citedStops[0]):-1;
  const returnNote=cited>=0 && componentGroupForStop(campusStops[cited].id)?{stop:campusStops[cited],href:routeNotesHref('DG-28','campus',cited,lang,{...filters,...origin}).replaceAll('&','&amp;')}:null;
  const otherLanguage=link(campusPath,en?'zh':'en')+(returnNote?'&amp;sourceStop='+returnNote.stop.id+
    '#components-'+componentGroupForStop(returnNote.stop.id):'');
  const toTeaching=link(campusPath,lang,'m9')+'#campus-walk';
  const teachingNotes=routeNotesHref('DG-28','campus',courtIndex,lang,{...filters,...origin}).replaceAll('&','&amp;');
  const sources=siteSources['DG-28'];
  const source=id=>sources.find(s=>s.id===id).href;
  const title=tr('那烂陀古代校园','Ancient Nalanda campus');
  function roomAt(stop){
    if(stop==='m9-court')return ' · '+tr('中段：沿北廊进入 M9 僧房，原路出西门回主轴。','Middle: walk along the north gallery into the M9 cells, then back out the west gate to the main axis.');
    const room=segmentRooms.find(item=>item.stop===stop);
    if(!room)return '';
    return ' · <a data-segment-room="'+room.part+'" href="'+link(campusPath+room.suffix)+'&amp;segment='+room.part+'">'+room.label[Number(en)]+'</a>';
  }
  const steps=campusStops.map((stop,index)=>'<li id="stop-'+stop.id+'" data-building-id="'+stop.building+'"><strong>'+stop.name[en?1:0]+
    '</strong><p>'+stop.note[en?1:0]+'</p><a data-stop-notes href="'+routeNotesHref('DG-28','campus',index,lang,{...filters,...origin}).replaceAll('&','&amp;')+'">'+tr('阅读本站资料与出处','Read this stop and its sources')+'</a>'+
    roomAt(stop.id)+(componentGroupForStop(stop.id)?' · <a href="#components-'+componentGroupForStop(stop.id)+'">'+tr('查看本站构件依据','View evidence for these components')+'</a>':'')+'</li>').join('');
  const buttons=[['forward','前进','Forward'],['back','后退','Back'],['left','左移','Left'],['right','右移','Right'],
    ['turn-left','向左转','Turn left'],['turn-right','向右转','Turn right']].map(([action,zh,english])=>
      '<button type="button" data-action="'+action+'">'+tr(zh,english)+'</button>').join('');
  return `<!doctype html><html lang="${en?'en':'zh-CN'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · DharmaGate</title>
<style>*{box-sizing:border-box}body{background:#f5f2e9;color:#243d30;margin:0;font:1.05rem/1.65 system-ui,sans-serif}main{max-width:52rem;margin:auto;padding:1.5rem 1rem 4rem}h1,h2{font-family:serif;line-height:1.3}h1{font-size:clamp(2rem,6vw,3.4rem)}nav,.actions{display:flex;gap:1rem;flex-wrap:wrap}a{color:#254e3c}button{font:inherit;background:#e5e8dc;border:1px solid #84957d;border-radius:.3rem;padding:.5rem .8rem}button[data-action]{touch-action:none;user-select:none}canvas{width:100%;height:clamp(15rem,44vh,28rem);background:#ced6c2;border-radius:.4rem}[hidden]{display:none!important}:focus-visible{outline:3px solid #8a5d23;outline-offset:3px}li[aria-current]{border-left:4px solid #8a5d23;padding-left:.6rem}li p{margin:.2rem 0 1.1rem}section{margin:1.75rem 0}a,button{overflow-wrap:anywhere}@media(max-width:34rem){#walk-step{min-height:2lh}}#campus-compare-panel{width:min(42rem,calc(100% - 2rem));max-height:85vh;overflow:auto;color:inherit;background:#f5f2e9;border:1px solid #647966;padding:1rem}#campus-compare-panel::backdrop{background:#16291fd9}#campus-compare-panel figure{margin:1rem 0}#campus-compare-map{width:100%;max-height:36vh;background:#f0eadb}#campus-compare-panel dt{font-weight:bold}#campus-compare-panel dd{margin:0 0 .55rem}${walkTouchStyle}
.campus-field-tools{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.4rem 0}
#campus-options-toggle{display:none}
@media(max-width:34rem){
#campus-options-toggle:not([hidden]){display:inline-block}
#campus-canvas{display:block;height:clamp(13rem,36svh,21rem)}
#campus-direction-pad{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.3rem}
#campus-direction-pad button,#campus-options-toggle{min-height:44px;padding:.3rem .4rem}
#campus-controls[data-folded] #campus-option-panel,
section:has(#walk-touch [data-held]) #campus-option-panel,
#campus-controls:has(#campus-direction-pad [data-held]) #campus-option-panel{display:none}
}
</style></head>
<body><main><nav>${chapterReturnLink(url,'nalanda',en)}${hasClues?'<a href="'+link(campusPath+'/clues')+'">'+tr('停点与出处线索图','Map of stops and source clues')+'</a>':''}${origin.from?'<a data-map-return href="'+mapReturnHref('DG-28',lang,'',filters,{...origin,textView:isGuideTextView(url)}).replaceAll('&','&amp;')+'">'+tr('返回原地图地点','Return to this site on the map')+'</a>':''}<a href="${link('/monastery/earth/sites/DG-28')+(fromNalandaGuide?'#bihar-nalanda':'')}">${tr('返回那烂陀档案','Return to the Nalanda entry')}</a><a data-directory-return href="${link('/monastery/earth')}#DG-28">${tr('返回目录中的那烂陀','Return to Nalanda in the directory')}</a><a href="${otherLanguage}">${tr('English','中文')}</a></nav>
<h1>${title}</h1>${publicRouteIntro(lang,link(campusPath,lang,'east')+'#campus-walk')}
<p>${tr('本路线以考古标注图的相对方位为依据。院墙高度、门宽、廊柱和室内布局均为原创示意。','This route uses the relative positions on a labelled archaeological plan. The wall heights, door widths, columns and room layout are original interpretations.')}</p>
<nav><a data-teaching-route href="${toTeaching}">${tr('从南入口步行至 M9 讲席','Walk from the south entrance to the M9 teaching seat')}</a><a href="#campus-buildings">${tr('发掘区建物登记','Excavated building register')}</a><a href="#campus-stops">${tr('阅读步行路线','Read the route')}</a><a href="#plan">${tr('对照考古平面','Compare the archaeological plan')}</a><a href="#components">${tr('构件依据与素材使用','Component evidence and material use')}</a><a href="#campus-survey">${tr('测绘与控制点登记','Survey and control register')}</a><a href="#visit">${tr('查阅现代参访资料','Find visitor information')}</a></nav>
<section id="campus-walk"><h2>${tr('校园步行','Walk the campus')}</h2>${toEast?'<p>'+tr('南入口 → M5 东墙通路 → 二号寺殿 → 萨赖祠丘','South entrance → M5 east-wall approach → Temple 2 → Sarai shrine mound')+'</p>':routeOverview('campus',lang)+'<p>'+timingConditions(lang)+'</p>'}<button id="campus-start" type="button" hidden>${tr('开启三维步行','Start 3D walk')}</button>
<canvas id="campus-canvas" width="1" height="1" data-entrance="nalanda"${toEast?' data-east-route':''} hidden tabindex="0" aria-label="${tr('校园步行场景','Campus walking scene')}" aria-describedby="campus-help"></canvas>${walkTouchPads(tr)}<div class="campus-field-tools"><button type="button" id="campus-options-toggle" aria-controls="campus-option-panel" aria-expanded="true" hidden>${tr('收起步行设置','Hide walk settings')}</button> <a id="route-text-link"${toM9?' data-destination-stop="stop-m9-court"':toEast?' data-destination-stop="stop-m5-east"':''} href="${routeNotesHref('DG-28','campus',toM9?courtIndex:toEast?campusStops.findIndex(s=>s.id==='m5-east'):0,lang,{...filters,...origin}).replaceAll('&','&amp;')}">${tr('文字路线与观察资料','Text route and observation notes')}</a></div>
${renderCampusComparison(lang,source)}<div id="campus-controls" hidden><div id="campus-direction-pad" class="actions">${buttons}</div><aside hidden id="campus-public-cue"><strong id="campus-compass"></strong> · <span id="campus-shelter"></span><p role="status" id="campus-landmark-cue"></p><details hidden id="m9-teaching-evidence"><summary>${tr('查看讲席陈设依据','Teaching seat and sources')}</summary><p>${tr('从西门沿院子向东南看赭色矮台，再从北廊向东南回望。讲席面西，庭中两张听席位于它前方。','Look east across the court from the west gate toward the ochre dais in the southeast. From the north gallery look southeast across the listening area. The teaching seat faces west toward two mats.')}</p><p>${tr('提名档案印刷页 48–49 记载 M9 西门、方院与回廊。那烂陀有教学传统；此处讲席、听席和辩经活动安排为原创教学推演，具体院落用途待考。','Dossier pages 48–49 document M9’s west gate, court and galleries. Teaching is documented at Nalanda. The seat, mats and debate arrangement are an original teaching interpretation. The use of this specific court remains unverified.')}</p><a target="_blank" rel="noopener noreferrer" href="${source('unesco-nalanda-nomination')}">${tr('提名档案 · M9','Nomination dossier · M9')}</a> · <a target="_blank" rel="noopener noreferrer" href="${source('UNESCO-WHC-1502')}">${tr('世界遗产中心 · 那烂陀','World Heritage Centre · Nalanda')}</a><p><a data-teaching-reading href="${teachingNotes}">${tr('阅读 M9 讲席与庭院资料','Read about the M9 teaching seat and courtyard')}</a> · <a data-bird-back="M9" href="#bird-point-M9">${tr('返回校园图中的 M9','Return to M9 on the campus map')}</a></p></details></aside><div id="campus-stream-state" hidden><span role="status"></span> <button hidden type="button">${tr('重试片区细节','Retry building detail')}</button></div><div id="campus-option-panel"><button id="campus-compare" type="button" aria-haspopup="dialog" disabled>${tr('本站平面对照','Compare this stop with the plan')}</button><button type="button" id="campus-close">${tr('关闭三维步行','Close 3D walk')}</button>${walkTutorial(tr,toEast?tr('沿前方横道向右走，转北至 M5 东墙通路。','Follow the cross-path right, then turn north to the M5 east-wall approach.'):tr('从南入口沿前方浅色主路走，左前方方形台基与四隅角塔是三号大塔。','From the south entrance, follow the pale path ahead. The square terrace and corner towers ahead on your left mark Temple 3.'))}${walkModeControls(tr)}<p><button type="button" id="campus-sound" aria-pressed="false" aria-describedby="campus-sound-info">${tr('开启步行声','Enable walk sounds')}</button> <span id="campus-sound-info">${tr('原创模拟脚步与环境声；默认静音。','Original simulated footsteps and ambience. Muted by default.')}</span> <span id="campus-sound-status" role="status"></span></p><label>${tr('画质','Graphics quality')} <select id="campus-quality"><option value="normal">${tr('标准','Standard')}</option><option value="low">${tr('低','Low')}</option></select></label><div class="actions"><button id="visit-pause">${tr('暂停','Pause')}</button><button id="visit-prev">${tr('上一站','Previous stop')}</button><button id="visit-next">${tr('下一站','Next stop')}</button></div>${walkRecoveryControls(tr)}<p id="campus-help">${tr('A、D 或左右方向键可以侧移。按 Tab 可前往路线和考古平面。','Use A, D or the left and right arrow keys to step sideways. Tab takes you to the route and archaeological plan.')}</p></div></div>

<p><a hidden id="campus-bird-origin"></a></p><p><a hidden id="campus-current-room"></a></p><p><a hidden id="campus-current-building">${tr('查看当前建物登记','Read this building record')}</a></p><p id="campus-status" role="status" aria-live="polite"></p></section>
<h2>${tr('步行路线','Route notes')}</h2><ol id="campus-stops">${steps}</ol>
<section id="plan"><h2>${tr('考古平面对照','Archaeological plan')}</h2><p>${tr('图中三号大塔位于西南，十四号佛殿在其北方，M9 位于东侧僧院序列。M9 的院落形制可与标注图对照，讲学与辩经的活动安排属于推演。','The plan places Temple 3 in the southwest, Temple 14 farther north, and M9 in the eastern row of monasteries. Compare the courtyard footprint with the plan. The suggested teaching and debate activities are interpretive.')}</p>
<p>${tr('校园示意用三号大塔、M9 和十四号佛殿在标注图上的中心位置对齐步行路线。图上的指北箭头用于核对朝向。步道压缩了建筑间距；三号大塔第五期台基另按该期文献尺寸建模。','The walk aligns three centres on the labelled plan: Temple 3, M9 and Temple 14. The north arrow provides a separate orientation check. Distances between buildings are compressed for the walk. The fifth-period terrace at Temple 3 uses dimensions recorded for that phase.')}</p>
<p><a href="${source('vmis-nalanda-labelled-plan')}" target="_blank" rel="noopener noreferrer">${tr('打开 CA&A 标注平面（新窗口）','Open the CA&A labelled plan (new window)')}</a> · <a href="${source('vmis-asher-nalanda')}" target="_blank" rel="noopener noreferrer">${tr('查看 Asher Archive 展览及图版出处','View the Asher Archive exhibition and credits')}</a></p></section>
${renderComponentEvidence(lang,campusStops,returnNote)}
${renderBuildingRegister(lang,source,{...filters,...origin})}
${surveyRegister(lang,source)}
<section id="visit"><h2>${tr('现代参访','Visiting today')}</h2><p>${tr('请向遗址管理与当地旅游部门核对实际入口及开放范围。','Consult the local visitor information for the physical entrance and current access arrangements.')}</p>
<a href="${source('bihar-tourism-nalanda')}">${tr('比哈尔邦旅游部门 · 那烂陀遗址','Bihar Department of Tourism · Nalanda archaeological site')}</a></section>
</main>${walkScripts(campusPath+'/walk.js'+(toM9?'?destination=m9':''))}</body></html>`;
}
