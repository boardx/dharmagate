// Field-level receipts for the existing Emei cultural-place identifiers.
const townHistory = 'https://www.emeishan.gov.cn/emss/dqzl/2c7ebb23701f4a39be93f77c0.html';
const admissionNotice = 'https://news.bjd.com.cn/2026/01/02/11500354.shtml';

const planUrl = 'https://lcj.sc.gov.cn/scslyt/c1055/2023/6/14/c76aa9ea8ee64933aeebbfafa9cac2c2/files/峨眉山风景名胜区总体规划（2022-2035年）规划文本.pdf';
const plan = [planUrl,'四川省林业和草原局 · 总体规划送审稿，附表 1','Sichuan Forestry and Grassland Administration · draft plan submitted for review, appendix 1'];
const noticeSource = [admissionNotice,'京报网 · 峨眉山佛教协会公告（2026-01-02 刊载）','Beijing Daily · Mount Emei Buddhist Association notice, published 2 January 2026'];

function planned(english, row, kind, location, options={}){
  const identity=[`规划送审稿附表 1 第 ${row} 项列为${kind[0]}，位置为${location[0]}。`,
    `Entry ${row} in appendix 1 of the draft plan lists this as ${kind[1]} at ${location[1]}.`];
  return {english,names:[],identity,identitySource:plan,...options};
}
const gazetteer = 'https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/GA/GA045/GA045n0049.xml';
const culturalOverview = ['https://chiculture.org.hk/sc/china-five-thousand-years/3611','中国文化研究院 · 戴亚平《峨眉山的佛道文化》（2020）','Academy of Chinese Studies · Dai Yaping’s cultural overview of Mount Emei (2020)'];
const unresolvedRegistration = ['场所类型与登记记录待核。','The type of place and its registration status remain unknown.'];
const building=['宗教建筑','a religious building'];
const peak=['山峰','a mountain peak'];

function namedAdmission(zh,en){
  return {admission:[`峨眉山佛教协会公布，从 2026 年 1 月 1 日起免收寺院香花券，公告明确列有${zh}。`,
    `The Mount Emei Buddhist Association names ${en} in its temple admission fee waiver from 1 January 2026.`],admissionSource:noticeSource};
}

