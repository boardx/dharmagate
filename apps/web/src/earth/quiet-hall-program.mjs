// Original development copy by the DharmaGate project. No quoted liturgy, recordings or site imagery.
export const programPath='/preview/globe/quiet-hall/program';
const revision='1';
const cards={
  greeting:{
    zh:['行礼','若你愿意，可以合掌片刻；站着、坐着都可以。若动作不适合你，安静看看就好。','放下双手，或选“安静观礼”，即可结束。'],
    en:['Greeting','If you wish, bring your palms together for a moment, seated or standing. You can also simply observe.','Lower your hands or choose “Observe quietly” to finish.']},
  observing:{
    zh:['观礼','在静殿停留片刻。你可以留意当下所见或所闻，也可以保持静默。','想离开时，选“退出静殿到前庭”。'],
    en:['Observing','Spend a moment in the hall. Notice what you see or hear, or stay quietly as you are.','Choose “Leave for the forecourt” whenever you like.']},
  sitting:{
    zh:['静坐','若想静坐，先找到舒适的位置。在“个人静坐”里选好时长，再决定何时开始。','不必改变呼吸。可以随时暂停或结束，身体不适时可回前庭。'],
    en:['Sitting','Find a comfortable position. Choose a duration under “Private sitting” and start when you are ready.','Let your breathing be natural. Pause, finish, or return to the forecourt at any time.']},
  host:{
    zh:['主持稿','开场：“欢迎来到静殿。观礼、合掌和静坐都由你选择，也可以直接离开。”','安静片刻后：“想参与的朋友可选择合掌，或自行开始一段静坐。我会留出安静的时间。”','结束：“谢谢各位相伴。如果你还在静坐，请按自己的节奏结束。准备好后，我们回前庭。”'],
    en:['Host script','Opening: “Welcome to the quiet hall. Observing, joining your palms and sitting are all optional. You may leave whenever you wish.”','After a pause: “If you wish, join your palms or begin a period of sitting. We will leave some quiet time.”','Closing: “Thank you for joining us. Finish sitting at your own pace and return to the forecourt when ready.”']}
};
export async function programVersions(){
  return Object.fromEntries(await Promise.all(Object.entries(cards).map(async([id,copy])=>{
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(copy))));
    return [id,{id,revision,sha256:[...digest].map(x=>x.toString(16).padStart(2,'0')).join('')}];
  })));
}
// Explicit loopback fixture only. Real signatures and a withdrawal contact come from their owners.
export const draftProgramDecision=version=>({...version,state:'draft',use:'local-development',author:'DharmaGate',signatureReceipt:null,assetAuthorizationReceipt:null,withdrawalContact:null});
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function renderProgram(request,readDecision){
  const url=new URL(request.url),path=url.pathname.replace(/\/$/,''),en=url.searchParams.get('lang')==='en';
  const lang=en?'en':'zh',t=(zh,english)=>en?english:zh;
  const id=path===programPath?'':path.slice(programPath.length+1);
  const nonce=crypto.randomUUID().replaceAll('-','');
  const headers={'content-type':'text/html; charset=utf-8','cache-control':'private, no-store, max-age=0','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':`default-src 'none'; style-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`};
  function page(title,body,status=200){
    const html='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title><style nonce="'+nonce+'">:root{color-scheme:light;background:#f5f2ea;color:#253a31;font:1rem/1.65 system-ui,sans-serif}main{max-width:42rem;margin:3rem auto;padding:0 1.25rem}h1,h2{line-height:1.25}li{margin:.7rem 0}a{color:#27533e}code{overflow-wrap:anywhere}section{border-top:1px solid #b5b6a9;margin-top:2.5rem}</style><main><h1>'+escape(title)+'</h1>'+body+'</main></html>';
    return new Response(request.method==='HEAD'?null:html,{status,headers:status===200?{...headers,'x-dg-hall-materials':'v1'}:headers});
  }
  if(typeof readDecision!=='function'||(id&&!Object.hasOwn(cards,id)))return page(t('材料未开放','Material unavailable'),'',404);
  const versions=await programVersions(),allowed=new Set(),withdrawn=new Set(),evidence=new Map();
  const pins=url.searchParams.getAll('sha256');
  if(pins.length && (!id || pins.length!==1 || pins[0]!==versions[id].sha256))
    return page(t('该版本材料不可用','This material version is unavailable'),'',404);
  const activities=['greeting','observing','sitting'];
  const lookupFailed=new Set();
  for(const key of !id||id==='host'?Object.keys(versions):[id]){
    const v=versions[key];
    let record;
    try{record=await readDecision({...v})}catch{lookupFailed.add(key);continue}
    if(record?.id!==key||record.revision!==v.revision||record.sha256!==v.sha256)continue;
    if(record.state==='withdrawn'){withdrawn.add(key);continue}
    if(record.state==='draft'&&record.use==='local-development'&&record.author==='DharmaGate'){
      allowed.add(key);evidence.set(key,record);
    }
  }
  if(!activities.every(key=>allowed.has(key)))allowed.delete('host');
  const link=(key,anchor='')=>'<a href="'+programPath+(key?'/'+key:'')+'?lang='+lang+(key?'&amp;sha256='+versions[key].sha256:'')+anchor+'">'+escape(key?cards[key][lang][0]:t('材料目录','Materials'))+'</a>';
  const unavailable=()=>page(t('材料状态暂不可查','Material status unavailable'),'',503);
  if(id&&!allowed.has(id)){
    const removed=withdrawn.has(id)||id==='host'&&activities.some(key=>withdrawn.has(key));
    if(!removed&&lookupFailed.size)return unavailable();
    return page(t('材料当前不可用','Material currently unavailable'),'<p>'+link('')+'</p>',removed?410:404);
  }
  if(!id&&!allowed.size){
    if(lookupFailed.size)return unavailable();
    const allWithdrawn=Object.keys(cards).every(key=>withdrawn.has(key));
    return page(t('暂无可用材料','No materials available'),'',allWithdrawn?410:404);
  }
  const title=t('静殿活动与主持稿','Quiet hall activities and host script');
  if(!id)return page(title,'<p>'+t('本机开发稿，等候审阅。','Local development drafts awaiting review.')+'</p><ul>'+[...allowed].map(key=>'<li>'+link(key)+'</li>').join('')+'</ul>');
  const [name,...lines]=cards[id][lang],version=versions[id];
  const proof=evidence.get(id),reference=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._/-]{1,95}$/.test(value)?escape(value):t('待提供','Pending');
  const credits='<dl><dt>'+t('材料范围','Asset scope')+'</dt><dd>'+t('原创中英文文字，无第三方音像。','Original bilingual text, with no third-party media.')+'</dd><dt>'+t('使用范围','Use')+'</dt><dd>'+t('本机开发','Local development')+'</dd><dt>'+t('审阅签署记录','Review signature record')+'</dt><dd>'+reference(proof.signatureReceipt)+'</dd><dt>'+t('此版本文字的资产授权记录','Asset authorization record for this text version')+'</dt><dd>'+reference(proof.assetAuthorizationReceipt)+'</dd><dt>'+t('撤回联系人登记编号','Withdrawal contact reference')+'</dt><dd>'+reference(proof.withdrawalContact)+'</dd></dl>';
  const source=t('稿件为法门项目原创数字活动提示。地名背景可查阅华藏寺导览。','DharmaGate wrote these prompts for the digital activity. The Huazang guide documents the place name.');
  const activitySources=id==='host'?'<nav aria-label="'+t('主持稿涉及的活动','Activities in the host script')+'"><h2>'+t('活动稿出处','Activity source cards')+'</h2><ul>'+activities.map(key=>'<li>'+link(key,'#source-card')+'</li>').join('')+'</ul></nav>':'';
  return page(name,lines.map(line=>'<p>'+escape(line)+'</p>').join('')+activitySources+'<section id="source-card" tabindex="-1"><h2>'+t('出处卡','Source card')+'</h2><p>'+source+'</p><p>'+t('材料编号','Material ID')+' '+id+' · '+t('版本','Version')+' '+revision+'</p><p>SHA-256 <code>'+version.sha256+'</code></p>'+credits+'<a href="/monastery/earth/sites/DG-01/guide/huazang?lang='+lang+'&amp;view=text#guide-sources">'+t('华藏寺地名与资料','Huazang place guide')+'</a></section><p>'+link('')+'</p>');
}
