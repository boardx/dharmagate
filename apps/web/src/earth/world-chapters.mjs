import {calendarPage,calendarContext} from './chapter-calendar-context.mjs';
import {pureLandPath,renderPureLand} from './pure-land-observations.mjs';
import {sites} from './site-directory-data.mjs';
import {siteSources} from './site-evidence.mjs';

export const chaptersPath='/monastery/earth/chapters';
const chapters=[
  {id:'emei',site:'DG-01',title:['峨眉山与金顶','Mount Emei and the Golden Summit'],
    region:['中国 · 四川','Sichuan, China'],marker:['报国寺','Baoguo Temple'],
    intro:['从山麓报国寺的目录参考点出发，在金顶华藏寺文字导览中阅读寺名与峨眉山的关系。','Start at the directory reference point for Baoguo Temple, then read about Huazang Temple and the Golden Summit in its text guide.'],
    guide:'/monastery/earth/sites/DG-01/guide/huazang',guideName:['进入金顶文字导览','Enter the Golden Summit text guide'],
    source:'emeishan-naming',sourceName:['峨眉山市人民政府 · 地名背景','Emeishan municipal government · place names']},
  {id:'nalanda',site:'DG-28',title:['那烂陀遗址与校园','Nālandā ruins and campus'],region:['印度 · 比哈尔邦','Bihar, India'],marker:['那烂陀遗址','Nālandā ruins'],
    intro:['在校园示意图上认识古代那烂陀的建筑与步行停点，从资料链接对照考古遗址记录。','Explore the buildings and stops in the schematic campus, then compare them with the archaeological site record.'],
    guide:'/monastery/earth/sites/DG-28/campus',guideName:['进入那烂陀校园导览','Enter the Nālandā campus guide'],
    source:'UNESCO-WHC-1502',sourceName:['联合国教科文组织 · 那烂陀遗址记录','UNESCO World Heritage Centre · Nālandā site record']}
];
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function chapterReturn(url,id){
  const values=url.searchParams.getAll('chapter');
  return values.length===1&&values[0]===id;
}
export function carryChapter(url,id,params){
  if(!chapterReturn(url,id))return;
  params.set('chapter',id);
  const page=calendarPage(url);
  if(page!==null)params.set('calendarPage',page);
}
export function chapterReturnLink(url,id,en){
  if(!chapterReturn(url,id))return '';
  return '<a data-chapter-return href="'+chaptersPath+'/'+id+'?lang='+(en?'en':'zh')+calendarContext(url)+'">'+(en?'Return to chapter':'返回本章')+'</a>';
}
export function chapterRoute(path){return path===chaptersPath||path===pureLandPath||chapters.some(c=>path===chaptersPath+'/'+c.id);}
export function renderChapters(url,passage){
  const en=url.searchParams.get('lang')==='en',i=en?1:0,lang=en?'en':'zh';
  const tr=(zh,english)=>en?english:zh;
  const path=url.pathname.replace(/\/$/,'');
  if(path===pureLandPath)return renderPureLand(url,chaptersPath,passage);
  const active=chapters.find(c=>path===chaptersPath+'/'+c.id);
  const href=(c,l=lang)=>chaptersPath+(c?'/'+c.id:'')+'?lang='+l+calendarContext(url);
  const name=tr('世界章节地图','World chapter map');
  const title=active?active.title[i]:name;
  const eventPage=calendarPage(url);
  const calendarLink=eventPage===null?'':'<a data-calendar-return href="/world/events?lang='+lang+'&amp;page='+eventPage+'">'+tr('返回活动日历','Return to event calendar')+'</a> ';
  const nav='<nav>'+calendarLink+'<a data-main-return href="/?lang='+lang+'">'+tr('返回主站','Return to the main site')+'</a> '+'<a href="/monastery/earth?lang='+lang+'">'+tr('道场目录','Site directory')+'</a> '+(active?'<a href="'+href(null)+'#'+active.id+'">'+name+'</a> ':'')+'<a lang="'+(en?'zh':'en')+'" href="'+href(active,en?'zh':'en')+'">'+tr('English','中文')+'</a></nav>';
  const chapterSource = c => siteSources[c.site]?.find(source=>source.id===c.source && source.href);
  const sourceUnavailable=tr('本章出处暂不可用，本页导览链接已停用。','This chapter source is unavailable. The guide link on this page is unavailable.');
  function point(c){
    const record=sites.find(s=>s.id===c.site);
    return {position:record?.position,source:siteSources[c.site]?.find(s=>s.id===record?.position?.sourceId)};
  }
  const card=c=>'<article id="'+c.id+'"><h2><a data-gate href="'+href(c)+'">'+c.title[i]+'</a></h2><p>'+c.region[i]+'</p><p>'+(chapterSource(c)?c.intro[i]:sourceUnavailable)+'</p></article>';
  function map(){
    const markers=chapters.map(c=>{
      const {position,source}=point(c);
      if(!source||!Number.isFinite(position.latitude)||!Number.isFinite(position.longitude))return '';
      // Longitude and latitude bounds label this regional grid; marks are site references.
      const x=(position.longitude-75)/40*100,y=(36-position.latitude)/16*100;
      return '<a class="pin '+c.id+'" style="left:'+x+'%;top:'+y+'%" href="'+href(c)+'">'+c.marker[i]+'</a>';
    }).join('');
    return '<figure><div class="grid" role="group" aria-label="'+tr('章节地理参考点','Chapter reference points')+'"><span class="nw">36°N · 75°E</span><span class="se">20°N · 115°E</span>'+markers+'</div><figcaption>'+tr('地图标出目录参考点。峨眉山取山麓报国寺，金顶在独立导览中。','The map shows directory reference points. Mount Emei is marked at Baoguo Temple in the foothills. The Golden Summit has its own guide.')+'</figcaption></figure>'+chapters.map(card).join('');
  }
  function gate(c){
    const source=chapterSource(c);
    const positionSource=point(c).source;
    return '<p>'+c.region[i]+'</p>'+(source?'<p>'+c.intro[i]+'</p><p><a data-chapter-guide href="'+c.guide+'?lang='+lang+'&amp;view=text&amp;chapter='+c.id+calendarContext(url)+'">'+c.guideName[i]+'</a></p>':'')+
      '<h2 id="chapter-sources" tabindex="-1">'+tr('本章出处','Chapter sources')+'</h2><ul>'+(source?'<li><a data-chapter-source href="'+esc(source.href)+'">'+c.sourceName[i]+'</a></li>':'<li>'+sourceUnavailable+'</li>')+
      (positionSource?'<li><a href="'+esc(positionSource.href)+'">'+tr('目录参考点','Directory reference point')+' · '+c.marker[i]+'</a></li>':'')+'</ul>'+
      '<nav>'+chapters.filter(other=>other!==c).map(other=>'<a data-switch-chapter href="'+href(other)+'">'+tr('切换到','Switch to')+' '+other.title[i]+'</a>').join('')+'</nav>';
  }
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+
  '*{box-sizing:border-box}body{margin:0;background:#f5f2e9;color:#203a30;font:1.05rem/1.7 system-ui,sans-serif}main{max-width:50rem;margin:auto;padding:1.3rem}a{color:#254d40}a:focus-visible{outline:3px solid #976c22;outline-offset:3px}nav{display:flex;flex-wrap:wrap;gap:.8rem}nav a,.pin{min-height:44px;align-content:center}h1,h2{font-family:serif}article{border-top:1px solid #bbc6ae}figure{margin:1rem 0}.grid{height:clamp(13rem,35vw,19rem);position:relative;background-color:#e1e7d6;background-image:linear-gradient(#b3c5aa 1px,transparent 1px),linear-gradient(90deg,#b3c5aa 1px,transparent 1px);background-size:25% 25%;border:1px solid #b3c5aa}.nw,.se{position:absolute;font-size:.8rem;padding:.2rem}.nw{top:0;left:0}.se{right:0;bottom:0}.pin{position:absolute;display:flex;align-items:center;gap:.3rem;font-weight:bold;line-height:1.1;transform:translate(-.4rem,-50%)}.pin:before{content:"";flex:none;width:.8rem;height:.8rem;background:#815737;border-radius:50%}figcaption{margin-top:.4rem;font-size:.9rem}</style><main>'+nav+'<h1>'+title+'</h1>'+(active?gate(active):map()+'<article id="pure-land"><h2><a href="'+pureLandPath+'?lang='+lang+calendarContext(url)+'">'+tr('极乐国土的三个观察点','Three observations of Sukhāvatī')+'</a></h2></article>')+'</main></html>';
}
