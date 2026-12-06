import {siteSources} from './site-evidence.mjs';

const plan='vmis-nalanda-labelled-plan', exhibition='vmis-asher-nalanda', dossier='unesco-nalanda-nomination', heritage='UNESCO-WHC-1502';
const fifth='india-gupta-site-3',guide='asi-guide-nalanda';
const parts={
  plan:['平面','Plan'],platform:['台基','Plinth and floor levels'],threshold:['门槛','Threshold'],
  facade:['立面','Elevation'],height:['高度','Height'],roof:['屋顶','Roof'],furniture:['家具','Furniture'],
};
const basis={
  recorded:['有文献依据，模型作简化','Documented feature, simplified in the model'],
  interpreted:['原创推演','Original interpretation'],absent:['未复原','Left unmodelled'],
};
const phase={
  unknown:['构件年代未确认。','The construction phase of this component is unconfirmed.'],
  fifth:['此处取三号遗构第五次扩建。','This view selects the fifth enlargement of Site 3.'],
  m9:['提名档案将 M9 的总体发掘层归于公元九世纪。具体门槛、过梁和模型细部仍未确定年代。','The dossier assigns the overall excavated M9 phase to the ninth century CE. The individual sill, lintel and model details remain undated.'],
  finish:['展览将该组灰泥像归入第五次重建，约公元七世纪上半叶。模型墙体本身未确定分期。','The exhibition assigns the stucco group to a fifth rebuilding in the first half of the seventh century CE. The modelled wall has no assigned phase.'],
};
const rights={
  external:['出处仅作链接和事实对照。项目未登记图像、平面或测绘数据的复制与改编授权。','Used for factual comparison and external linking. The project has no recorded clearance to copy or adapt the images, plan or survey data.'],
  authored:['展示采用本项目原创示意几何。尺寸服务于虚拟路线。','The display uses original project geometry dimensioned for the virtual route.'],
  empty:['本项未采用外部素材。','No external asset is used for this item.'],
};
function component(part,status,sources,uses,zh,en,dating='unknown'){
  return {part,status,sources,uses,note:[zh,en],dating};
}
export const nalandaComponents=[
  {id:'temple-3',name:['三号大塔','Temple 3'],items:[
    component('plan','recorded',[plan,dossier,fifth],['external','authored'],'营造平面依据第五次扩建台基东西、南北各 50 英尺。虚拟校园中以原大塔中心为锚，向东为 +x、向北为 −z。局部每场景单位折合 10 英尺。提名档案印刷页 22 的比例尺属于土丘内早期塔层。','The local plan uses the fifth enlargement’s terrace, 50 feet across in both directions. It is anchored at the existing tower centre in the virtual campus, with east along +x and north along −z. Ten feet equal one local scene unit. The scale bar on printed page 22 of the dossier belongs to earlier buried stupas.','fifth'),
    component('platform','recorded',[exhibition,dossier,fifth,guide],['external','authored'],'第五期台基高 20 英尺，四角设塔。提名档案图 04vi 供对照现存阶梯；图 07–10 区分叠建、第五与第六期阶梯、铺地及还愿塔。ASI 指南把三道北阶分别归入第五、六、七期。步道展示第五期的独立示意：由北向南经十级踏步抵达台顶，再沿原路下降。踏步数量、宽深与支路均按场景通行设定。','The fifth terrace rose 20 feet and had a tower at each corner. Dossier figure 04vi shows surviving steps. Figures 07–10 distinguish successive enlargements, fifth- and sixth-phase steps, pavement and votive stupas. The ASI guide assigns three north flights to phases five, six and seven. In the walk, approach the fifth-phase terrace from the north, ascend ten treads southward, then descend the same flight. The tread count, width, depth and approach path are authored for this walk.','fifth'),
    component('threshold','absent',[],['empty'],'从台顶沿原阶返回，无塔室入口。第五期台上主体的形制和门槛位置待考。','Leave the terrace by the same stair. The fifth-phase shrine interior and threshold are undocumented here and have no walkable entrance.'),
    component('facade','recorded',[exhibition,fifth],['external','authored'],'展览照片可对照三号遗构墙角的灰泥装饰。模型用四组砖色方形塔座与八面近圆鼓座表示角塔；收进、轮廓和色彩为原创示意，未复制纹饰。','The exhibition identifies stucco on Site 3 corners. Four square brick-coloured tower bodies with octagonal approximations of their cylindrical drums indicate the corner towers, with authored setbacks, profiles and colours.','finish'),
    component('height','recorded',[fifth],['external','authored'],'文献所记 20 英尺只约束第五期台基；模型台面高于基底 2 场景单位。角塔高度、层厚为示意。该来源未给出台基测量的不确定度。','The documented 20 feet controls the fifth-phase terrace height, two scene units above its base. Corner tower heights and course thicknesses are schematic. The source gives no measurement uncertainty for the terrace.','fifth'),
    component('roof','absent',[fifth],['external','empty'],'第五期台上主体已佚。台心留空，不推定中央塔身、顶祠或屋顶形制。','The fifth-phase superstructure above the terrace is lost. The centre is left open; the central shrine and its roof are omitted.','fifth'),
    component('furniture','absent',[],['empty'],'当前路线未陈设塔内家具。要展示具体器物，仍需能定位到三号遗构的出土记录。','The walk includes no furnishings for the monument. Identifying an object here would require a find record tied to Site 3.'),
  ]},
  {id:'m9',name:['M9 僧院','Monastery 9'],items:[
    component('plan','recorded',[plan,dossier],['external','authored'],'标注平面给出东侧僧院列中的 M9 及院落轮廓。提名档案第 2 章印刷页 48–49 的 Site no. 09 记载西侧入口及环绕四方庭院的连续回廊。步行模型选取庭院、回廊和一间示例僧房。具体房间用于讲学或辩经的证据待补。','The plan identifies M9 in the eastern monastery row and shows its courtyard footprint. Site no. 09 on printed pages 48–49 of dossier chapter 2 records a west entrance and a continuous gallery around the quadrangular courtyard. The walk selects a courtyard, gallery and example cell. Teaching or debate in this particular room remains unverified.','m9'),
    component('platform','interpreted',[exhibition],['external','authored'],'展览所示僧院台基照片的图注指向 M8。M9 庭院地面、回廊前两级踏步和僧房地面的标高均按连续步行需要设定。','The exhibition caption identifies the photographed monastery plinth as M8. The M9 courtyard, two approach treads and cell floor have levels set for the virtual walk.'),
    component('threshold','interpreted',[dossier],['external','authored'],'提名档案第 2 章印刷页 48–49 记载僧房房门。西侧院门和示例僧房门洞提供通路。僧房门槛高度和门洞净宽依据角色通行设置。北廊相邻的两处封闭门面、双横木和示例僧房的浅色门框为虚拟参访边界标识。','Printed pages 48–49 of dossier chapter 2 record cell doorways. The west courtyard gate and example cell doorway provide a passage. The sill height and clear width of the cell door are set for the walking avatar. Two closed fronts with double rails along the north gallery and pale jambs at the open sample cell mark the boundaries of the virtual visit.','m9'),
    component('facade','interpreted',[plan,dossier],['external','authored'],'平面可供核对院落位置。提名档案第 2 章印刷页 48–49 记载过梁经过后期修缮。模型的墙面、门楣和廊柱为原创示意；重建立面仍需 M9 专门的图版或测绘。','The plan locates the courtyard. Printed pages 48–49 of dossier chapter 2 record later repairs to lintels. Walls, lintel and gallery posts are authored forms. A reconstructed elevation would require plates or measurements identified as M9.','m9'),
    component('height','interpreted',[],['authored'],'院墙高度、柱高和门楣净空来自场景构件，供视线和碰撞计算使用。M9 古建筑的对应尺寸待核。','Wall heights, column heights and lintel clearance come from the scene geometry used for viewing and collision. Corresponding historical dimensions remain unverified.'),
    component('roof','interpreted',[],['authored'],'模型以廊柱、横梁和顶板遮蔽北侧回廊；相邻僧房另设较低的顶板，中央庭院露天。屋顶结构、材料、坡度和完整范围待考。','Posts, a beam and an overhead slab shelter the north gallery in the model. A separate lower ceiling encloses the adjoining cell. The central courtyard is open to the sky. The roof structure, material, pitch and full extent remain undetermined.'),
    component('furniture','interpreted',[dossier,heritage],['external','authored'],'提名档案第 2 章印刷页 48–49 记载 M9 的西门、方院和回廊。遗产说明记述那烂陀整体的教学传统。院内东南侧的矮台、面西的讲席和西侧两张听席用于演示师生相对位置。其形制、材质和摆放位置皆由项目设定，具体院落是否用于讲学、辩经尚待考证。示例僧房内低矮方块用途未定。','Dossier chapter 2, printed pages 48–49, documents M9’s west entrance, quadrangular court and galleries. The heritage description records teaching at Nalanda as a whole. A low dais in the southeast, a west-facing teaching seat and two listeners’ mats to the west illustrate a possible arrangement. Their forms, materials and positions are authored. Teaching and debate in this specific court remain unverified. The low block inside the example cell has an unspecified purpose.'),
  ]},
  {id:'temple-14',name:['十四号佛殿','Temple 14'],items:[
    component('plan','recorded',[plan,'isro-nalanda-atlas'],['external','authored'],
      'CA&A 标注总图在西北标出十四号佛殿。模型用它对齐寺殿方位；观察点设在东侧主路上。从此处远观台基。沿该图向南回看，T13、T12 依次位于西侧。步道上的两处低轮廓依总图中心定位，其高度、宽度和上部形制为示意。',
      'The CA&A plan labels Temple 14 in the northwest. The model uses this landmark to align the temple. The observation point is on the main path to its east, looking across at the terrace. Looking south, T13 then T12 lie to the west. Their two low outlines use the plan centres, with interpreted heights, widths and upper forms.'),
    component('facade','interpreted',[],['authored'],
      '三层方形体块用于辨认北端地标。各层轮廓、收进与高度均为场景示意，暂无对应测绘或分期依据。此停点只供外观观察。',
      'Three stepped rectangular masses mark the northern landmark. Their profiles, setbacks and heights are schematic. The register has no measured elevations or construction phase for them. This is an exterior observation stop.')
  ]},
  {id:'m5-east',name:['M5 东墙通路','M5 east-wall approach'],items:[
    component('plan','recorded',['asi-nalanda-east-approach'],['external','authored'],
      '1929–30 年发掘年报印刷页 137 记载，为连接新路，在 M5 东墙与 M1 北墙交会处辟口。步行观察点靠近这一相邻关系的示意位置。',
      'Printed page 137 of the 1929–30 excavation report locates an opening for the new approach road where the M5 east wall meets the M1 north wall. The observation point stands beside a model of this relationship.'),
    component('threshold','interpreted',[],['authored'],
      '两处低墙端头标记发掘通路。缺口坐标、净宽、墙高及步道路面由数字步行确定；古代院门位置待考。',
      'Two low wall ends mark the excavators’ approach. Its model coordinates, clearance, wall height and walking surface are interpreted. The position of the ancient monastery gate remains uncertain.')
  ]},
  {id:'east-t2',name:['二号寺殿外部','Temple 2 exterior'],items:[
    component('plan','recorded',[plan,'isro-nalanda-atlas'],['external','authored'],
      '图集及标注总图标出 T2。参访者站在横向步道的观察范围内，面向寺殿标记。站位与建筑中心分别登记。',
      'The atlas and labelled plan locate T2. The visitor observes the temple marker from the cross-path. The observer area and the building centre are separate.'),
    component('facade','interpreted',[],['authored'],
      '低矮矩形标记外部方位。场景中的长宽、高度和色彩用于识别，现场立面及内部空间待核。',
      'The low rectangular marker indicates the exterior location. Its dimensions, height and colour aid recognition. The elevation and interior remain unverified.')
  ]},
  {id:'east-sarai',name:['萨赖祠丘外部','Sarai shrine mound exterior'],items:[
    component('plan','recorded',[dossier,'isro-nalanda-atlas'],['external','authored'],
      '提名档案图 05 标作 Shrine Mound，图集采用 Sarai Temple。此观察点在横向步道东端，祠丘标记位于步道一侧。',
      'Figure 05 in the nomination labels the Shrine Mound. The atlas uses Sarai Temple. This observation point lies at the east end of the cross-path, with the mound marker beside it.'),
    component('facade','interpreted',[],['authored'],
      '土色低体块是定位标记。长宽、起伏与步道路面均为示意，历史高度与可入室空间未复原。',
      'A low earth-coloured mass marks the location. Its extent, relief and path surface are interpreted. The historical height and interior have not been reconstructed.')
  ]},
];

