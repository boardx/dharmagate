// Input is owned bilingual guide copy and vetted source IDs. Render no publisher XML or remote HTML.
export function templeArchiveStops(lang,{id,title,coordinateSource,sourceLabel,stops}){
  const i=lang==='en'?1:0,t=(zh,en)=>i?en:zh;
  const list=stops.map(stop=>'<a data-'+id+'-stop="'+stop.key+'" href="#'+id+'-'+stop.key+'">'+stop.name[i]+'</a>').join(' · ');
  const sections=stops.map((stop,index)=>{
    const after=stops[index+1],target=after?'#'+id+'-'+after.key:'#site-title';
    const next=after?t('下一站 · ','Next stop · ')+after.name[i]:t('退出至地点档案','Exit to site archive');
    return '<section id="'+id+'-'+stop.key+'" tabindex="-1"><h3>'+stop.name[i]+'</h3><p>'+stop.note[i]+
      ' <a href="#source-'+stop.source+'">'+sourceLabel[i]+'</a></p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A'+stop.line+'">'+
      t('自选读经 · 玄奘译《心经》','Optional reading · Xuanzang’s Chinese Heart Sutra')+' · CBETA '+stop.line+t('（新标签页）',' (new tab)')+'</a></p><p>'+
      t('达摩之门选作延伸阅读。关闭经文标签页即可回到此站。','Selected by DharmaGate for independent reading. Close the reading tab to return to this stop.')+
      '</p><a href="'+target+'">'+next+'</a></section>';
  }).join('');
  return '<section id="'+id+'-route" tabindex="-1"><h2>'+title[i]+'</h2><p>'+
    t('社区地图点仅标识寺院。精确入口、测绘路线、三维资产和现场开放情况待核。','The community map point identifies the temple. The exact entrance, surveyed paths, 3D assets and current on-site access remain unverified.')+
    ' <a href="#source-'+coordinateSource+'">'+t('坐标来源','Coordinate source')+'</a></p><nav>'+list+'</nav>'+sections+'</section>';
}