export const emeiPlaceRecords = {
  'EMEI-C23': planned("Woyun Hermitage", 46, building, ["金顶", "the Golden Summit"]),
  'EMEI-C24': planned("Taiziping", 60, building, ["金顶七里坡", "Qili Slope on the Golden Summit"]),
  'EMEI-C25': planned("Golden Summit", 115, peak, ["金顶", "the Golden Summit"],{guide:'huazang',
    admission:['2026 年 5 月 22 日的公告列出施工期间金顶片区限流与分时预约措施。实际余票及临时调整请查景区通知。',
      'The 22 May 2026 notice sets capacity controls and timed entry for the Golden Summit area during construction. Check the scenic area’s notices for changes and availability.'],
    admissionSource:['https://www.leshan.gov.cn/lsswszf/zzzqgsgg/808058894643269.html','乐山市政府载 · 金顶片区游览管理公告','Leshan municipal publication · Golden Summit visitor management notice'],
    registration:['金顶是山峰；华藏寺是该片区另列的建筑。','The Golden Summit is a peak. Huazang Temple is separately listed within the area.']}),
  'EMEI-C26': planned("Wanfo Peak", 109, peak, ["万佛顶", "Wanfo Peak"],{registration:['山峰；独立宗教场所登记不适用。','A mountain peak; separate religious-site registration is not applicable.']}),
  'EMEI-C19': planned("Xixiangchi", 49, building, ["钻天坡上", "Zuantian Slope"]),
  'EMEI-C20': planned("Huayan Ding", 57, building, ["华严顶", "Huayan Ding"]),
  'EMEI-C21': {
    english:'Leidongping',names:[],
    identity:['雷洞坪是高山区到访地点。景区管委会在此列有客运站与停车场，不能据此将整个地名登记为寺院。',
      'Leidongping is an arrival area on the upper mountain. The scenic area authority identifies a passenger station and car park here. The place name does not establish a temple identity.'],
    identitySource:['https://www.leshan.gov.cn/lsswszf/zzzqgsgg/781992631300165.html','峨眉山景区管委会 · 雷洞坪观光车预约公告','Mount Emei scenic area authority · Leidongping shuttle booking notice'],
    admission:['2026 年 5 月 14 日的施工公告将乘候车服务转至临时区域，并称旧站房施工期间不提供夜间停留服务。',
      'The 14 May 2026 construction notice moved boarding and waiting to a temporary area and suspended overnight use of the old station building during the works.'],
    admissionSource:['https://www.leshan.gov.cn/lsswszf/zzzqgsgg/805332675731525.html','乐山市政府载 · 雷洞坪车站封闭施工公告','Leshan municipal publication · Leidongping station works notice'],
    registration:['本记录为到访区域，独立宗教活动场所登记不适用。','This record identifies an arrival area; religious-site registration is not applicable.'],
  },
  'EMEI-C22': planned("Jieyin Hall", 64, building, ["金顶索道下站旁", "a site beside the lower Golden Summit cableway station"]),
  'EMEI-C13': {
    english:'Jiulong Dong',names:[],registration:unresolvedRegistration,
    nameAttestation:['戴亚平于 2020 年将“九龙洞”列于峨眉山中山区。','Dai Yaping’s 2020 account lists Jiulong Dong (九龙洞) in Mount Emei’s middle-elevation zone.'],
    historicalNote:['《峨眉山志》0156a11 分别记有九老洞与九龙坪。此条未记九龙洞。','The Mount Emei Gazetteer lists Jiulao Dong and Jiulong Ping separately at 0156a11. This passage does not name Jiulong Dong.'],
    historicalSource:[gazetteer+'#L2455','查看志书原行 0156a11','Read gazetteer line 0156a11'],
    identity:['原清单名为“九龙洞”。市政府发布的地质资料提及“九老洞”。两名是否同址、九龙洞的实体类型与位置均待核。',
      'The directory records Jiulong Dong (九龙洞). The municipal geological publication uses Jiulao Dong (九老洞). The identity, type and location of Jiulong Dong and any link between the names remain unverified.'],
    identitySource:['https://www.emeishan.gov.cn/emss/dqsj/202312/8cf82ec8b45d446bba45ea71bf4eca54/files/b7bd144e219d4edba531ff02c019fe3b.pdf','峨眉山市人民政府 · 峨眉山地层资料（所载为九老洞）','Emeishan municipal government · geological publication naming Jiulao Dong'],
  },
  'EMEI-C18': {
    english:'Changshengping',names:[],registration:unresolvedRegistration,
    nameAttestation:['戴亚平于 2020 年将“长生坪”列于峨眉山高山区。','Dai Yaping’s 2020 account lists Changshengping (长生坪) in Mount Emei’s high-elevation zone.'],
    historicalNote:['《峨眉山志》0156a07 记载长老坪与骆驼岭。此条未记长生坪。','The Mount Emei Gazetteer records Changlaoping and Luotuo Ridge at 0156a07. This passage does not name Changshengping.'],
    historicalSource:[gazetteer+'#L2451','查看志书原行 0156a07','Read gazetteer line 0156a07'],
    identity:['原清单名为“长生坪”。四川地方志资料另记“长老坪”。两者的同址关系未获确认，长生坪的实体类型和具体位置未知。',
      'The directory records Changshengping (长生坪). A Sichuan local gazetteer records Changlaoping (长老坪). Their relationship is unconfirmed, and the type and exact location of Changshengping remain unknown.'],
    identitySource:['https://www.scdfz.org.cn/Upload/main/ContentManage/Article/File/201701102024068397.pdf','四川省地方志 · 峨眉山史志资料（所载为长老坪）','Sichuan local gazetteer · historical account naming Changlaoping'],
  },
  'EMEI-C14': planned("Xianfeng Temple", 50, building, ["仙峰岩下", "the foot of Xianfeng Crag"]),
  'EMEI-C15': planned("Yuxian Temple", 54, building, ["九岭岗下", "the foot of Jiulinggang"]),
  'EMEI-C16': planned("Wannian Temple", 42, building, ["观心岭下", "the foot of Guanxin Ridge"],{...namedAdmission('万年寺','Wannian Temple'),guide:'wannian'}),
  'EMEI-C17': planned("Chu Hall", 58, building, ["骆驼岭上", "Luotuo Ridge"]),
  'EMEI-C08': planned("Qingyin Pavilion", 45, building, ["牛心岭下", "the foot of Niuxin Ridge"]),
  'EMEI-C09': planned("Bailong Cave", 56, building, ["金龙寺摊区上行", "a point uphill from the Jinlong Temple stalls"]),
  'EMEI-C10': planned("Niuxin Temple", 53, building, ["牛心岭上", "Niuxin Ridge"]),
  'EMEI-C11': planned("Hongchunping", 41, building, ["天池峰下", "the foot of Tianchi Peak"]),
  'EMEI-C12': planned("Tianchi Peak", 113, peak, ["洪椿坪赖子坡上", "a point above Laizi Slope at Hongchunping"],{registration:['山峰；独立宗教场所登记不适用。','A mountain peak; separate religious-site registration is not applicable.']}),
  'EMEI-C02': planned("Fuhu Temple", 44, building, ["伏虎岭下", "the foot of Fuhu Ridge"],namedAdmission('伏虎寺','Fuhu Temple')),
  'EMEI-C03': planned("Leiyin Temple", 47, building, ["解脱坡顶", "the top of Jietuo Slope"]),
  'EMEI-C04': planned("Chunyang Hall", 51, building, ["赤城山下", "the foot of Chicheng Mountain"]),
  'EMEI-C05': planned("Shenshui Pavilion", 48, building, ["皇帽峰下", "the foot of Huangmao Peak"]),
  'EMEI-C06': planned("Zhongfeng Temple", 52, building, ["白岩峰下", "the foot of Baiyan Peak"]),
  'EMEI-C07': planned("Guangfu Temple", 63, building, ["清音阁东南", "a site southeast of Qingyin Pavilion"]),
  'EMEI-C01': {
    english: 'Baoguo Temple',
    names: ['会宗堂','Huizong Tang'],
    identity: ['佛教寺院。峨眉山市政府刊载的地方志记载，其前身会宗堂在清代迁至现址，后改名报国寺。',
      'A Buddhist temple. The local gazetteer published by Emeishan City records that its predecessor, Huizong Tang, moved to the present site during the Qing dynasty and was later renamed Baoguo Temple.'],
    identitySource: [townHistory,'峨眉山市人民政府 ·《乐山乡镇简志》','Emeishan municipal government · local gazetteer'],
    admission: ['峨眉山佛教协会公告自 2026 年 1 月 1 日起免收寺院香花券，明确列有报国寺。',
      'The Mount Emei Buddhist Association’s notice names Baoguo Temple among the temples with free admission from 1 January 2026.'],
    admissionSource: [admissionNotice,'京报网 · 峨眉山佛教协会公告（2026-01-02 刊载）','Beijing Daily · Mount Emei Buddhist Association notice, published 2 January 2026'],
    guide: 'baoguo',
  },
};

