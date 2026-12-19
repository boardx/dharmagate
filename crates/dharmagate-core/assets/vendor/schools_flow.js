// Interactive ReactFlow-style Buddhist Schools & Lineage Flow Visualization (18 Major Traditions)
window.DG_SCHOOLS_LINEAGE = {
  groups: [
    { id: 'all', label: '全部法脉 (18)' },
    { id: 'root', label: '根本与南传' },
    { id: 'india', label: '印度大乘' },
    { id: 'han', label: '汉传八宗' },
    { id: 'tibetan', label: '藏传金刚乘' },
    { id: 'eastasia', label: '东亚传播' },
  ],
  nodes: [
    {
      id: 'early', group: 'root', name: '根本佛教 · 佛陀教法', era: '前 5 世纪 · 古印度',
      region: '古印度（迦毗罗卫 / 鹿野苑 / 灵鹫山）', founder: '释迦牟尼佛',
      color: '#f6c86e', x: 60, y: 270, sutraId: 'T02n0099', sutraName: '杂阿含经',
      teachings: '四圣谛、八正道、缘起法、三法印（诸行无常、诸法无我、涅槃寂静）。',
      practice: '戒定慧三学并重，以安般念与四念处观照身心无常，断除贪嗔痴烦恼。',
      summary: '一切佛教宗派的共同源头。释迦牟尼佛于菩提伽耶正觉缘起中道，于鹿野苑初转法轮，开启贯穿两千五百年的人类觉悟传统。',
    },
    {
      id: 'theravada', group: 'root', name: '南传上座部佛教', era: '前 3 世纪起 · 斯里兰卡/东南亚',
      region: '斯里兰卡 · 泰国 · 缅甸 · 柬埔寨', founder: '摩哂陀长老 / 觉音论师',
      color: '#7ef0b8', x: 320, y: 70, sutraId: 'T01n0001', sutraName: '长阿含经',
      teachings: '恪守巴利三藏（经律论），以阿毗达磨精密剖析心所，修习七清净与十六观智。',
      practice: '止观双运（奢摩他与毗婆舍那内观），重视严格比丘戒律与森林头陀行。',
      summary: '完整保存早期巴利语三藏与僧团托钵传统的南传法脉，当代以泰国森林传统（阿姜查）与缅甸内观禅修享誉全球。',
    },
    {
      id: 'forest', group: 'root', name: '泰国森林禅修传统', era: '19–21 世纪 · 泰国东北',
      region: '泰国乌汶 / 全球国际森林寺', founder: '阿姜曼 · 阿姜查',
      color: '#5eead4', x: 610, y: 70, sutraId: 'T02n0099', sutraName: '杂阿含经',
      teachings: '以极度简朴贴近日常的语言诠释无常与放下，「放下一点，得到一点平静」。',
      practice: '丛林独处、行禅与呼吸观照，把洗钵扫地皆化为观心道场。',
      summary: '复兴上座部实修精神的当代典范，将巴利经教化为鲜活直指人心的现代禅修智慧。',
    },
    {
      id: 'madhyamaka', group: 'india', name: '中观学派（空宗）', era: '约 2 世纪 · 古印度',
      region: '南印度 / 那烂陀寺', founder: '龙树菩萨 · 提婆菩萨',
      color: '#f59e0b', x: 320, y: 230, sutraId: 'T30n1564', sutraName: '中论',
      teachings: '缘起性空、八不中道、真俗二谛圆融，破除「实有」与「断灭」二边邪见。',
      practice: '以般若空观照见万法如幻，于世俗谛中严谨持戒行菩萨道。',
      summary: '大乘佛法的哲学基石，被汉传与藏传各宗尊为「八宗共祖」，直接奠定三论、天台、禅宗与格鲁派的中道正见。',
    },
    {
      id: 'yogacara', group: 'india', name: '瑜伽行派（唯识宗）', era: '约 4 世纪 · 古印度',
      region: '北印度 / 那烂陀寺', founder: '无著菩萨 · 世亲菩萨',
      color: '#fb923c', x: 320, y: 390, sutraId: 'T31n1586', sutraName: '唯识三十颂',
      teachings: '三界唯心、万法唯识、八识（阿赖耶识）缘起与三性三无性、转识成智。',
      practice: '以五重唯识观深度觉察潜意识种子习气，由染转净、圆满四智菩提。',
      summary: '以极严密的佛教心理学与认识论剖析心识运作，启发玄奘大师西行求法并形成汉传法相唯识宗。',
    },
    {
      id: 'sanlun', group: 'han', name: '汉传三论宗', era: '5–7 世纪 · 长安/江南',
      region: '中国长安草堂寺 / 栖霞山', founder: '鸠摩罗什 · 嘉祥吉藏',
      color: '#facc15', x: 610, y: 175, sutraId: 'T30n1564', sutraName: '中论',
      teachings: '依《中论》《百论》《十二门论》立「破邪显正」「二谛中道」。',
      practice: '以无所得正观涤除执着，回归清净无住的般若实相。',
      summary: '印度中观学在汉地的直接继承者，塑造了汉传佛教早期般若空观的思想高度。',
    },
    {
      id: 'tiantai', group: 'han', name: '天台宗（法华宗）', era: '6 世纪 · 浙江天台山',
      region: '中国天台山国清寺', founder: '智顗大师（智者大师）',
      color: '#fcd34d', x: 610, y: 275, sutraId: 'T09n0262', sutraName: '妙法莲华经',
      teachings: '五时八教判教体系、一念三千、空假中圆融三谛、性具实相。',
      practice: '《摩诃止观》二十五方便与十乘观法，止观并重、教观双美。',
      summary: '中国第一个独立创立的佛教宗派，融汇印度中观与《法华经》圆教精神，后传入日本成为日本天台宗源头。',
    },
    {
      id: 'chan', group: 'han', name: '中国禅宗', era: '6–9 世纪 · 嵩山/曹溪',
      region: '嵩山少林寺 / 曹溪南华寺', founder: '菩提达摩 · 六祖惠能',
      color: '#34d399', x: 610, y: 380, sutraId: 'T48n2008', sutraName: '六祖坛经',
      teachings: '直指人心、见性成佛；佛法在世间，不离世间觉；搬柴运水无非妙道。',
      practice: '坐禅参话头、默照禅与日常农禅（「一日不作，一日不食」）。',
      summary: '汉传佛教最具生命力与文化影响力的宗派，唐宋演化出「一花开五叶」（临济、曹洞、沩仰、法眼、云门），深刻影响东亚美学与哲学。',
    },
    {
      id: 'faxiang', group: 'han', name: '法相唯识宗（慈恩宗）', era: '7 世纪 · 盛唐长安',
      region: '长安大慈恩寺', founder: '玄奘大师 · 窥基大师',
      color: '#fdba74', x: 610, y: 485, sutraId: 'T31n1585', sutraName: '成唯识论',
      teachings: '五位百法、八识四分、种子熏习与转依成佛，逻辑因明严密精准。',
      practice: '闻思教理与五重唯识观并进，于起心动念处照见识变如幻。',
      summary: '玄奘大师自那烂陀带回的盛唐佛学高峰，为当代佛学研究与心理认知对话提供最严谨的理论框架。',
    },
    {
      id: 'huayan', group: 'han', name: '华严宗（贤首宗）', era: '7 世纪 · 终南山/长安',
      region: '终南山至相寺 / 华严寺', founder: '杜顺 · 智俨 · 法藏',
      color: '#fbbf24', x: 610, y: 585, sutraId: 'T10n0279', sutraName: '大方广佛华严经',
      teachings: '法界缘起、四法界（事/理/理事无碍/事事无碍）、因陀罗网重重无尽。',
      practice: '修法界三观与普贤十大愿王，在万物互联中生起无尽大悲愿力。',
      summary: '代表汉传佛教哲学的宏阔圆融顶峰，「一即一切、一切即一」的因陀罗网世界观极具现代系统论与生态智慧。',
    },
    {
      id: 'pureland', group: 'han', name: '净土宗', era: '4–20 世纪 · 庐山/长安/苏州',
      region: '庐山东林寺 / 苏州灵岩山', founder: '慧远 · 善导 · 永明 · 印光',
      color: '#f472b6', x: 610, y: 685, sutraId: 'T12n0366', sutraName: '佛说阿弥陀经',
      teachings: '信、愿、行三资粮，自力与佛力感应道交，带业往生极乐净土。',
      practice: '执持阿弥陀佛名号，都摄六根、净念相继，兼修敦伦尽分与慈悲回向。',
      summary: '三根普被、利钝全收的汉传最普及法门，宋明以来与禅宗深度融合（「禅净双修」），泽被无数在家行者。',
    },
    {
      id: 'vinaya', group: 'han', name: '南山律宗', era: '7 世纪 / 近代复兴',
      region: '终南山净业寺 / 杭州/泉州', founder: '道宣律师 · 弘一大师',
      color: '#a3e635', x: 320, y: 585, sutraId: 'T22n1428', sutraName: '四分律',
      teachings: '以戒为师、止持与作持并重，由守戒生定、由定发慧的清净根基。',
      practice: '严谨奉持五戒、八关斋戒与菩萨戒，于行住坐卧威仪中守护正念。',
      summary: '唐代道宣律师依《四分律》以大乘教理判释戒律，近代经弘一大师以身作则重兴，为一切宗派共尊的根本。',
    },
    {
      id: 'linji_caodong', group: 'eastasia', name: '临济宗 & 曹洞宗（含日本禅）', era: '9–13 世纪 · 江西/日本永平寺',
      region: '中国 / 日本京都 / 福井永平寺', founder: '临济义玄 · 洞山良价 · 道元禅师',
      color: '#2dd4bf', x: 920, y: 325, sutraId: 'T08n0235', sutraName: '金刚般若波罗蜜经',
      teachings: '临济宗机锋峻烈、参话头破疑情；曹洞宗回互五位、只管打坐、修证一如。',
      practice: '禅堂跑香静坐、默照止观与茶道/枯山水美学融入日常。',
      summary: '禅宗五家中最繁盛的两大法脉，向东传播至日本与韩国，成就京都枯山水、茶禅一味与当代全球正念禅修。',
    },
    {
      id: 'plum_village', group: 'eastasia', name: '入世佛教 · 梅村正念传统', era: '20–21 世纪 · 越南/法国梅村',
      region: '法国波尔多梅村 / 全球正念社区', founder: '一行禅师',
      color: '#4ade80', x: 920, y: 435, sutraId: 'T01n0026', sutraName: '中阿含经·念处经',
      teachings: '「当下即是净土」、相即（Interbeing）、将古老禅宗转化为当代和平与正念生活。',
      practice: '呼吸钟声、行禅、正念进食、深度倾听与爱语共修。',
      summary: '源自越南临济禅法脉，成功搭建东方佛法与当代心理学、和平行动之间的桥梁。',
    },
    {
      id: 'shingon', group: 'eastasia', name: '唐密 · 日本真言宗（东密）', era: '8–9 世纪 · 长安青龙寺/高野山',
      region: '中国长安 → 日本高野山金刚峰寺', founder: '惠果阿阇梨 · 空海大师',
      color: '#c084fc', x: 920, y: 545, sutraId: 'T18n0848', sutraName: '大日经',
      teachings: '六大缘起、三密相应（身印/口咒/意观）、阿字本不生、即身成佛。',
      practice: '阿字观静坐、真言持诵与胎藏界/金刚界曼荼罗观修。',
      summary: '盛唐密教正脉由空海大师完整东传日本高野山，保留了最完备的唐代仪轨、梵呗声明与密教艺术。',
    },
    {
      id: 'nyingma', group: 'tibetan', name: '藏传宁玛派（红教）', era: '8 世纪 · 西藏桑耶寺',
      region: '西藏山南 / 青藏高原', founder: '莲花生大士 · 寂护大师',
      color: '#f87171', x: 320, y: 710, sutraId: 'T08n0251', sutraName: '般若波罗蜜多心经',
      teachings: '九乘次第判教、大圆满（阿底瑜伽）直指本初清净觉性。',
      practice: '四加行筑基、生起与圆满次第，安住自然明空觉性。',
      summary: '藏传佛教最古老的宗派，融合印度那烂陀中观论理与莲师密续传承。',
    },
    {
      id: 'kagyu', group: 'tibetan', name: '藏传噶举派（白教）', era: '11 世纪 · 西藏/喜马拉雅',
      region: '西藏 / 不丹 / 喜马拉雅', founder: '马尔巴 · 米拉日巴 · 冈波巴',
      color: '#fb7185', x: 610, y: 790, sutraId: 'T08n0251', sutraName: '般若波罗蜜多心经',
      teachings: '大手印（Mahamudra）直观心性、口耳实修传承与那洛六法。',
      practice: '以精进闭关与道歌证悟著称，重视实修体证与菩提心。',
      summary: '以米拉日巴尊者苦行证道与《道歌》闻名，融合噶当派菩提道次第与大手印实修。',
    },
    {
      id: 'gelug', group: 'tibetan', name: '藏传格鲁派（黄教）', era: '15 世纪 · 拉萨甘丹寺',
      region: '拉萨三大寺 / 青海塔尔寺', founder: '宗喀巴大师',
      color: '#38bdf8', x: 920, y: 710, sutraId: 'T30n1564', sutraName: '中论',
      teachings: '《菩提道次第广论》三士道次第、中观应成派正见、先显后密、严持戒律。',
      practice: '系统闻思五部大论辩经、依止戒定慧次第修习止观与慈悲观。',
      summary: '宗喀巴大师整顿戒律与显密教法所创，以严谨的闻思次第与学院辩经体系成为藏传佛教影响最广的宗派。',
    },
    {
      id: 'sakya', group: 'tibetan', name: '藏传萨迦派（花教）', era: '11 世纪 · 西藏萨迦寺',
      region: '日喀则萨迦 / 喜马拉雅', founder: '昆·贡却杰波 · 萨迦五祖',
      color: '#e879f9', x: 320, y: 810, sutraId: 'T08n0251', sutraName: '般若波罗蜜多心经',
      teachings: '道果法（Lamdre）显密圆融、三现分与三续分、因明逻辑与深广论典校译。',
      practice: '以灰红白三色条纹堡垒式萨迦寺为空间标志，兼修道果禅观与经典辩论。',
      summary: '以萨迦寺 12 英尺内倾厚墙与灰（金刚手）红（文殊）白（观音）三色条纹闻名，曾统筹元代藏区政教与大藏经译校。',
    },
    {
      id: 'jodo_shinshu', group: 'eastasia', name: '日本净土真宗（本愿寺派）', era: '13 世纪 · 日本京都',
      region: '日本京都本愿寺 / 全球真宗道场', founder: '亲鸾圣人',
      color: '#f472b6', x: 920, y: 635, sutraId: 'T12n0360', sutraName: '佛说无量寿经',
      teachings: '绝对他力本愿、信心正因、恶人正机，破除圣俗隔离令在家众直蒙弥陀摄受。',
      practice: '以御影堂与阿弥陀堂双堂制空间承托大众闻法称名，念佛即报恩谢德。',
      summary: '亲鸾圣人承法然上人净土法门而彻底平民化，将净土信仰融入日常居家生活与当代社会关怀。',
    },
    {
      id: 'grotto_mahayana', group: 'han', name: '丝路与北朝石窟大乘传统', era: '4–13 世纪 · 敦煌/云冈/大足',
      region: '敦煌莫高窟 / 洛阳永宁寺 / 重庆大足', founder: '乐僔 · 昙曜 · 赵智凤',
      color: '#f59e0b', x: 320, y: 485, sutraId: 'T09n0262', sutraName: '妙法莲华经',
      teachings: '以岩体热惰性与中心塔柱窟（Chaitya）、摩崖造像及北魏「前塔后殿」中轴院落具象化法界庄严。',
      practice: '绕塔柱右绕礼拜、观像念佛与大悲悲愿行，将经变画与雕塑化为立体「境教」。',
      summary: '串联古印度阿旃陀、丝路敦煌莫高窟、北魏洛阳永宁寺与巴蜀大足石窟的千年空间演进实证。',
    },
    {
      id: 'humanistic', group: 'eastasia', name: '当代人间佛教与生态禅院', era: '20–21 世纪 · 台湾/全球',
      region: '法鼓山农禅寺水月道场 / 佛光山 / 全球道场', founder: '太虚大师 · 印顺导师 · 圣严法师 · 星云大师',
      color: '#34d399', x: 920, y: 215, sutraId: 'T08n0235', sutraName: '金刚般若波罗蜜经',
      teachings: '「人间佛教」「心灵环保」「三好四给」，主张佛法不离世间觉，化传统仪轨为当代教育、心理疗愈与公益。',
      practice: '建筑上由符号复刻转向清水混凝土、水镜光影与镂空经文墙的「境教」体验（如姚仁喜水月道场）。',
      summary: '20 世纪至今最具全球影响力的汉传现代化转型，兼具深厚法脉底蕴与当代极简生态空间美学。',
    },
  ],
  edges: [
    { from: 'early', to: 'theravada', label: '巴利南传' },
    { from: 'theravada', to: 'forest', label: '森林复兴' },
    { from: 'early', to: 'madhyamaka', label: '大乘般若' },
    { from: 'early', to: 'yogacara', label: '阿毗达磨→唯识' },
    { from: 'early', to: 'vinaya', label: '律藏北传' },
    { from: 'madhyamaka', to: 'grotto_mahayana', label: '丝路石窟东传' },
    { from: 'madhyamaka', to: 'sanlun', label: '罗什译传' },
    { from: 'madhyamaka', to: 'tiantai', label: '法华圆融' },
    { from: 'madhyamaka', to: 'chan', label: '般若直指' },
    { from: 'madhyamaka', to: 'huayan', label: '法界缘起' },
    { from: 'madhyamaka', to: 'nyingma', label: '那烂陀入藏' },
    { from: 'yogacara', to: 'faxiang', label: '玄奘西行' },
    { from: 'yogacara', to: 'chan', label: '楞伽印心' },
    { from: 'chan', to: 'linji_caodong', label: '一花五叶→东渡' },
    { from: 'chan', to: 'humanistic', label: '当代人间化转型' },
    { from: 'pureland', to: 'humanistic', label: '净土人间化' },
    { from: 'linji_caodong', to: 'plum_village', label: '当代入世正念' },
    { from: 'tiantai', to: 'pureland', label: '教观融净' },
    { from: 'chan', to: 'pureland', label: '禅净双修' },
    { from: 'pureland', to: 'jodo_shinshu', label: '东传他力本愿' },
    { from: 'huayan', to: 'shingon', label: '唐密东传' },
    { from: 'nyingma', to: 'sakya', label: '道果显密传承' },
    { from: 'nyingma', to: 'kagyu', label: '密续实修' },
    { from: 'nyingma', to: 'gelug', label: '显密次第整顿' },
    { from: 'sakya', to: 'gelug', label: '因明与论典继承' },
    { from: 'madhyamaka', to: 'gelug', label: '应成中观' },
  ],
};

