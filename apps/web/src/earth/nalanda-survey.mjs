import {campusPlanTies} from './nalanda-plan-registration.mjs';

export function surveyRegister(lang,source){
  const t=(zh,en)=>lang==='en'?en:zh;
  const link=(id,name)=>'<a href="'+source(id)+'" target="_blank" rel="noopener noreferrer">'+name+'</a>';
  const rows=[
    ['plan',t('原始测绘与分期','Original survey and building phase'),
      t('需带版本、比例、测绘日期、坐标系、水平和高程基准的原始平面与剖面。','Request versioned plans and sections with scale, survey date, coordinate system, horizontal and vertical datums.'),
      t('已登记标注总图及第五期台基的文献尺寸。原始测绘文件待取得。','The labelled site plan and documentary terrace dimensions are recorded. The original survey file is outstanding.')],
    ['accuracy',t('独立控制点与精度','Independent controls and accuracy'),
      t('需同一分期可辨的拟合点与另留的检核点，附点号、选点定义、单位及测量不确定度。目标容差须由测绘或资料负责人注明。','Request identifiable fit and withheld check points for the relevant phase, with IDs, point definitions, units and measurement uncertainty. The survey or data owner must specify the target tolerance.'),
      t('现有三点用于总图对齐。尚无独立的实测检核点、测量不确定度或获认可的米制容差。','Three diagram ties support orientation. Independent measured controls, uncertainty and an agreed metric tolerance are outstanding.')],
    ['rights',t('权利与使用范围','Rights and scope of use'),
      t('需权利人及许可凭据，注明测绘分析、衍生几何和图版在线展示各自可用范围。','Request the rights holder and licence record specifying survey analysis, derivative geometry and online display separately.'),
      t('现有记录仅使用外链及事实引用。原始测绘分析、复制与公开展示授权均待核。','Current use is limited to links and factual reference. Permission to analyse, reproduce or display the original survey remains unconfirmed.')],
    ['residuals',t('检核报告','Independent check report'),
      t('取得并核对授权数据后，按独立点报告东、北偏差、水平距离及均方根误差，保留数据版本、单位和选点定义。高度须另取高程检核点。','After checking the authorised data, report east and north residuals, horizontal distances and RMSE at withheld points, with the dataset version, units and point definitions. Elevation requires separate vertical controls.'),
      t('认证待验。独立残差尚无可报告数值。','Certification pending. No independent residuals are available.')],
  ];
  const tieList=Object.entries(campusPlanTies).map(([id,tie])=>({temple3:'T3',monastery9:'M9',temple14:'T14'}[id])+' ('+tie.pixel.join(', ')+')').join(' · ');
  return '<section id="campus-survey" tabindex="-1" data-survey-status="pending"><h2>'+t('原始测绘与控制点登记','Original survey and control register')+'</h2><p><strong>'+t('认证待验','Certification pending')+'</strong> · '+t('清单 EARTH-24.08 · 跟踪责任组：入口与导航（entrance_navigation）。','Checklist EARTH-24.08 · tracking owner: entrance and navigation (entrance_navigation).')+'</p>'+
    '<p>'+t('当前总图为 768 × 511 像素，原点在左上。用于仿射拟合的三个图面中心：','The current diagram is 768 × 511 pixels, with its origin at top left. Three diagram centres provide the affine fit: ')+tieList+t('。 ','. ')+t('三点拟合和指北箭头方向检查用于导览定位，独立精度仍需实测控制。','The three ties and north-arrow direction check support orientation. Independent accuracy requires surveyed controls.')+'</p>'+
    '<p>'+link('vmis-nalanda-labelled-plan',t('CA&A 标注总图','CA&A labelled plan'))+' · '+link('india-gupta-site-3',t('三号遗构第五期台基尺寸','Site 3 fifth-period terrace dimensions'))+'</p>'+
    '<details id="monastery-boundaries" data-footprint-status="unverified"><summary>'+t('十一座僧院的地理院界','Geographic outlines of the eleven monasteries')+'</summary><p>'+
    t('校园图上的标记指向各建筑档案。走访场景里的墙和院门使用局部坐标；十一座僧院目前均缺经核实、可复算的地理院界。','Campus markers lead to building records. Walls and gates in the walks use local coordinates. A reproducible geographic boundary remains unverified for each of the eleven monasteries.')+'</p><ul><li>'+
    link('isro-nalanda-atlas',t('ISRO/NRSC 图集，第 36–37 页','ISRO/NRSC atlas, pp. 36–37'))+' · '+
    t('图中能辨认建筑编号。带比例尺的线图署源 UNESCO，现有资料未给出可提取的单院地理坐标环和衍生许可。','The atlas identifies buildings. Its scaled line plan credits UNESCO; a licensed, extractable geographic ring for an individual monastery has yet to be verified.')+'</li><li>'+
    '<a href="https://whc.unesco.org/en/list/1502/maps/">'+t('世界遗产地 1502 地图','World Heritage property 1502 map')+'</a> · '+
    t('地图登记全遗址 23 公顷及缓冲区 57.88 公顷。单院门线与边界须另有依据。','The map registers the 23 ha property and its 57.88 ha buffer. Individual gate lines and boundaries need separate evidence.')+'</li></ul></details>'+
    rows.map(([id,title,need,progress])=>'<article data-survey-task="'+id+'"><h3>'+title+'</h3><p>'+need+'</p><p data-task-progress>'+progress+'</p></article>').join('')+'</section>';
}
