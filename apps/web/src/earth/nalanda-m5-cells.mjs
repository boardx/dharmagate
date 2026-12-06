import {m5DoorPath,m5DoorClient,renderM5Door,m5ExamplePath,m5ExampleClient,renderM5Example} from './nalanda-m5-door.mjs';
import {m5CourtPage,m5ContextQuery} from './nalanda-m5-court.mjs';
export const m5CellPath='/monastery/earth/sites/DG-28/campus/m5-cells';
const courtPath=m5CellPath+'/court';
const terrainPath=m5CellPath+'/terrain.json';
const clientPath=m5CellPath+'/view.js';
const cells=Array.from({length:7},(_,index)=>({id:'m5-front-'+(index+1),number:index+1,
  // Diagram units run south along the front row. Absolute survey positions are unknown.
  floor:[[0,0,index],[1,0,index],[1,0,index+0.88],[0,0,index+0.88]]}));
export const isM5CellRoute=path=>[m5CellPath,terrainPath,clientPath,courtPath,m5DoorPath,m5DoorPath+'/walk.js',m5ExamplePath,m5ExamplePath+'/walk.js'].includes(path);

function terrainView(){
  const view=document.querySelector('[data-terrain]');
  const status=view.querySelector('[role=status]');
  const retry=view.querySelector('button');
  const svg=view.querySelector('svg');
  const links=Array.from(document.querySelectorAll('[data-cell-link]'));
  const ns='http://www.w3.org/2000/svg';
  async function load(){
    retry.disabled=true;
    retry.hidden=true;
    status.textContent=view.dataset.loading;
    svg.replaceChildren();
    svg.hidden=true;
    try{
      const response=await fetch(view.dataset.terrain,{cache:'no-store'});
      if(!response.ok)throw Error('terrain unavailable');
      const data=await response.json();
      if(data.cells.length!==links.length)throw Error('incomplete row');
      const marks=document.createDocumentFragment();
      for(const [i,cell] of data.cells.entries()){
        const link=links[i];
        if(cell.id!==link.dataset.cellLink||cell.floor.length!==4)throw Error('cell mismatch');
        const points=cell.floor.map(([x,y,z])=>{
          if(![x,y,z].every(Number.isFinite))throw Error('invalid vertex');
          return (34+x*90+z*9)+','+(14+z*25+x*10-y*18);
        }).join(' ');
        const polygon=document.createElementNS(ns,'polygon');
        polygon.setAttribute('points',points);
        const selected=cell.id===view.dataset.cell;
        polygon.setAttribute('fill',selected?'#ac591f':'#ded2bc');
        polygon.setAttribute('stroke','#523d29');
        const anchor=document.createElementNS(ns,'a');
        anchor.setAttribute('href',link.href);
        anchor.setAttribute('aria-label',link.textContent);
        anchor.dataset.cell=cell.id;
        if(selected)anchor.setAttribute('aria-current','page');
        anchor.append(polygon);
        marks.append(anchor);
      }
      svg.append(marks);
      svg.hidden=false;
      status.textContent=view.dataset.ready;
    }catch{
      status.textContent=view.dataset.failed;
      retry.hidden=false;
    }finally{retry.disabled=false;}
  }
  retry.addEventListener('click',load);
  load();
}

