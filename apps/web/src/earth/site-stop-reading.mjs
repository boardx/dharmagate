const songgwang=[
  {line:'0848c06',zh:'从溪岸望向雨花阁桥亭。文化遗产导览说明了跨溪的位置与参访方向；模型中的溪宽、桥栏和岸坡为原创示意。',en:'Look from the stream bank toward the Uhwagak bridge pavilion. The heritage guide identifies this crossing and the direction of approach. Stream width, railings and bank slopes are modelled interpretations.'},
  {line:'0848c08',zh:'穿过天王门，经过钟阁，到大雄宝殿前庭。此段止于殿外；堂内与僧院的实际通行请查寺院安排。',en:'Pass Cheonwangmun Gate and the bell pavilion to reach the forecourt of Daeungbojeon. The walk ends outside the hall. Check with the temple about entry to halls and monastic areas.'}
];

const tongdosa=[
  {line:'0848c07',zh:'从山门进入下院，沿三级石阶向第二座门行进。门楼间距与台阶尺寸为数字路线设计。寺址与参访背景可查寺院资料。',en:'Walk through the first gate into the lower court and up three steps toward the second gate. Gate spacing and step dimensions belong to this digital route. The temple provides the site background.'},
  {line:'0848c09',zh:'从大雄殿侧方望向金刚戒坛与钟形舍利塔，在围栏外停步。韩国国家遗产厅记录大雄殿与戒坛的关系；实地礼拜与通行请依寺方安排。',en:'From beside Daeungjeon Hall, look toward the Diamond Ordination Platform and bell-shaped reliquary. Stop outside the rail. The Korea Heritage Service identifies the hall and platform together. Follow temple directions for worship and access.'}
];

const sites={
  'DG-30':{marker:'tushita',stops:[
    {line:'0848c06',zh:'兜率中心位于 Dharamkot 村旁的森林山坡。循赭色标牌上行，回程可看标牌背面的蓝色。443 米是数字步道的模型长度。',en:'The centre sits on a wooded slope near Dharamkot village. Follow the ochre markers uphill and their blue reverse faces downhill. The digital trail measures 443 model metres.'},
    {line:'0848c08',zh:'在长凳与公告栏旁停步。此平台为原创示意。中心的课程档案记有藏传大乘背景下的《心经》研习；本站在此选读玄奘汉译，课程采用的具体版本另待核对。',en:'Pause beside the bench and noticeboard on this interpreted terrace. The centre documents Heart Sutra study in a Tibetan Mahayana setting. The digital guide offers Xuanzang’s Chinese version for comparison; the course edition is unverified.'}],
    sources:[['tushita-travel','中心位置与交通','Centre location and travel'],['tushita-heart-course','中心往期《心经》课程记录','Centre’s archived Heart Sutra course']]},
  'DG-57':{marker:'songgwang',stops:songgwang,sources:[
    ['kheritage-songgwangsa','韩国文化遗产机构参访导览','Korea Heritage Agency route guide'],
    ['kheritage-songgwangsa','韩国文化遗产机构参访导览','Korea Heritage Agency route guide']]},
  'DG-59':{marker:'tongdosa',stops:tongdosa,sources:[
    ['tongdosa-official','通度寺介绍','Tongdosa Temple'],
    ['tongdosa-reliquary','韩国国家遗产厅 · 大雄殿与戒坛','Korea Heritage Service · hall and platform']]}
};

export function siteStopReading(id,area,lang,index){
  const site=sites[id],stop=site?.stops[index];
  if(area!=='intro-walk'||!stop)return '';
  const [source,zhLabel,enLabel]=site.sources[index],en=lang==='en';
  const title=en?'Related reading in Chinese · Heart Sutra':'延伸阅读 · 玄奘译《般若波罗蜜多心经》';
  const hint=en?'DharmaGate selected this passage. Close the reading tab to resume at this stop.':'本段由本站选作延伸阅读。关闭阅读标签页即可回到此停点。';
  return '<aside data-'+site.marker+'-reading><p>'+(en?stop.en:stop.zh)+' <a href="#source-'+source+'">'+(en?enLabel:zhLabel)+'</a></p><p><a target="_blank" rel="noopener" href="/canon/zh?unit=T08n0251&amp;page=1#T08n0251%3A'+stop.line+'">'+title+' · CBETA '+stop.line+(en?' (new tab)':'（新标签页）')+'</a></p><p>'+hint+'</p></aside>';
}