export function componentGroupForStop(id){
  if(nalandaComponents.some(group=>group.id===id))return id;
  if(['m9-court','gallery','cell','m9-north-cell'].includes(id))return 'm9';
}
export function renderComponentEvidence(lang,stops,returnNote){
  const n=lang==='en'?1:0,t=(zh,en)=>n?en:zh;
  const sources=siteSources['DG-28'];
  const source=id=>sources.find(s=>s.id===id);
  const sourceLink=id=>'<a data-component-source="'+id+'" href="'+source(id).href+'" target="_blank" rel="noopener noreferrer">'+source(id).institution+' · '+source(id).title+'</a>';
  function stopLinks(group){
    if(returnNote && componentGroupForStop(returnNote.stop.id)===group.id){
      const stop=returnNote.stop;
      const fieldSource=stop.source?'<p>'+stop.note[n]+' <a href="'+stop.source.url+'" rel="noopener noreferrer" target="_blank">'+stop.source.label[n]+'</a></p>':'';
      return fieldSource+'<a data-component-return href="'+returnNote.href+'">'+t('返回观察资料','Return to observation notes')+' · '+returnNote.stop.name[n]+'</a>';
    }
    return stops.filter(stop=>componentGroupForStop(stop.id)===group.id).map(stop=>
      '<a href="#stop-'+stop.id+'">'+t('路线观察点','Route stop')+' · '+stop.name[n]+'</a>').join(' · ');
  }
  const sections=nalandaComponents.map(group=>'<section id="components-'+group.id+'"><h3>'+group.name[n]+'</h3>'+
    group.items.map(row=>'<article id="component-'+group.id+'-'+row.part+'" data-component="'+row.part+'"><h4>'+parts[row.part][n]+'</h4><p><strong>'+basis[row.status][n]+'</strong> · '+row.note[n]+'</p><p>'+
      phase[row.dating][n]+'</p><p>'+row.uses.map(key=>rights[key][n]).join(' ')+'</p>'+
      row.sources.map(sourceLink).join(' · ')+'</article>').join('')+
    stopLinks(group)+'</section>').join('');
  return '<section id="components"><h2>'+t('构件依据与素材使用','Component evidence and material use')+'</h2><p>'+
    t('联合国教科文组织把遗址整体的年代范围记为公元前 3 世纪至公元 13 世纪。具体台基、门槛或屋顶的分期须另有证据。遗产说明文字标注 CC BY-SA 3.0 IGO；图版、照片及三维几何须分别核查。',
      'UNESCO dates the site as a whole from the third century BCE to the thirteenth century CE. Individual plinths, thresholds and roofs require their own dating evidence. The heritage description carries CC BY-SA 3.0 IGO. Plans, photographs and 3D geometry require separate rights checks.')+' '+sourceLink(heritage)+' · <a href="https://whc.unesco.org/en/licenses/6" target="_blank" rel="noopener noreferrer">'+t('遗产中心许可条目','World Heritage Centre licence entry')+'</a></p><p>'+
    t('标注总平面由 CA&A 展览引自《Situating the Great Monastery》。展览以 Frederick Asher 的遗址摄影为主要图像依据。可打开各项原始出处对照。','The CA&A exhibition credits the labelled plan to the book Situating the Great Monastery and draws on Frederick Asher’s site photographs. The links below open the source records.')+'</p><p id="campus-materials">'+
    t('砖面、灰缝、石铺和木纹由项目按场景单位原创生成。砖面长约 0.28 单位、层高 0.08 单位，灰缝总宽约 0.01 单位；石板分格为 0.72 × 0.48 单位。木纹沿柱、梁长向铺设。色彩、尺寸和材种用于辨读路线，对应古建筑材料与尺寸仍待考证。纹理未取自摄影或扫描。',
      'The project generated the brick, mortar, stone paving and wood grain in scene units. Brick courses are 0.08 units high and 0.28 units long, with joints about 0.01 units wide. Stone slabs are divided into 0.72 × 0.48 units. Grain follows the length of posts and beams. The colours, dimensions and material assignments aid route reading. Historical materials and dimensions remain unverified. These surfaces use no photographs or scans.')+'</p>'+sections+'</section>';
}
