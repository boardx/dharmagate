const edition='https://github.com/cbeta-org/xml-p5/blob/8ebac86d00719479db5777dc6cd77ba111c3067a/T/T14/T14n0450.xml#L153-L155';

export function zulaiGuide(tr,readHref){
  const stops=[
    ['arrival',tr('科蒂亚 · 到达如来寺','Cotia · arriving at Zu Lai'),tr('寺方交通资料给出的地址是 Estrada Fernando Nobre, 1461。地图采用寺方导航目的地。个人和家庭可在开放时段自行参访，大团体预约条件见寺方导览。','The temple gives its address as Estrada Fernando Nobre, 1461. The map uses the destination in its directions. Individuals and families can visit independently during opening hours. See the temple’s guide for group arrangements.'),'zulai-directions'],
    ['hall',tr('大雄宝殿 · 礼仪与读经','Sala do Grande Herói · ceremonies and reading'),tr('寺方称仪式场所为 Sala do Grande Herói。请在入口保持安静，给正在礼佛的人留出空间。寺方的药师法会介绍列有诵《药师经》及供灯；可在此读第三大愿。','The temple calls its ceremony hall the Sala do Grande Herói. Keep the entrance quiet and leave space for worshippers. The temple’s Medicine Buddha programme describes recitation and lamp offerings. Read the third vow here.'),'zulai-conduct'],
    ['museum',tr('佛教艺术博物馆 · 团体导览','Museu de Arte Budista · guided visits'),tr('寺方导览把佛教艺术博物馆和仪式厅列为两个参观点。室内拍摄规则请查寺方说明。如需轮椅，访客服务资料列出的取还处在斋堂前。','The guided visit lists the Buddhist art museum and the ceremony hall as separate stops. Consult the temple’s rules on indoor photography. The visitor services page locates the wheelchair pick-up and return point in front of the refectory.'),'zulai-guide']
  ];
  const jump=([id,label])=>'<a href="#zulai-'+id+'">'+label+'</a>';
  return '<section id="zulai-visit" tabindex="-1"><h2>'+tr('科蒂亚如来寺参访观察','A visit to Zu Lai in Cotia')+'</h2><p>'+tr('按以下文字观察点阅读。入口测量、馆藏展件位置与无障碍连通路线仍待核实。','Explore the following text stops. Surveyed entrances, exhibit locations and accessible connections between buildings await verification.')+
    ' <a href="#source-zulai-map">'+tr('寺方导航目的地','Temple map destination')+'</a></p><ol>'+stops.map(stop=>'<li>'+jump(stop)+'</li>').join('')+'</ol>'+
    stops.map(([id,label,description,source],i)=>'<section><h3 id="zulai-'+id+'" tabindex="-1">'+label+'</h3><p>'+description+' <a href="#source-'+source+'">'+tr('查看寺方资料','View the temple source')+'</a></p>'+
      (id==='hall'?'<p><a href="#source-zulai-medicine">'+tr('寺方法会说明','Temple programme')+'</a> · <a data-zulai-read href="'+readHref+'">'+tr('读药师佛第三大愿','Read the Medicine Buddha’s third vow')+'</a></p>':'')+
      (id==='museum'?'<p><a href="#source-zulai-services">'+tr('访客服务与拍摄说明','Visitor services and photography')+'</a></p>':'')+'<p>'+
      (i+1<stops.length?jump(stops[i+1]):'<a href="#zulai-visit">'+tr('返回参访观察','Return to the visit')+'</a>')+'</p></section>').join('')+'</section>';
}

export function zulaiPassage(tr,back){
  return '<article><h2 id="zulai-reading" tabindex="-1">'+tr('药师佛第三大愿','The Medicine Buddha’s third vow')+'</h2><p>'+tr('玄奘译《药师琉璃光如来本愿功德经》','Xuanzang’s Chinese translation of the Medicine Buddha Sūtra')+
    ' · CBETA T14n0450 · 0405a15–0405a17</p><blockquote lang="zh-Hant">第三大願：願我來世得菩提時，以無量無邊智慧方便，令諸有情，皆得無盡所受用物，莫令眾生有所乏少。</blockquote><p>'+
    tr('这一愿关乎众生生活所需的资具。本站选用玄奘汉译对读寺方介绍的药师法会；现场诵念所用版本仍待核实。','The vow concerns the material necessities of living beings. This reading pairs Xuanzang’s Chinese text with the temple’s description of its ceremonies. The precise liturgical edition used on site awaits verification.')+
    '</p><p><a href="'+edition+'">'+tr('核对固定汉文底本','Check the pinned Chinese text')+'</a></p><a data-zulai-return href="'+back+'#zulai-hall">'+tr('返回大雄宝殿观察点','Return to the Great Hero Hall observation')+'</a></article>';
}
