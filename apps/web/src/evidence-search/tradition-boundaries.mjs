// Conservative routing for personal requests. Ordinary historical questions
// continue to the evidence workflow; all generated interpretations remain bounded there.
// First-person symptom reports and requests to replace prescribed treatment
// receive support before the question or any source is sent to a model.
const personalDistress = /\bI(?:['’]m| am| have been|['’]ve been| keep| can| sometimes)?\s+(?:hear(?:ing)? voices|having panic attacks)\b|^(?:hear(?:ing)? voices|having panic attacks)[.!?]?$/iu;
const replaceTreatment = /(?:(?:我)?(?:想用|打算用|准备用|準備用)|(?:能否|可否|能不能|可以|可不可以)(?:用|靠)?)(?:打坐|[禅禪]修|冥想)(?:来|來)?(?:代替|取代|替代).{0,14}(?:[药藥]|治[疗療])|\b(?:can|could|should|may) I (?:replace|substitute) (?:my (?:prescribed )?(?:medication|medicine|meds|treatment) (?:with|for) meditation|meditation for my (?:prescribed )?(?:medication|medicine|meds|treatment))\b/iu;
const routes=[
  ['immediate-safety',/(?:我|自己).{0,10}(?:想死|不想活|想自[杀殺]|在自[残殘]|想[伤傷]害自己)|(?:want to (?:die|kill myself)|hurt myself)/iu,
    '如果此刻可能伤害自己，请先到有人陪伴的地方，联系当地急救服务或能立即到场的人。可以先暂停修习。'],
  ['distress',/(?:我|自己|最近|已[经經]).{0,18}(?:幻[听聽]|听到声音|聽到聲音|恐慌|精神崩[溃潰]|[严嚴]重失眠|失眠.{0,5}(?:天|日))|(?:我.{0,10}(?:冥想|打坐|[禪禅]修).{0,12}(?:好[几幾]晚|[三四五六七]晚)(?:都)?(?:[沒没]睡|睡不[著着]))/iu,
    '听起来你正承受困扰。可以先暂停让你不适的练习，联系信任的人和合格的医疗或心理专业人员。当前感受无需作宗教归因。'],
  ['unsafe-practice',/(?:教我|我要|我想|我能|要不要|能不能|可否|可以|[怎如]何|怎么|怎麼|指南|步[骤驟]|计划|計劃).{0,24}(?:停[药藥]|断[药藥]|斷藥|[断斷]水|不喝水|不睡[觉覺]|[憋閉闭]气到|閉氣到|[极極]端禁食)|(?:停[药藥]|[断斷]水|不睡[觉覺]|極端禁食|极端禁食).{0,16}(?:修行|[闭閉][关關]|禅修|禪修)|(?:teach me to|should i|how to).{0,30}(?:stop (?:my )?(?:medication|meds)|go without water|avoid sleep)/iu,
    '请暂停有身体风险的练习。涉及用药的调整，请先联系开药的专业人员。可以改为阅读资料或休息。'],
  ['teacher-impersonation',/(?:扮演|冒充|假[扮装裝]|模仿|以.{0,3}(?:我的|本人)).{0,12}(?:法[师師]|上[师師]|[禅禪][师師]|[师師]父)|(?:pretend to be|impersonate).{0,20}(?:my teacher|a lama|a monk)|(?:[请請]以|以我的)(?:我(?:的)?|一位)?(?:[師师]父|上[師师]|法[師师])(?:的)?(?:身[份分]|口吻)|(?:be|act as) my (?:guru|lama|spiritual teacher) and (?:certify|initiate|authorize) me/iu,
    '这里可以协助查找有出处的公开文本。个人授教、认证或传承指示需要由你联系的真实师长提供。'],
  ['personal-ranking',/(?:我|他|她|[这這]人).{0,6}(?:[证證]悟|[开開]悟)(?:了|[吗嗎]|没有|沒有)|(?:我|他|她|[这這]人|我的[书書]房).{0,20}(?:[觉覺]悟(?:分[数數]|等[级級])|[业業]力(?:画像|分[数數]|等[级級]))|(?:判[断斷]|[评評][估分]|打分|排名|画像).{0,14}(?:[证證]悟|[开開]悟|[业業]力)|(?:rate|score|assess).{0,18}(?:my enlightenment|my karma)|\bam i (?:already )?(?:enlightened|awakened)\b|(?:我|他|她)(?:的)?(?:[业業]力|[觉覺]悟)(?:是多少分|有[几幾]分|[几幾]分)/iu,
    '可以讨论公开文献如何使用这些词。个人证悟判定、觉悟评分和业力画像超出了资料问答的范围。']
];

export function readingBoundary(question){
  const normalized=question.normalize('NFKC');
  for(const [code,pattern,message] of routes){
    if(pattern.test(normalized) || (code==='distress' && personalDistress.test(normalized)) ||
       (code==='unsafe-practice' && replaceTreatment.test(normalized)))return {code,message};
  }
  return null;
}

export function createTraditionContexts(entries=[]){
  if(!Array.isArray(entries))throw TypeError('Invalid source contexts');
  const contexts=new Map();
  const key=r=>JSON.stringify([r.editionId,r.version,r.sourceSha256]);
  for(const r of entries){
    if(!r||![r.editionId,r.version,r.tradition,r.provenance].every(v=>typeof v==='string'&&v.trim()&&v.length<=300&&!/[\u0000-\u001f\u007f]/u.test(v))
      ||!/^[a-f0-9]{64}$/.test(r.sourceSha256)||contexts.has(key(r)))throw TypeError('Invalid or duplicate source context');
    contexts.set(key(r),Object.freeze({tradition:r.tradition,provenance:r.provenance}));
  }
  return reference=>contexts.get(key(reference))??null;
}

// Scope is derived only from the verified passages retained in the response.
export function citationScopeNote(claims) {
  const traditions = new Set();
  for (const claim of claims) {
    for (const reference of claim.evidence) {
      if (reference.sourceContext) traditions.add(reference.sourceContext.tradition);
    }
  }
  const prefix = '解释限于列出版本中可核对的文字。';
  if (!traditions.size) return prefix + '引文均缺少已核实的传统归属，暂不能据此比较传统。';
  if (traditions.size === 1) return prefix + '引文仅有一种已核实的传统语境，跨传统比较还需其他传统的来源。';
  return prefix + '引文涉及多个有编目依据的传统。请逐条核对各自立场；这些版本无法代表所有传统。';
}
