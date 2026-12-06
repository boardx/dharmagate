// Reference points identify places. Local route geometry needs separate registration.
const checkedOn='2026-11-29';
const source=(id,institution,title,kind,href)=>({id,institution,title,kind,href,checkedOn});
export const secondFiveSources={
  'DG-57':[
    source('songgwangsa-guksajeon-survey','Go, Jung-Ju & Lee, Jeong-Soo · Chungnam National University (2014)','A Study on the roof curved ratio and slope of Korean Traditional Wooden Building · Table 2, National Treasure 56','architectural-study','https://www.kais99.org/jkais/journal/v15no6/SHGSCZ_2014_v15n6_3894/5z81/5z81.pdf'),
    source('songgwangsa-map','Mapcarta · © OpenStreetMap contributors','Songgwangsa · OSM way 223224868','community-map','https://mapcarta.com/16114396'),
    source('kheritage-songgwangsa','Korea Heritage Agency','Songgwangsa Temple in Suncheon · Audio Guide','visitor-guide','https://www.kh.or.kr/visit/en/bbsctt/list.do?bbscttSj=Songgwangsa+Temple+in+Suncheon&key=2505290001&orderBy=bbscttOrdr+asc&sc_ctgryNm=Korean+Temple+Monasteries+%28Sansa%29+Route')],
  'DG-59':[
    source('jung-tongdosa-platform','Ghichul Jung · University of Kansas (2016)','The Diamond Ordination Platform of Tongdosa · The Diamond Ordination Platform Today','archaeological-record','https://kuscholarworks.ku.edu/bitstreams/7d918d44-3d63-4a65-8475-5674d6247112/download'),
    source('tongdosa-reliquary','Korea Heritage Service','Daeungjeon Hall and Ordination Platform of Tongdosa Temple, Yangsan','heritage-record','https://www.heritage.go.kr/heri/cul/culGuidePostDetail.do?ccbaCpno=1113802900000&ccgbGbtype=IND&ccgbGbtypeNo=1&pageNo=1_5_0_0'),
    source('tongdosa-official','Tongdosa Temple','Tongdosa · temple introduction','monastery-official','https://www.tongdosa.or.kr/eng/')],
  'DG-24':[
    source('taiwan-buddha-museum','Taiwan Tourism Administration','Fo Guang Shan Buddha Museum · scenic spot directory','map-reference','https://eng.taiwan.net.tw/m1.aspx?id=a12-00163&sno=0002016'),
    source('fgsbmc-origin','Fo Guang Shan Buddha Museum','Origin and architecture','monastery-official','https://www.fgsbmc.org.tw/en/about-origin.aspx')],
  'DG-30':[
    source('fpmt-tushita-stupa','Foundation for the Preservation of the Mahayana Tradition (FPMT)','Tracking the Holy Objects for World Peace · Stupas · Asia · Dharamsala','institutional-inventory','https://fpmt.org/fpmt/vast-vision/holy-objects-for-world-peace/'),
    source('tushita-stupas','Tushita Meditation Centre','Stupas at Tushita · Lama Yeshe’s Stupa','monastery-official','https://tushita.info/about-us/stupas-at-tushita/'),
    source('tushita-map','Mapcarta · © OpenStreetMap contributors','Tushita Meditation Centre · OSM node 4432744989','community-map','https://mapcarta.com/N4432744989'),
    source('tushita-discipline','Tushita Meditation Centre','Rules of Discipline','visitor-guide','https://tushita.info/being-here/rules-of-discipline/')],
  'DG-25':[
    source('gaya-whc','UNESCO World Heritage Centre','Mahabodhi Temple Complex at Bodh Gaya','heritage-record','https://whc.unesco.org/en/list/1056/'),
    source('gaya-asi','Archaeological Survey of India','Mahabodhi Temple Complex, Bodhgaya','archaeological-record','https://asi.nic.in/pages/WorldHeritageMahabodhi'),
    source('gaya-tourism','Bihar Tourism','Mahabodhi Temple · visitor destination','visitor-guide','https://tourism.bihar.gov.in/en/destinations/gaya/mahabodhi-temple')],
};

