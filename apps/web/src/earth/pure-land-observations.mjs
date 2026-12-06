import {calendarContext} from './chapter-calendar-context.mjs';
import {worldPassageActions,worldPassageRefreshPath} from './world-passage-links.mjs';
export const pureLandPath = '/monastery/earth/chapters/pure-land';
export const observations = [
  {
    id:'net', name:['宝网','Jeweled net'], locator:'0347a21–22',
    quote:'微風吹動，諸寶行樹及寶羅網出微妙音',
    note:['经文将宝网与行树并举，描述微风吹过时发出的声音。图中交错的金线用来指认宝网。','The passage describes the sound made when a light wind stirs the trees and jeweled nets. Look for the crossing gold threads.'],
  },
  {
    id:'trees', name:['行树','Rows of trees'], locator:'0346c14–15',
    quote:'七重行樹，皆是四寶周匝圍繞',
    note:['“行树”指排列成行的树。沿树列望向远处，留意一行如何接着另一行；经文称作“七重”。','Follow the receding rows of trees. The scripture describes seven rows and names four treasures.'],
  },
  {
    id:'lotuses', name:['四色莲花','Four colors of lotus'], locator:'0347a04–05',
    quote:'池中蓮花，大如車輪，青色青光，黃色黃光，赤色赤光，白色白光，微妙香潔。',
    note:['经文依次写青、黄、赤、白，每一种花的颜色与光色对应。','The text pairs each lotus with light of its own color, in order: blue-green, yellow, red and white.'],
  },
];

const sceneStyle = `
*{box-sizing:border-box}body{background:#f7f3e9;color:#223b31;margin:0;font:1.05rem/1.65 system-ui,sans-serif}
main{max-width:50rem;margin:auto;padding:1.15rem}h1,h2,blockquote{font-family:serif}a{color:#225540}
a:focus-visible,[tabindex="-1"]:focus-visible{outline:3px solid #87550b;outline-offset:3px}
nav,.links{display:flex;flex-wrap:wrap;gap:.4rem 1rem}a{display:inline-flex;align-items:center;min-height:44px}
figure{margin:1rem 0}figcaption{margin-top:.5rem}blockquote{margin:1em 0;padding:.7em 1em;border-left:3px solid #a07743;font-size:1.3rem}
.scene{position:relative;isolation:isolate;height:clamp(22rem,46vw,26rem);overflow:hidden;border-radius:.5rem;
background:linear-gradient(#d9e4df,#faf0d5 44%,#c5cda6 45%,#98ae87)}
.ground{position:absolute;inset:0;perspective:550px;pointer-events:none}.plane{position:absolute;inset:-6% 1% 0;transform:rotateX(54deg);transform-style:preserve-3d}
.net{position:absolute;left:1%;top:2%;width:54%;height:39%;border:4px solid #806330;
background:repeating-linear-gradient(45deg,transparent 0 15px,#aa7936 15px 18px,transparent 18px 31px),repeating-linear-gradient(-45deg,transparent 0 15px,#b79149 15px 18px,transparent 18px 31px);
transform:rotateX(-54deg) translateZ(1rem);transform-origin:bottom}
.tree-row{position:absolute;left:58%;width:36%;display:flex;justify-content:space-between;transform-style:preserve-3d}
.tree{position:relative;width:10%;height:2.6rem;background:linear-gradient(90deg,transparent 38%,#664327 38% 62%,transparent 62%);
transform:rotateX(-54deg);transform-origin:bottom}
.tree:before{content:"";position:absolute;inset:-5% -55% 23%;background:#476e50;border-radius:70% 70% 45% 45%;box-shadow:inset -.25rem -.2rem #345641}
.pond{position:absolute;left:7%;right:8%;bottom:1%;height:35%;border-radius:52%;background:#78a59b;border:.4rem solid #64867c;
display:flex;justify-content:space-evenly;align-items:center;transform-style:preserve-3d}
.flower{position:relative;width:15%;aspect-ratio:1.25;transform:translateZ(.5rem)}
.petal{position:absolute;left:33%;top:9%;width:35%;height:67%;border:1px solid #62654d;border-radius:94% 10% 78% 25%;
background:var(--petal);transform-origin:50% 85%}
.petal:nth-child(1){transform:rotate(-58deg)}.petal:nth-child(2){transform:rotate(58deg)}
.petal:nth-child(3){transform:rotate(-30deg)}.petal:nth-child(4){transform:rotate(30deg)}
.flower:after{content:"";position:absolute;left:40%;top:64%;width:20%;height:14%;border-radius:50%;background:#8c722f}
.scene a{position:absolute;z-index:2;padding:.2rem .65rem;background:#fff9e9;color:#254535;border:1px solid #677458;border-radius:.3rem;font-weight:650}
.net-link{left:4%;top:18%}.trees-link{right:4%;top:40%}.lotuses-link{left:9%;bottom:4%}
`;

