// Scope describes the recovered digital entry, independently of physical visitor access.
export function directorySceneScope(site,{lang,ranked,textRoute,sourceIds,link}){
  const tr=(zh,en)=>lang==='en'?en:zh;
  const record='/monastery/earth/sites/'+site.id;
  if(site.id==='DG-32'&&!textRoute)textRoute=link(record,lang,'#lumbini-guide');
  const gate=site.id==='DG-01',campus=site.id==='DG-28';
  const source=sourceIds[0]?'#source-'+sourceIds[0]:'#evidence';
  const archiveRoute={'DG-03':'zhongnan-guide','DG-26':'sarnath-guide','DG-40':'suan-guide','DG-43':'bagan-guide','DG-45':'xieng-guide','DG-46':'bayon-guide','DG-49':'boro-guide','DG-51':'brighthill-guide','DG-64':'samyeling-guide','DG-65':'frohnau-guide','DG-66':'pomaia-guide','DG-67':'oseling-guide','DG-69':'talmage-guide','DG-56':'hiei-guide','DG-58':'haeinsa-guide','DG-72':'newport-guide','DG-75':'zulai-visit','DG-76':'khadro-guide','DG-77':'bodhinyana-guide','DG-80':'nanhuaZa-guide','DG-81':'garuga-guide'}[site.id];
  if(archiveRoute)textRoute=link(record,lang,'#'+archiveRoute);
  const scope=campus?tr('可步行参观古代校园的重建示意，点位说明区分考古记录与建筑推演。','Walk the reconstructed campus. Stop notes distinguish archaeological records from interpreted structures.'):
    site.walkUrl?tr('可进入本站的第一人称步道或阅读停点。实地开放时间请核对来源。','Open the first-person walk or read its stops. Consult the sources for physical opening hours.'):
    textRoute?tr('可按顺序阅读观察点和出处。本条入口提供文字导览。','Read the observations and their sources in sequence. This entry provides a text route.'):
    tr('本入口提供地点档案。现地参访及三维参观的开放范围待核。','This entry provides a site archive. Physical access and availability of a 3D visit await verification.');
  const prototype=gate?'<p data-gate-prototype>'+tr('金顶原创山门原型可切换门外与门内观察点。','The original summit gate prototype offers outside and inside observations.')+
    ' <a data-walk-summit-gate href="'+link(record)+'&amp;point=huazang#first-walk">'+tr('步行穿过示意山门','Walk through the schematic gate')+'</a> · <a href="/preview/globe?site=DG-01&amp;point=huazang&amp;scene=gate&amp;stop=outside&amp;lang='+lang+'">'+tr('从门外打开山门原型','Open the gate prototype from outside')+'</a> · <a href="'+link(record+'/guide/huazang')+'">'+tr('查阅华藏寺导览与出处','Consult the Huazang guide and sources')+'</a></p>':'';
  const visit=campus?'campus':site.walkUrl?'walk':textRoute?'text':'archive';
  const title=tr('线上开放范围','Digital visit scope');
  return {visit,extra:gate?'<a data-directory-prototype href="'+link(record,lang,'#digital-visit-scope')+'">'+tr('金顶山门原型与出处','Summit gate prototype and sources')+'</a>':
    (ranked||archiveRoute)&&textRoute&&!site.walkUrl?'<a data-directory-text href="'+textRoute+'">'+tr('阅读文字观察路线','Read the text observation route')+'</a>':'',
    panel:'<section aria-labelledby="digital-visit-scope" data-visit-type="'+visit+'"><h2 id="digital-visit-scope">'+title+'</h2><p>'+scope+' <a href="'+source+'">'+
    (sourceIds.length?tr('查看地点资料依据','View site references'):tr('查看来源待补状态','View source availability'))+'</a></p>'+prototype+'</section>'};
}