const field=(zh,en,...sources)=>({zh,en,sources});
const angle=(d,m,s)=>d+m/60+s/3600;
const point=(latitude,longitude,sourceId)=>({latitude,longitude,sourceId});
const reported=(feature,metres,sourceId)=>({feature,metres,sourceId,type:'institution-reported'});
export const secondFiveEvidence={
  'DG-57':{
    measurements:[{feature:'guksajeon-platform-to-ridge',metres:5.554,sourceId:'songgwangsa-guksajeon-survey',type:'published-survey-analysis'}],
    position:point(35.0019,127.2756,'songgwangsa-map'),
    map:field('社区地图将此点标在顺天松广寺用地，OSM 对象为 223224868。韩国旅游发展局另列松广寺地址。','The community map places this point within the Songgwangsa grounds, OSM way 223224868. The tourism directory identifies the Suncheon address.','songgwangsa-map','kto-110711'),
    terrain:field('寺院在曹溪山西侧。跨溪的雨花阁与水面的关系见文化遗产导览；溪岸断面、高程待测。','The temple lies west of Jogyesan. The heritage guide places Uhwagak Pavilion over the stream. Bank profiles and elevations await survey.','kto-110711','kheritage-songgwangsa'),
    path:field('参访叙述从雨花阁经天王门、钟阁进入大雄宝殿前院。桥宽及路径长度待测。','The account leads from Uhwagak across Cheonwangmun and past the bell pavilion into the main hall courtyard. Bridge width and route length await survey.','kheritage-songgwangsa'),
    outline:field('雨花阁兼作桥，前庭以大雄宝殿为中心。屋顶与立面详图待补。','Uhwagak doubles as a bridge, and Daeungbojeon faces the central courtyard. Roof and facade drawings are pending.','kheritage-songgwangsa'),
    height:field('Go、Lee（2014）据精密测绘资料分析，表2列国师殿（国宝第56号）从基坛面至屋脊顶部高5554毫米，即5.554米。桥上雨花阁、天王门及参访路线的大雄宝殿各自的高度仍待核。','Go and Lee (2014) analysed measured drawings. Table 2 gives Guksajeon Hall (National Treasure 56) a platform-to-ridge height of 5,554 mm (5.554 m). Heights for the bridge pavilion, Cheonwangmun Gate and the main hall on the visitor route remain unverified.','songgwangsa-guksajeon-survey','kheritage-songgwangsa'),
    access:field('机构提供前院导览及寺院住宿活动。内部修行空间的开放范围须向寺院确认。','The references describe a courtyard visit and templestay programmes. Confirm access to monastic practice areas with the temple.','kto-110711','kheritage-songgwangsa')},
  'DG-59':{
    measurements:[reported('lower-platform-average-width',9.6,'jung-tongdosa-platform'),reported('lower-platform-average-height',.97,'jung-tongdosa-platform'),
      reported('upper-platform-average-width',7,'jung-tongdosa-platform'),reported('upper-platform-average-height',.41,'jung-tongdosa-platform'),
      reported('reliquary-with-pedestal',1.76,'jung-tongdosa-platform'),reported('overall-platform-and-reliquary',3.142,'jung-tongdosa-platform')],
    position:point(angle(35,29,17),angle(129,3,56),'UNESCO-WHC-1562-maps'),
    map:field('UNESCO 地图的 1562-001 分项为通度寺，参考点为北纬35°29′17″、东经129°03′56″。','UNESCO component 1562-001 identifies Tongdosa at 35°29′17″ N, 129°03′56″ E.','UNESCO-WHC-1562-maps'),
    terrain:field('寺方介绍入寺桥和松林。遗产边界图可查寺院用地，坡度和台阶高差待测。','The temple describes a bridge and pine grove on the approach. The heritage map identifies the property. Grades and step rises await survey.','tongdosa-official','UNESCO-WHC-1562-maps'),
    path:field('桥通往松林，再抵寺内殿院。各门之间的实走距离与无障碍线路待核。','The bridge leads into the pine grove on the temple approach. Gate-to-gate distances and step-free routing require verification.','tongdosa-official'),
    outline:field('大雄殿邻金刚戒坛，戒坛与佛舍利传统相关。佛塔观察点需保留戒坛与殿堂的区别。','The main hall adjoins the Diamond Precept Platform associated with the Buddha’s relics. The stupa observation distinguishes the reliquary on the platform from the hall.','tongdosa-official','tongdosa-reliquary'),
    height:field('Jung（2016）列下层方台平均宽9.6米、高0.97米，上层平均宽7米、高0.41米；钟形舍利塔连座高1.76米，整体约3.142米。殿顶与门楼高度仍待测。','Jung (2016) reports a lower tier averaging 9.6 m wide and 0.97 m high, an upper tier 7 m wide and 0.41 m high, and a bell and pedestal 1.76 m high. The whole measures about 3.142 m. Hall roof and gate heights remain unmeasured.','jung-tongdosa-platform'),
    access:field('寺方公开介绍桥、松林和殿堂；戒坛用于受戒。进入戒坛或参加仪式的条件应向寺方确认。','The temple describes the bridge, grove and halls. The platform serves ordinations. Confirm entry or ceremonial participation with the temple.','tongdosa-official')},
  'DG-24':{
    measurements:[reported('seated-figure',50,'fgsbmc-origin'),reported('figure-and-base',108,'fgsbmc-origin'),
      reported('each-flanking-walkway',254,'fgsbmc-origin'),reported('main-hall-height',50,'fgsbmc-origin')],
    position:point(22.75562,120.44524,'taiwan-buddha-museum'),
    map:field('台湾观光署的地点为高雄大树佛陀纪念馆。此点标识纪念馆，与旁边的佛光山寺区分。','The tourism directory identifies the Buddha Museum in Dashu, Kaohsiung, separately from the neighbouring Fo Guang Shan Monastery.','taiwan-buddha-museum'),
    terrain:field('馆方记载大照台有37级台阶。入口至展台的实测高差、踏步尺寸与坡度待补。','The museum records 37 steps at the Grand Photo Terrace. Measured entrance-to-terrace elevations, tread dimensions and grades are pending.','fgsbmc-origin'),
    path:field('从礼敬大厅经八塔、大照台和菩提广场至本馆。馆方记载南北长廊各254米，此数只适用于各自长廊。','From the Front Hall the route passes the eight pagodas, Grand Photo Terrace and Bodhi Wisdom Concourse before the Main Hall. The museum gives 254 m for each flanking walkway.','fgsbmc-origin'),
    outline:field('成佛大道两侧各四塔，大佛位于本馆之后。','Four pagodas flank each side of the central avenue. The seated Buddha rises behind the Main Hall.','fgsbmc-origin'),
    height:field('馆方公布坐佛像身50米、含基座总高108米；另列本馆高50米。各塔的立面尺寸和实测图待补。','The museum gives 50 m for the seated figure and 108 m including its base. It separately reports a Main Hall height of 50 m. Dimensioned surveys of the avenue pagodas are pending.','fgsbmc-origin'),
    access:field('馆方提供访客主题路线。开放展厅、活动和当日路线以纪念馆公告为准。','The museum publishes themed visitor routes. Its notices govern current gallery openings, events and diversions.','fgsbmc-visit-route')},
  'DG-30':{
    measurements:[reported('site-elevation',1888,'tushita-travel'),reported('lama-yeshe-enlightenment-stupa-height',6,'fpmt-tushita-stupa')],
    position:point(32.24356,76.32541,'tushita-map'),
    map:field('社区地图地点为 Tushita 禅修中心，OSM 节点 4432744989。中心交通说明将其置于 Dharamkot 村旁。','The community map identifies Tushita Meditation Centre as OSM node 4432744989. The centre places it beside Dharamkot village.','tushita-map','tushita-travel'),
    terrain:field('中心记载其位于森林山坡，海拔1888米。此值指中心所在地，步道逐点高程待测。','The centre describes a forested mountain slope at 1,888 m elevation. This is a site elevation. Individual path levels remain unmeasured.','tushita-travel'),
    path:field('从麦克劳德甘杰上山至 Dharamkot 附近的中心。约443米为项目步道目标，实地中心线和长度待测。','The approach climbs from McLeod Ganj to the centre near Dharamkot. About 443 m is the project path target. The on-site alignment and length await survey.','tushita-travel'),
    outline:field('中心资料支持林中研修环境。课程空间的建筑足迹、屋顶与立面图待补。','The centre documents a wooded setting for study and retreats. Building footprints, roof profiles and elevations of teaching spaces are pending.','tushita-travel','tushita-discipline'),
    height:field('FPMT 在亚洲名录中记载，为喇嘛耶喜建于此处的觉悟塔高6米。中心资料另列多座纪念塔。禅堂屋脊、学习区建筑和门口净高仍待测。1888米为中心所在地海拔。','FPMT records a height of 6 m for the Enlightenment Stupa built here for Lama Yeshe. The centre identifies several distinct stupas. The meditation hall ridge, study buildings and doorway clearances await survey. The centre’s site elevation is 1,888 m.','fpmt-tushita-stupa','tushita-stupas','tushita-travel'),
    access:field('中心要求访客遵守修持纪律，团体课程和闭关空间依中心安排。','Visitors must follow the centre’s rules of discipline. Access to courses and retreat spaces depends on the centre’s arrangements.','tushita-discipline')},
  'DG-25':{
    measurements:[reported('temple-height',50,'gaya-whc'),reported('temple-height',55,'gaya-asi'),
      reported('level-below-surroundings',5,'gaya-whc')],
    position:point(angle(24,41,43.008),angle(84,59,38.004),'UNESCO-WHC-1056-maps'),
    map:field('UNESCO 遗产地图登记 1056rev。参考点为北纬24°41′43.008″、东经84°59′38.004″。','UNESCO map entry 1056rev gives 24°41′43.008″ N, 84°59′38.004″ E for the property.','UNESCO-WHC-1056-maps'),
    terrain:field('世界遗产中心称建筑群用地比周边低约5米，寺区和莲池周围设多层通道。逐段坡度待测。','The World Heritage Centre describes the ensemble about 5 m below the surrounding land, with passages at several levels around the temple and pond. Individual grades await survey.','gaya-whc'),
    path:field('遗产地点图可对照主寺与园内纪念点。比哈尔旅游部门记载主寺位于菩提树以东。','The heritage guide map identifies the temple and commemorative sites. Bihar Tourism places the temple east of the Bodhi Tree.','UNESCO-WHC-1056-maps','gaya-tourism'),
    outline:field('遗产档案记载主寺及周围众多小型供养塔；菩提树在主寺西侧。','The heritage record identifies the main temple and smaller votive stupas around it. The Bodhi Tree stands west of the temple.','gaya-whc','gaya-tourism'),
    height:field('世界遗产中心列主寺50米，印度考古局列55米。两者的量测端点未对齐，模型标定前须核对。','The World Heritage Centre gives 50 m for the temple. The Archaeological Survey of India gives 55 m. Their measurement endpoints require reconciliation before calibrating a model.','gaya-whc','gaya-asi'),
    access:field('州旅游资料提供摩诃菩提寺访问信息。菩提树旁、礼拜处和现场围栏的通行范围应以管理方指引为准。','The state tourism page identifies the temple as a visitor destination. Follow site management guidance at the tree, worship spaces and barriers.','gaya-tourism')},
};