export function renderEmeiPlaceRecord(item, en, link, escape){
  const record=emeiPlaceRecords[item.id];
  if(!record)return '';
  const tr=(zh,english)=>en?english:zh;
  const text=pair=>escape(pair[en?1:0]);
  const source=([href,zh,english])=>' <a href="'+escape(href)+'" rel="noreferrer">'+escape(tr(zh,english))+'</a>';
  const field=(name,value)=>'<dt>'+name+'</dt><dd>'+value+'</dd>';
  const guideLabels={
    baoguo:['阅读报国寺山麓文字导览','Read the Baoguo foothill text guide'],
    wannian:['阅读万年寺文字导览','Read the Wannian Temple text guide'],
    huazang:['阅读本片区华藏寺文字导览','Read the Huazang Temple guide for this area'],
  };
  const guide=record.guide;
  const digital=guide
    ? '<a href="'+link('/monastery/earth/sites/DG-01/guide/'+guide)+'">'+text(guideLabels[guide])+'</a> · '+
      tr('所在片区已有示意步行。此地点的测绘模型与实景素材许可未知。',
         'A schematic walk covers the area. A surveyed model of this site and permissions for site imagery are unknown.')
    : tr('本编号提供文化地点档案。独立步行入口、测绘模型和实景素材许可尚无记录。',
         'This ID has a cultural-place record. A dedicated walk, surveyed model and site imagery rights are unrecorded.');
  const access=record.admission ? text(record.admission)+source(record.admissionSource)+' ' : '';
  const status=record.registration || ['当前宗教活动场所登记证号待核。','Current religious-site registration number unknown.'];
  return (en?' · '+escape(record.english):'')+'<dl data-emei-record="'+item.id+'">'+
    field(tr('实体及旧名','Identity and former name'),text(record.identity)+source(record.identitySource)+
      (record.nameAttestation?' '+text(record.nameAttestation)+source(culturalOverview):'')+
      (record.historicalNote?' '+text(record.historicalNote)+source(record.historicalSource):'')+
      (record.names.length?'':' '+tr('旧名或其他同址名称未核实。','Former names or other names for the same site remain unverified.')))+
    field(tr('登记','Registration'),text(status))+
    field(tr('开放与通行','Admission and access'),access+
      tr('当日开放时段、临时关闭与现场通行情况未知。','Day-specific hours, temporary closures and on-site access are unknown.'))+
    field(tr('数字导览','Digital guide'),digital)+'</dl>';
}
