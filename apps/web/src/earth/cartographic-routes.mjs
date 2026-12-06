import {rajgirSurvey} from './rajgir-landmarks.mjs';
import {hieiSources} from './hiei-guide.mjs';

// These are individual publishers' named routes. Shared trail sections are not disjoint segments.
const ngongPing = ['昂坪自然中心','Ngong Ping Nature Centre'];
const hiking = 'https://www.hiking.gov.hk/';
function publishedTrack(key,name,via,km,mode,page,file) {
  return {id:'ngong-ping-'+key,kind:'publisher-gpx',name,from:ngongPing,to:ngongPing,via,
    distanceKm:km,journey:mode,institution:'AFCD · Hong Kong',source:hiking+'trail/info/id/'+page,
    track:hiking+'console/public/uploads/others/file/gpx/NgongPingTrail%28'+file+'Section%29.gpx',
    rights:hiking+'content/copyright_notice',reuse:'external-link-only',fieldSurvey:null};
}

const routes={
  'DG-22':[
    publishedTrack('village',['市集段','Village Section'],['心经简林、东山法门','Wisdom Path and Dong Shan Fa Mun'],3.9,'loop','WWVwemE2SGZGSmlTQWxUc2dQOHBkdz09','Village'),
    publishedTrack('nei-lak-shan',['弥勒山段','Nei Lak Shan Section'],['心经简林、弥勒山郊游径','Wisdom Path and Nei Lak Shan Country Trail'],6,'loop','eXNxeEpiRVl4cXRidzFFZTg3VHE2dz09','NeiLakShan'),
    publishedTrack('lantau-peak',['凤凰山段','Lantau Peak Section'],['凤凰山顶，原路返回','Lantau Peak summit and back'],5.2,'out-and-back','ZlNCMkhacU5vNm90ZzJLOENqOVhpQT09','LantauPeak')
  ],
  'DG-28':[
    {id:'rajgir-kund-baithka',kind:'published-steps',from:['Kund 温泉区','Kund complex'],to:['Jarasandh 石座','Jarasandh ka Baithka'],stepsFromOrigin:[0,116],
      source:rajgirSurvey.href,institution:rajgirSurvey.institution,fieldSurvey:null},
    {id:'rajgir-baithka-caves',kind:'published-steps',from:['Jarasandh 石座','Jarasandh ka Baithka'],to:['七叶窟','Saptaparni Caves'],stepsFromOrigin:[116,560],
      source:rajgirSurvey.href,institution:rajgirSurvey.institution,fieldSurvey:null}
  ],
  'DG-56':[
    {id:'hiei-todo-saito',kind:'published-walking-directions',from:['东塔区域','Tōdō district'],to:['西塔区域','Saitō district'],
      publishedMinutes:20,source:hieiSources.find(s=>s.id==='hiei-saito').href,institution:'Hieizan Enryakuji',fieldSurvey:null}
  ]
};

export function siteCartography(id) {
  return {inventoryDenominator:null,registeredRoutes:Object.hasOwn(routes,id)?routes[id]:[],fieldSurvey:null};
}

export function routeSourcesPanel(id,en) {
  const {registeredRoutes}=siteCartography(id);
  const i=Number(en),tr=(zh,english)=>en?english:zh;
  const rows=registeredRoutes.map(r=>{
    const endpoints=r.from[i]+' → '+(r.via?r.via[i]+' → ':'')+r.to[i];
    const quantity=r.track?r.distanceKm+' km':r.stepsFromOrigin?
      tr('起点累计级数 ','Cumulative steps from the start ')+r.stepsFromOrigin.join(' → '):
      tr('寺方步行时间约 ','Temple walking estimate: ')+r.publishedMinutes+tr(' 分钟',' minutes');
    return '<li data-route-record="'+r.id+'">'+(r.name?'<strong>'+r.name[i]+'</strong> · ':'')+endpoints+' · '+quantity+
      ' · <a href="'+r.source.replaceAll('&','&amp;')+'">'+r.institution+'</a>'+
      (r.track?' · <a href="'+r.track+'">'+tr('官方 GPX','Official GPX')+'</a>':'')+'</li>';
  }).join('');
  const availability=registeredRoutes.some(r=>r.track)?
    tr('以下为渔护署发布的昂坪外围路线，可在署方查看地图与 GPX。长度按完整往返或环线计算。寺内通道及当日开放另查。','These AFCD routes cover the Ngong Ping area. Open the official map or GPX. Lengths cover the full loop or return trip. Check access inside the monastery separately.'):
    rows?tr('以下出处记录了路段起讫；当地实测折线和高程尚待核对。','These sources describe the endpoints. Surveyed alignments and elevations remain unverified.'):
    tr('本站尚无已登记的实地路线轨迹。可继续阅读地点档案。','No field route track is registered here. Continue with the site archive.');
  return '<details id="route-sources"><summary>'+tr('实地路线依据','Real-world route sources')+'</summary><p>'+availability+'</p>'+
    (rows?'<ul>'+rows+'</ul>':'')+(registeredRoutes[0]?.rights?'<p><a href="'+registeredRoutes[0].rights+'">'+tr('渔护署使用说明','AFCD terms of use')+'</a></p>':'')+
    '<a href="#site-title">'+tr('返回地点档案','Return to the site archive')+'</a></details>';
}