const labels={
  map:['地图位置','Map reference'],terrain:['地形','Terrain'],path:['步道','Path'],
  outline:['建筑轮廓','Building outline'],height:['高度与量测','Heights and measurements'],access:['现场参访','On-site access'],
};
export function renderSecondFiveEvidence(siteId,lang,sources,escape){
  return renderWalkFieldEvidence(secondFiveEvidence[siteId],lang,sources,escape,checkedOn);
}

export function renderWalkFieldEvidence(entry,lang,sources,escape,checkedOn){
  if(!entry)return '';
  const en=lang==='en';
  const byId=new Map(sources.map(source=>[source.id,source]));
  return '<section id="walk-field-evidence" tabindex="-1"><h3>'+(en?'Map, path and building evidence':'地图、步道与建筑依据')+'</h3><dl>'+
    Object.entries(labels).map(([key,label])=>{
      const f=entry[key];
      const refs=f.sources.map(id=>'<a href="#source-'+id+'">'+escape(byId.get(id).title)+'</a>');
      if(key==='map'&&byId.get(entry.position.sourceId).kind==='community-map')refs.push('<a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© OpenStreetMap contributors · ODbL</a>');
      const coordinates=key==='map'?'<span data-site-reference-point>'+Math.abs(entry.position.latitude)+'° '+(entry.position.latitude<0?'S':'N')+', '+Math.abs(entry.position.longitude)+'° '+(entry.position.longitude<0?'W':'E')+'</span> · ':'';
      return '<dt data-walk-field="'+key+'" id="walk-evidence-'+key+'" tabindex="-1">'+label[en?1:0]+'</dt><dd>'+coordinates+escape(f[lang])+' <small>'+refs.join(' · ')+'</small></dd>';
    }).join('')+'</dl><p><time datetime="'+checkedOn+'">'+(en?'References checked ':'资料核对日期 ')+checkedOn+'</time> · '+(en?'Reference points identify the site. Entrance positions, surveyed track geometry and permission to reproduce external assets require separate records.':'参考点标识地点；入口坐标、步道测绘及外部素材复用许可须另行核实。')+'</p></section>';
}
