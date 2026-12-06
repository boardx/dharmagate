// Archive reference points are separate from registered trail geometry and terrain heights.
export const firstFiveCheckedOn='2026-11-29';
const source=(id,institution,title,kind,href)=>({id,institution,title,kind,href,checkedOn:firstFiveCheckedOn});
const community=(id,title,url)=>source(id,'Mapcarta · © OpenStreetMap contributors',title,'community-map',url);
export const firstFiveSources={
  'DG-01':[community('baoguo-map','Baoguo Temple · OSM way 792902721','https://mapcarta.com/W792902721'),
    source('emei-wang-transects','Wang et al. · Amphibian & Reptile Conservation (2020)',
      'Amphibian diversity and conservation along an elevational gradient on Mount Emei · Appendix, sampling sites',
      'map-reference','https://zenodo.org/records/16822567/files/bhlpart383133.pdf?download=1')],
  'DG-23':[source('taiwan-ddm-location','Taiwan Tourism Administration','Dharma Drum Mountain · Scenic Spot A12-00122',
    'map-reference','https://eng.taiwan.net.tw/m1.aspx?id=A12-00122&sNo=0002016')],
  'DG-61':[community('plum-lower-map','Plum Village – Lower Hamlet · OSM way 1056877391','https://mapcarta.com/W1056877391'),
    source('plum-lower-centre','Plum Village','Lower Hamlet · Cam Lộ Temple','monastery-official',
      'https://plumvillage.org/practice-centre/plum-village-monastery/lower-hamlet')],
  'DG-71':[community('deerpark-map','Deer Park Monastery · OSM node 596474175','https://mapcarta.com/N596474175')],
};