function scenery(index, link) {
  const trees = Array.from({length:7}, (_, i) =>
    '<span class="tree-row" style="top:'+(12+i*6.4)+'%">'+ '<i class="tree"></i>'.repeat(3)+'</span>').join('');
  const flowers = ['#60aea7','#efc14f','#cc675e','#fcfaf1'].map(color=>'<span class="flower" style="--petal:'+color+'">'+'<i class="petal"></i>'.repeat(5)+'</span>').join('');
  return '<figure><div class="scene"><div class="ground" aria-hidden="true"><div class="plane"><span class="net"></span>'+trees+
    '<span class="pond">'+flowers+'</span></div></div>'+observations.map(o=>'<a class="'+o.id+'-link" href="'+link(o)+'">'+o.name[index]+'</a>').join('')+
    '</div><figcaption>'+['据《佛说阿弥陀经》绘制的空间示意。选择图中标记或下方列表，阅读对应经句。','A spatial illustration of the Amitābha Sutra. Select a marker or use the list below to read the corresponding passage.'][index]+'</figcaption></figure>';
}

export function renderPureLand(url, chaptersPath, passage) {
  const i = url.searchParams.get('lang') === 'en' ? 1 : 0;
  const lang = i ? 'en' : 'zh';
  const selected = url.searchParams.getAll('observation');
  const active = selected.length === 1 && observations.find(o=>o.id===selected[0]);
  const base = pureLandPath+'?lang='+lang+calendarContext(url);
  const href = o=>base+'&amp;observation='+o.id+'#passage';
  const back = active ? base+'#'+active.id : chaptersPath+'?lang='+lang+calendarContext(url)+'#pure-land';
  // A one-visit key pairs the return with a position held only in the visitor's tab.
  const key=url.searchParams.get('walk');
  const fromWalk=active&&url.searchParams.getAll('walk').length===1&&/^[a-f0-9]{24}$/.test(key);
  const walkReturn=fromWalk?'<a data-resume-walk href="'+pureLandPath+'/walk?lang='+lang+calendarContext(url)+'&amp;resume='+active.id+'&amp;walk='+key+'#view">'+(i?'Return to the landmark walk':'回到地标步道')+'</a>':'';
  const alternate = pureLandPath+'?lang='+(i?'zh':'en')+calendarContext(url)+(active?'&amp;observation='+active.id+(fromWalk?'&amp;walk='+key:'')+'#passage':'');
  const title = ['极乐国土的三个观察点','Three observations of Sukhāvatī'][i];
  const nav = '<nav>'+walkReturn+'<a data-return href="'+back+'">'+(active?['返回观察点','Return to observation']:['返回章节地图','Return to chapter map'])[i]+'</a><a href="'+alternate+'">'+(i?'中文':'English')+'</a></nav>';
  const reference = active && 'https://21dzk.l.u-tokyo.ac.jp/SAT/ddb-sat2.php?mode=detail&amp;useid=0366_%2C12%2C'+active.locator.slice(0,4);
  const content = active && passage && passage.status!=='current' ? '<h1 id="passage" tabindex="-1">'+active.name[i]+'</h1>'+worldPassageActions(passage,!!i) : active ? '<h1 id="passage" tabindex="-1">'+active.name[i]+'</h1><p>'+active.note[i]+'</p><blockquote lang="lzh">'+active.quote+'</blockquote><p>'+
    ['鸠摩罗什译《佛说阿弥陀经》','Amitābha Sutra, translated by Kumārajīva'][i]+' · T12n0366 · '+active.locator+'</p><a href="'+reference+'">'+['核对大正藏原页（SAT）','Check the Taishō page in SAT'][i]+'</a>'+worldPassageActions(passage,!!i)
    : '<h1>'+title+'</h1>'+scenery(i,href)+'<h2>'+['观察点列表','Observation list'][i]+'</h2><ul>'+observations.map(o=>'<li><a id="'+o.id+'" href="'+href(o)+'">'+o.name[i]+'</a></li>').join('')+'</ul>';
  return '<!doctype html><html lang="'+(i?'en':'zh-CN')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+(active?active.name[i]+' · ':'')+title+'</title><style>'+sceneStyle+'</style><main>'+nav+content+'</main>'+(active&&passage?'<script src="'+worldPassageRefreshPath+'" defer></script>':'')+'</html>';
}