export function renderM5Cells(request,path){
  const url=new URL(request.url);
  const en=url.searchParams.get('lang')==='en';
  const lang=en?'en':'zh';
  const t=(zh,english)=>en?english:zh;
  function respond(content,type,status=200){
    return new Response(request.method==='HEAD'?null:content,{status,headers:{
      'content-type':type+'; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff',
      'content-security-policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" }});
  }
  if(path===m5ExamplePath)return respond(renderM5Example(url),'text/html');
  if(path===m5ExamplePath+'/walk.js')return respond(m5ExampleClient(),'text/javascript');
  if(path===m5DoorPath)return respond(renderM5Door(url),'text/html');
  if(path===m5DoorPath+'/walk.js')return respond(m5DoorClient(),'text/javascript');
  if(path===courtPath){
    const result=m5CourtPage(url,courtPath,m5CellPath,lang,t);
    return respond(result.body,'text/html',result.status);
  }
  if(path===terrainPath)return respond(JSON.stringify({cells}),'application/json');
  if(path===clientPath)return respond('('+terrainView.toString()+')();','text/javascript');
  const values=url.searchParams.getAll('cell');
  const selected=cells.find(c=>c.id===values[0]);
  if(values.length&&(!selected||values.length!==1))return respond(t('无此僧房。','Unknown cell.'),'text/plain',404);
  const textOnly=url.searchParams.get('view')==='text';
  const query=m5ContextQuery(url,lang);
  const href=(c,text=false)=>m5CellPath+'?'+query+'&amp;cell='+c.id+(text?'&amp;view=text':'');
  const name=c=>t('东前排第 '+c.number+' 室','Eastern front row, cell '+c.number);
  const title=t('M5 东侧前排僧房','M5 eastern front-row cells');
  const links=cells.map(c=>'<li><a data-cell-link="'+c.id+'" '+(selected===c?'aria-current="page" ':'')+'href="'+href(c,textOnly)+'">'+name(c)+'</a></li>').join('');
  const description=t('发掘报告记载，最早一期东侧有七间前排僧房，背后另有七间。前排房间通往相邻房间或廊道。后排入口尚无定论。图中从北向南的序号用于导览，房间大小与位置仅作示意。','The earliest level had seven front cells in the east, backed by seven more. Front cells opened into a neighbour or the verandah. The report identifies no entrance to the rear cells. Numbers count south from the north for this guide. Sizes and positions are schematic.');
  const sources='<p><a href="https://ignca.gov.in/Asi_data/21762.pdf">'+t('ASI 发掘年报，第 105 页','ASI excavation report, p. 105')+'</a> · <a href="https://ignca.gov.in/Asi_data/14484.pdf">'+t('ASI 那烂陀指南，第 10–11 页','ASI guide to Nālandā, pp. 10–11')+'</a></p>';
  const diagram=selected&&!textOnly?'<section data-terrain="'+terrainPath+'" data-cell="'+selected.id+'" data-loading="'+t('正在读取平面。','Loading the plan.')+'" data-ready="'+t('已标出所选僧房。','Selected cell highlighted.')+'" data-failed="'+t('平面暂不可用。下方保留本室文字。','Plan unavailable. The text for this cell remains below.')+'"><p role="status"></p><svg hidden viewBox="0 0 220 200" aria-label="'+title+'"></svg><button hidden>'+t('重试平面','Retry plan')+'</button></section><script defer src="'+clientPath+'"></script>':'';
  const detail=selected?'<article data-current-cell="'+selected.id+'" id="cell-notes"><h2>'+name(selected)+'</h2><p>'+description+'</p>'+sources+'<p><a data-view-toggle href="'+href(selected,!textOnly)+'">'+(textOnly?t('返回本室平面','Return to this cell on the plan'):t('打开本室纯文字页','Open text-only page for this cell'))+'</a></p></article>':'<p>'+description+'</p>'+sources;
  const body='<!DOCTYPE html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>body{font:1.08rem/1.6 system-ui;color:#332a22;background:#fbf7ef;max-width:48rem;margin:auto;padding:1rem}a{color:#644026}a[aria-current]{font-weight:bold}ol{display:flex;gap:.5rem 1rem;flex-wrap:wrap;list-style:none;padding:0}button{font:inherit}svg{max-width:18rem;width:100%}[hidden]{display:none}</style><main><a href="'+m5CellPath.slice(0,-9)+'?'+query+'#nalanda-building-M5">'+t('返回 M5 建物登记','Back to the M5 building record')+'</a><h1>'+title+'</h1><p><a data-m5-court href="'+courtPath+'?'+query+'">'+t('从 M4 东墙门探访 M5 院落','Explore the M5 court from the M4 east-wall doorway')+'</a></p><nav aria-label="'+title+'"><ol>'+links+'</ol></nav>'+diagram+detail+'</main></html>';
  return respond(body,'text/html');
}
