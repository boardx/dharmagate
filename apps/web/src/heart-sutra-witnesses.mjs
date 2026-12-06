// Public bibliographic metadata. XML stays with CBETA, including its complete header.
import {indexCitations} from './originals-citations.mjs';

const revision = '8ebac86d00719479db5777dc6cd77ba111c3067a';
const study = 'https://journals.ub.uni-heidelberg.de/index.php/jiabs/article/view/8800';
const witnesses = [
  {id:'T08n0250', label:'摩訶般若波羅蜜大明呪經', translator:'姚秦 鳩摩羅什譯',
    sha256:'501ca6818a382103685f9856f44f26c606d91a5dd14fe80a0fb7e60e79138d3c',
    lines:[['卷首題','0847c07',85],['譯署','0847c09',87],['正文起首','0847c10',88]]},
  {id:'T08n0251', label:'般若波羅蜜多心經', translator:'唐 玄奘譯',
    sha256:'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',
    lines:[['卷首題','0848c03',146],['譯署','0848c05',148],['正文起首','0848c06',149]]}
];
const earlierRevisions = [
  {label:'2024R3', commit:'0d38ba58fa679383cc2208ecaebec5af18b78304',
    xmlRows:{'0847c07':86,'0847c09':88,'0847c10':89,'0848c03':147,'0848c05':149,'0848c06':150},
    hashes:['bf97707f0ca894a6111cae51acb4846c45c3f0c5360a3283893716af8fc070c7','b5871ab2e9f809c432e9ebfffe4cc2564000d6a737aa04094d387e68bad8d375']},
  {label:'2026R2', commit:'dbdea41071e1e260ad84b72faefd4587333cf76d',
    hashes:witnesses.map(witness=>witness.sha256)}
];
const route = '/canon/originals/heart-sutra';
const info = '譯署依據該版本的目錄與卷首。兩部列入《心經》短本，歷史歸屬仍有討論。';
export function previousWitnessRevision(commit) {
  const ordered=[...earlierRevisions.map(v=>v.commit),revision];
  const n=ordered.indexOf(commit);
  if(n<0)throw Error('Unregistered bibliographic revision');
  return ordered[n-1]??null;
}
export function witnessCatalog(commit=revision) {
  const earlier=earlierRevisions.find(version=>version.commit===commit);
  if(commit!==revision&&!earlier)throw Error('Unregistered bibliographic revision');

  const work = {id:'heart-sutra',title:'般若心經',author:null,date:null};
  const result = {works:[work],sources:[],editions:[],assets:[],fragments:[]};
  for (const [n,witness] of witnesses.entries()) {
    const {id,label,translator,lines} = witness;
    const sha256 = earlier?.hashes[n] ?? witness.sha256;
    const sourceUrl = 'https://github.com/cbeta-org/xml-p5/blob/'+commit+'/T/T08/'+id+'.xml';
    result.sources.push({id,sourceUrl,institution:'CBETA',attribution:'CBETA 大正新脩大藏經數位版，第八冊。完整出版聲明見原件。',
      licenseLabel:'原件標示非商業使用，散布時須保留完整 header。'});
    result.editions.push({id,workId:work.id,sourceId:id,contentVersion:commit,language:'lzh',label,translator,
      referenceNote:info,relationSource:study,catalogueLinks:[{system:'CBETA',reference:id,relation:'verified-edition'}]});
    result.assets.push({id,editionId:id,sourceId:id,contentVersion:commit,sha256,kind:'cbeta-tei-xml'});
    for (const [role,locator,currentXmlLine] of lines) {
      const xmlLine=earlier?.xmlRows?.[locator]??currentXmlLine;
      result.fragments.push({id:id+'-'+locator,editionId:id,assetId:id,assetSha256:sha256,contentVersion:commit,
        locator:{kind:'paragraph',value:locator},role,xmlLine,readerUrl:sourceUrl+'#L'+xmlLine});
    }
  }
  return result;
}
const indexes=new Map();
export function witnessIndex(commit=revision) {
  if(!indexes.has(commit))indexes.set(commit,indexCitations(witnessCatalog(commit)));
  return indexes.get(commit);
}
export async function readWitnessPin(path) {
  const commit=path.split('/')[5];
  if(commit!==revision&&!earlierRevisions.some(version=>version.commit===commit))return null;
  return (await witnessIndex(commit)).read(path);
}

export async function witnessResponse(request,headers,record) {
  const known = await witnessIndex();
  let title,body;
  if (record) {
    if (new URL(request.url).searchParams.get('format')==='json') {
      return new Response(request.method==='HEAD'?null:JSON.stringify(record),{headers:{...headers,'content-type':'application/json;charset=utf-8'}});
    }
    const {edition,source,asset,fragment,work} = record;
    title = edition.label+' · '+fragment.role;
    body = '<dl>'+[['作品',work.title],['作品作者',work.author??'未知'],['作品年代',work.date??'未知'],
      ['版本',edition.id],['傳統譯署',edition.translator],['大正藏行號',fragment.locator.value],['XML 行',fragment.xmlLine],
      ['CBETA 版本',edition.contentVersion],['原件 SHA-256',asset.sha256],['出版者',source.institution],['使用條件',source.licenseLabel]]
      .map(([key,value])=>'<dt>'+key+'</dt><dd>'+String(value).replace(/([a-f0-9]{16})(?=[a-f0-9])/g,'$1<wbr>')+'</dd>').join('')+'</dl>'+
      '<p><a href="'+fragment.readerUrl+'">在固定版本的原件查看此行</a> · <a href="?format=json">讀取 JSON 引用</a> · <a href="'+route+'">兩部漢文短本</a></p>';
    const versions=[...earlierRevisions,{label:'本館固定版本',commit:revision}];
    const history=await Promise.all(versions.map(async version=>{
      if(version.commit===edition.contentVersion)return version.label+'（本頁）';
      const index=await witnessIndex(version.commit);
      return '<a href="'+index.pathFor(fragment.id)+'">'+version.label+'</a>';
    }));
    body+='<nav aria-label="同一版本的來源修訂">此行的來源修訂 · '+history.join(' · ')+'</nav>';
  } else {
    title='《心經》兩部漢文短本';
    body=witnesses.map(w=>'<section><h2>'+w.label+'</h2><p>'+w.id+' · 傳統譯署 '+w.translator+'</p><ul>'+
      w.lines.map(([role,locator])=>'<li><a href="'+known.pathFor(w.id+'-'+locator)+'">'+role+' · '+locator+'</a></li>').join('')+'</ul></section>').join('');
  }
  // Text and links here come exclusively from the fixed catalogue above.
  const html='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="/canon/originals/style.css"><main><a href="/canon/originals">原本影像館藏</a><h1>'+title+'</h1><p>'+info+' <a href="'+study+'">版本與歸屬研究</a></p>'+body+'</main></html>';
  return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'content-type':'text/html;charset=utf-8',
    'content-security-policy':"default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