// Zero-dependency ReactFlow-grade interactive pan/zoom/node-click lineage graph renderer
window.renderDharmaSchoolsFlow = function renderDharmaSchoolsFlow(container, onSelect) {
  if (!container || !window.DG_SCHOOLS_LINEAGE) return;
  const data = window.DG_SCHOOLS_LINEAGE;
  let scale = 0.86, tx = 20, ty = 12;
  let dragging = false, lx = 0, ly = 0;
  let selectedId = 'chan';
  let activeGroup = 'all';

  container.innerHTML =
    `<div class="rf-toolbar">` +
    `<div class="rf-group-chips">${data.groups.map(g => `<button type="button" class="tab-btn ${g.id === 'all' ? 'active' : ''}" data-rfg="${g.id}">${g.label}</button>`).join('')}</div>` +
    `<div class="rf-zoom-btns">` +
    `<button type="button" class="ghost" data-rfz="in" title="放大">＋</button>` +
    `<button type="button" class="ghost" data-rfz="out" title="缩小">－</button>` +
    `<button type="button" class="ghost" data-rfz="fit" title="重置视角">适应全图</button>` +
    `</div></div>` +
    `<div class="rf-viewport" id="rf-viewport">` +
    `<div class="rf-stage" id="rf-stage">` +
    `<svg class="rf-edges" width="1220" height="900" viewBox="0 0 1220 900"></svg>` +
    `<div class="rf-nodes"></div>` +
    `</div></div>` +
    `<div class="rf-hint">🖱️ 拖拽画布平移 · 滚轮缩放 · 点击任意宗派卡片高亮完整传承脉络并查看详介</div>`;

  const vp = container.querySelector('#rf-viewport');
  const stage = container.querySelector('#rf-stage');
  const svg = container.querySelector('.rf-edges');
  const nodesLayer = container.querySelector('.rf-nodes');
  const nodeMap = new Map(data.nodes.map(n => [n.id, n]));

  function applyTransform() {
    stage.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px) scale(${scale.toFixed(3)})`;
  }

  function getConnectedSet(rootId) {
    const set = new Set([rootId]);
    // Walk ancestors
    const up = [rootId];
    while (up.length) {
      const cur = up.pop();
      data.edges.forEach(e => { if (e.to === cur && !set.has(e.from)) { set.add(e.from); up.push(e.from); } });
    }
    // Walk descendants
    const dn = [rootId];
    while (dn.length) {
      const cur = dn.pop();
      data.edges.forEach(e => { if (e.from === cur && !set.has(e.to)) { set.add(e.to); dn.push(e.to); } });
    }
    return set;
  }

  function drawGraph() {
    const conn = selectedId ? getConnectedSet(selectedId) : new Set();
    const NW = 204, NH = 74;
    // Draw smooth cubic Bezier edges (ReactFlow style)
    let edgeHtml = `<defs><marker id="rf-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="rgba(223,189,126,0.55)"/></marker><marker id="rf-arrow-hi" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#ffe29a"/></marker></defs>`;
    data.edges.forEach(e => {
      const a = nodeMap.get(e.from), b = nodeMap.get(e.to);
      if (!a || !b) return;
      const x1 = a.x + NW, y1 = a.y + NH / 2;
      const x2 = b.x, y2 = b.y + NH / 2;
      const dx = Math.max(46, Math.abs(x2 - x1) * 0.48);
      const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      const isHi = conn.has(e.from) && conn.has(e.to);
      const stroke = isHi ? '#ffe29a' : 'rgba(223,189,126,0.24)';
      const width = isHi ? 2.4 : 1.3;
      edgeHtml += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${isHi ? 'stroke-dasharray="6 4" class="rf-edge-anim"' : ''} marker-end="url(#${isHi ? 'rf-arrow-hi' : 'rf-arrow'})"/>`;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 5;
      if (e.label) {
        edgeHtml += `<text x="${mx}" y="${my}" text-anchor="middle" font-size="10" fill="${isHi ? '#ffe8ad' : 'rgba(186,204,193,0.55)'}">${e.label}</text>`;
      }
    });
    svg.innerHTML = edgeHtml;

    nodesLayer.innerHTML = data.nodes.map(n => {
      const isSel = n.id === selectedId;
      const inGroup = activeGroup === 'all' || n.group === activeGroup;
      const inLineage = !selectedId || conn.has(n.id);
      const dimmed = (!inGroup || !inLineage) ? 'rf-dim' : '';
      return `<div class="rf-node ${isSel ? 'rf-selected' : ''} ${dimmed}" data-rfid="${n.id}" style="left:${n.x}px;top:${n.y}px;border-color:${isSel ? '#ffe29a' : n.color + '77'};">` +
        `<div class="rf-node-dot" style="background:${n.color};"></div>` +
        `<div class="rf-node-title">${n.name}</div>` +
        `<div class="rf-node-meta">${n.era}</div>` +
        `<div class="rf-node-founder">祖师：${n.founder}</div>` +
        `</div>`;
    }).join('');

    nodesLayer.querySelectorAll('.rf-node').forEach(el => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        selectedId = el.dataset.rfid;
        drawGraph();
        const node = nodeMap.get(selectedId);
        if (node && typeof onSelect === 'function') onSelect(node);
      };
    });
  }

  vp.addEventListener('pointerdown', e => {
    if (e.target.closest('.rf-node')) return;
    dragging = true; lx = e.clientX; ly = e.clientY; vp.style.cursor = 'grabbing';
  });
  window.addEventListener('pointerup', () => { dragging = false; if (vp) vp.style.cursor = 'grab'; });
  window.addEventListener('pointermove', e => {
    if (!dragging) return;
    tx += e.clientX - lx; ty += e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    applyTransform();
  });
  vp.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    scale = Math.max(0.45, Math.min(1.6, scale * factor));
    applyTransform();
  }, { passive: false });

  container.querySelectorAll('[data-rfg]').forEach(btn => {
    btn.onclick = () => {
      activeGroup = btn.dataset.rfg;
      container.querySelectorAll('[data-rfg]').forEach(b => b.classList.toggle('active', b === btn));
      drawGraph();
    };
  });
  container.querySelectorAll('[data-rfz]').forEach(btn => {
    btn.onclick = () => {
      const a = btn.dataset.rfz;
      if (a === 'in') scale = Math.min(1.6, scale * 1.15);
      else if (a === 'out') scale = Math.max(0.45, scale * 0.85);
      else {
        const vw = vp.clientWidth || 1000;
        scale = Math.min(0.95, Math.max(0.55, (vw - 32) / 1180));
        tx = 16; ty = 12;
      }
      applyTransform();
    };
  });

  // Fit cleanly on initial open
  setTimeout(() => {
    const vw = vp.clientWidth || 1000;
    scale = Math.min(0.95, Math.max(0.58, (vw - 32) / 1180));
    tx = 16; ty = 12;
    applyTransform();
  }, 40);

  drawGraph();
  if (typeof onSelect === 'function') onSelect(nodeMap.get(selectedId));

  return {
    focusNode(id) {
      const n = nodeMap.get(id);
      if (!n) return;
      selectedId = id;
      drawGraph();
      const vw = vp.clientWidth || 960, vh = vp.clientHeight || 420;
      tx = vw / 2 - (n.x + 102) * scale;
      ty = vh / 2 - (n.y + 37) * scale;
      applyTransform();
      if (typeof onSelect === 'function') onSelect(n);
    },
  };
};