const field=(zh,en,...sources)=>({zh,en,sources});
const position=(latitude,longitude,sourceId)=>({latitude,longitude,sourceId});
export const firstFiveEvidence={
  'DG-52':{
    position:position(34+12/60+48.99/3600,135+35/60+2/3600,'UNESCO-WHC-1142-maps'),
    map:field('金刚峯寺遗产构成部分 1142-15bis：北纬 34°12′48.99″、东经 135°35′2″。',
      'Heritage component 1142-15bis, Kongōbu-ji: 34°12′48.99″ N, 135°35′2″ E.','UNESCO-WHC-1142-maps'),
    terrain:field('遗产地图列明构成部分边界；伽蓝广场局部坡度与高程待测。','The heritage map identifies the component; plaza grades and elevations await survey.','UNESCO-WHC-1142-maps'),
    path:field('寺方导览列出坛上伽蓝的各堂塔，虚拟步道从广场到塔前。','The temple guide identifies buildings in Danjo Garan. The virtual walk runs from the plaza to the pagoda.','koyasan-highlights'),
    outline:field('根本大塔见寺方导览。模型未使用实测立面。','The official guide identifies Konpon Daito. Its model has no measured elevation drawing.','koyasan-highlights'),
    height:field('寺方记载大门高 25.1 米；此数只用于大门。根本大塔的模型比例待单独配准。','The temple reports 25.1 m for the Daimon gate. The Konpon Daito model requires separate registration.','koyasan-highlights'),
    access:field('参访地点见寺方名胜导览。院内通行以寺方当日指引为准。','Consult the official visitor guide and current instructions on site.','koyasan-highlights'),
    measurements:[{feature:'daimon-gate-height',metres:25.1,type:'institution-reported',sourceId:'koyasan-highlights'},
      {feature:'kongobu-ji-1142-15bis-property-area',value:61.4,unit:'ha',type:'listed-property-area',sourceId:'UNESCO-WHC-1142-maps'}],
  },
  'DG-23':{
    position:position(25.239827,121.61489,'taiwan-ddm-location'),
    map:field('观光署景点 A12-00122 登记金山区法鼓路 555 号，经纬度为 121.61489 / 25.239827。','The tourism record for No. 555, Fagu Road lists longitude 121.61489 and latitude 25.239827.','taiwan-ddm-location'),
    terrain:field('园区在山坡；法印溪一带的坡面、断面及定位误差待测。','The campus lies on a hillside. Slopes, cross-sections and positional accuracy along Fayin Creek await survey.','taiwan-ddm-location'),
    path:field('园方记载法印路沿园区东侧溪流上行至教育园区。','The campus describes an uphill route by the eastern creek to the education area.','ddm-fayin'),
    outline:field('教育行政大楼与图书资讯馆见园方导览；立面与入口尺寸待核。','The campus guide identifies the education administration building and library. Facade dimensions and entrances await verification.','ddm-fayin'),
    height:field('景点坐标未提供单位为米的建筑量测或垂直基准。','The location record gives no measured building dimensions or vertical datum.','taiwan-ddm-location'),
    access:field('访客地址与交通信息见观光署景点资料。','The tourism authority lists the visitor address and travel information.','taiwan-ddm-location'),measurements:[],
  },
  'DG-61':{
    position:position(44.7338,.31882,'plum-lower-map'),
    map:field('下村甘露寺位于 Meyrac，所列点仅指下村。','The point identifies Lower Hamlet at Meyrac.','plum-lower-map','plum-lower-centre'),
    terrain:field('田缘场景为原创示意，田界和地面高程待测。','The field-edge scene is an original interpretation. Field boundaries and ground elevations await survey.','plum-lower-centre'),
    path:field('路线取下村为主题；上村、新村分别列在梅村目录。','The route concerns Lower Hamlet. Upper and New Hamlets have separate centre records.','plum-village-hamlets'),
    outline:field('寺方标识下村甘露寺；现有资料未给出步道旁建筑的立面图。','The centre identifies Cam Lộ Temple. The route has no measured facade drawing.','plum-lower-centre'),
    height:field('建筑高度、现场路宽与坡度待核。','Building heights, path widths and grades await verification.','plum-lower-centre'),
    access:field('访客可查下村中心页面与各村入口。','Consult the Lower Hamlet centre page and the hamlet directory.','plum-lower-centre','plum-village-hamlets'),measurements:[],
  },
  'DG-71':{
    position:position(33.18684,-117.07368,'deerpark-map'),
    map:field('社区地图标识埃斯孔迪多鹿苑寺，位于西经 117.07368°。','The community map identifies Deer Park Monastery in Escondido at 117.07368° W.','deerpark-map'),
    terrain:field('寺方描述环境为灌丛山地，谷道实际断面待测。','The monastery describes chaparral mountains. The valley trail profile awaits survey.','deer-park-habitat'),
    path:field('谷地转弯及橡树林歇脚点为虚拟导览；现场到访路线见访客页。','The valley bends and oak-grove pause belong to the virtual walk. Use the visitor page for travel on site.','deer-park-visit'),
    outline:field('歇脚点没有可据以还原建筑的立面测量。','The pause point has no measured facade for reconstruction.','deer-park-visit'),
    height:field('寺方自述园地 400 英亩，属场地面积。步道高程、坡度及建筑高度待测。','The monastery reports 400 acres for the grounds. Ground elevations, grades and building heights await survey.','deer-park-habitat'),
    access:field('到访前按寺方访客页面查看入口及活动安排。','Use the monastery visitor page for current arrival and event arrangements.','deer-park-visit'),
    measurements:[{feature:'sanctuary-area',value:400,unit:'acre',type:'institution-reported',sourceId:'deer-park-habitat'}],
  },
  'DG-01':{
    position:position(29.5705,103.44044,'baoguo-map'),
    map:field('目录参考点取山麓报国寺；金顶、万年寺及整条步道另行定位。','The directory point identifies Baoguo Temple in the foothills. The summit, Wannian Temple and trail need separate registration.','baoguo-map'),
    terrain:field('发表的报国寺样线站列 530 米，采样表的经纬度为 103.44° E / 29.57° N。','The published Baoguo sampling station is listed at 530 m, 103.44° E / 29.57° N.','emei-wang-transects'),
    path:field('报国寺山麓、万年寺与金顶分片区导览；端点之间的实测路径待补。','Baoguo, Wannian and the summit are separate guide areas. A surveyed alignment between them is pending.','UNESCO-WHC-779-maps'),
    outline:field('山麓与金顶的门楼、台面只作场景示意。遗产地图可核对所在景区。','Gate and platform forms are schematic. The heritage map identifies the scenic area.','UNESCO-WHC-779-maps'),
    height:field('530 米为论文采样站高程。报国寺建筑、山门和金顶场景的竖向基准待核。','The 530 m figure belongs to the study station. Vertical control for the temple, gate and summit scenes is unverified.','emei-wang-transects'),
    access:field('遗产地图列出峨眉山景区。登山开放、山门入口及当日交通须另查景区公告。','The heritage register identifies the Mount Emei scenic area. Trail access, entrances and transport require current park guidance.','UNESCO-WHC-779-maps'),
    measurements:[{feature:'baoguo-transect-station-elevation',metres:530,type:'published-field-study',sourceId:'emei-wang-transects'}],
  },
};
