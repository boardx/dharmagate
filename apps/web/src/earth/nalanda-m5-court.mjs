import {directoryFilters} from './directory-filters.mjs';
import {mapContext} from './entry-actions.mjs';

// The earliest M5 stratum only. Neighbour links are interpretive viewpoints;
// door/cell assignments and metric coordinates are not available in the cited report.
const stops=[
  {id:'m4-door',name:['M4 东墙门','M4 east-wall doorway'],region:['门槛','Threshold'],
   note:['最早期可从此门进入 M5 南廊。','At the earliest level this doorway led into the M5 south verandah.']},
  {id:'south-verandah',name:['M5 南廊','M5 south verandah'],region:['有廊覆盖','Covered verandah'],
   note:['从南廊面向内院。南、东、北三侧都有廊，院落西边是 M4 东立面。','Look into the court from the south verandah. Verandahs lined the south, east and north. The east frontage of M4 formed the west side of the court.']},
  {id:'court',name:['M5 内院','M5 inner court'],region:['露天天井','Open court'],
   note:['从院中观察北廊。示意路线只表示相对方向，报告没有标出天井与回廊之间各个通口的位置。','Look north across the court. The diagram shows relative directions. The report does not identify individual openings between the court and verandahs.']},
  {id:'north-verandah',name:['M5 北廊与北排僧房','M5 north verandah and northern cells'],region:['有廊覆盖','Covered verandah'],
   note:['由此观察北排四室。各室通向相邻房间或廊道；现有资料未指明哪间房从北廊直入。可沿原路回到 M4。','Observe the four northern cells. Cells connected to neighbours or to a verandah. The available description does not identify a specific northern cell entered directly from this verandah. Retrace the route to M4.']}
];

export function m5ContextQuery(url,lang){
  const params=new URLSearchParams({lang});
  for(const [key,value] of Object.entries({...directoryFilters(url),...mapContext(url)}))if(value)params.set(key,value);
  return params.toString().replaceAll('&','&amp;');
}

export function m5CourtPage(url,path,frontPath,lang,t){
  const values=url.searchParams.getAll('stop');
  const i=values.length?stops.findIndex(stop=>stop.id===values[0]):0;
  if(i<0||values.length>1)return {status:404,body:t('未知停点。','Unknown stop.')};
  const current=stops[i];
  const query=m5ContextQuery(url,lang);
  const label=pair=>t(...pair);
  const link=(stop,relation,action)=>'<a data-direction="'+relation+'" href="'+path+'?'+query+'&amp;stop='+stop.id+'">'+action+' · '+label(stop.name)+'</a>';
  const nav=[i>0?link(stops[i-1],'back',t('原路返回','Retrace')):'',i+1<stops.length?link(stops[i+1],'next',t('前往','Continue')):''].filter(Boolean).join(' ');
  const walk='<a data-m5-early-walk href="'+frontPath+'/early-door?'+query+'">'+t('步入 M4 东墙门与 M5 南廊','Walk through the M4 doorway to the M5 south verandah')+'</a>';
  const diagram=stops.map((stop,index)=>'<span class="area '+stop.id+'" '+(index===i?'aria-current="step"':'')+'>'+label(stop.name)+'</span>').join('');
  const title=t('M5 最早期院落','The earliest M5 court');
  const body='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · '+label(current.name)+'</title><style>body{font:1.06rem/1.55 system-ui;background:#fbf7ef;color:#30291e;max-width:42rem;margin:auto;padding:1rem}a{color:#644026}.plan{display:grid;grid-template-columns:minmax(4rem,1fr) 2fr .3fr;grid-template-areas:". north east" "west court east" "west south east";gap:.3rem}.area{padding:.45rem;background:#e9ddc4;border:1px solid #75634e}.north-verandah{grid-area:north}.south-verandah{grid-area:south}.m4-door{grid-area:west;align-self:end}.court{grid-area:court;background:#faf6e9}.east{grid-area:east;writing-mode:vertical-rl}.area[aria-current]{outline:3px solid #764321;font-weight:bold}nav{display:flex;gap:1rem;flex-wrap:wrap}nav a{padding:.4rem 0}</style><main><a href="'+frontPath+'?'+query+'">'+t('返回 M5 东排僧房','Return to the M5 eastern cells')+'</a><h1>'+title+'</h1><p>'+walk+'</p><figure><figcaption>'+t('北向上 · 方位示意','North up · Schematic orientation')+'</figcaption><div class="plan">'+diagram+'<span class="area east">'+t('东廊','East verandah')+'</span></div></figure><article data-stop="'+current.id+'"><h2>'+label(current.name)+'</h2><p data-cover>'+label(current.region)+'</p><p>'+label(current.note)+'</p></article><nav>'+nav+'</nav><p><a href="https://ignca.gov.in/Asi_data/21762.pdf">'+t('ASI 发掘年报，第 105 页','ASI excavation report, p. 105')+'</a></p></main></html>';
  return {status:200,body};
}
