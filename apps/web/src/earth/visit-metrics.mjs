/** Only one consenting browser profile per installation. No account or activity contents. */
export function visitMetricsCore() {
  const dayOf = time => Math.floor(time/86400000);
  const key='dg-earth-optional-visit-v1';
  function totals(rows,now=Date.now()) {
    const today=dayOf(now), visitors=new Map();
    for (const row of rows) {
      if (!row || typeof row.id!=='string' || !Number.isInteger(row.first) || row.first>today) continue;
      // Use the most recent snapshot for each consenting browser.
      if ((visitors.get(row.id)?.revision??0)<row.revision) visitors.set(row.id,row);
    }
    let gate=0,participation=0,mature=0,returns=0;
    for (const row of visitors.values()) {
      if(row.entered){gate++;if(row.participated)participation++}
      if(today>row.first+7){mature++;if(row.daySeven)returns++}
    }
    return {gate:[gate,visitors.size],participation:[participation,gate],daySeven:[returns,mature]};
  }
  function ledger({storage,locks,now=Date.now,makeId=()=>crypto.randomUUID()}){
    function read(){const raw=storage.getItem(key);return raw===null?null:JSON.parse(raw)}
    function update(action,expected) {
      return locks.request(key,()=>{
        const row=read(),day=dayOf(now());
        if(action==='enable'){
          if(row)return row;
          const created={id:makeId(),first:day,latest:day,revision:1,entered:false,participated:false,daySeven:false};
          storage.setItem(key,JSON.stringify(created));return created;
        }
        if(!row||row.id!==expected)return row;
        if(action==='withdraw'){storage.removeItem(key);return null}
        if(day<row.latest)return row;
        if(!['visit','enter','participate'].includes(action))throw Error('UNKNOWN_ACTION');
        const next={...row,latest:day,entered:row.entered||action==='enter',
          participated:row.participated||(action==='participate'&&row.entered),
          daySeven:row.daySeven||(action==='visit'&&day===row.first+7)};
        if(JSON.stringify(next)!==JSON.stringify(row)){next.revision++;storage.setItem(key,JSON.stringify(next))}
        return next;
      });
    }
    return {read,update};
  }
  return {key,totals,ledger};
}

function mount({anchor,english=false,core}) {
  const t=(zh,en)=>english?en:zh;
  const details=document.createElement('details'),title=document.createElement('summary'),copy=document.createElement('p'),action=document.createElement('button'),status=document.createElement('p');
  details.dataset.visitMetrics='';title.textContent=t('自愿访问统计','Optional visit statistics');
  copy.textContent=t('仅此浏览器保存随机标识，统计主动穿门、穿门后开始静坐或加入房间，以及首次同意后的 UTC 第 7 日回访。第 7 日结束后才计入回访分母。不会上传。撤回会清除标识和统计。','This browser stores a random ID for gate crossings, starting practice or joining a room after crossing, and a visit on UTC day 7 after consent. The return denominator includes only completed day-7 windows. Nothing is uploaded. Withdrawal clears the ID and counts.');
  status.setAttribute('role','status');action.type='button';details.append(title,copy,action,status);anchor.after(details);
  let store,id=null;
  function render(row){
    id=row?.id??null;action.textContent=id?t('撤回并清除','Withdraw and clear'):t('同意本机统计','Enable on this browser');
    const value=core.totals(row?[row]:[]),ratio=pair=>pair[1]?pair.join('/'):'—';
    status.textContent=id?t('本机穿门 ','Gate crossings ')+ratio(value.gate)+t('；穿门后参与 ',' · Participation ')+ratio(value.participation)+t('；第 7 日回访 ',' · Day 7 return ')+ratio(value.daySeven):t('统计已关闭。','Statistics are off.');
  }
  function unavailable(){id=null;action.disabled=true;status.textContent=t('本机存储或跨标签锁不可用。','Browser storage or cross-tab locking is unavailable.')}
  async function note(kind){
    if(!id)return;
    try{await store.update(kind,id);render(store.read())}catch{unavailable()}
  }
  try{
    if(!navigator.locks?.request)throw Error();
    store=core.ledger({storage:localStorage,locks:navigator.locks});
    render(store.read());void note('visit');
  }catch{unavailable();return ()=>{}}
  action.onclick=async()=>{
    action.disabled=true;
    try{await store.update(id?'withdraw':'enable',id);render(store.read());action.disabled=false}catch{unavailable()}
  };
  window.addEventListener('storage',event=>{if(event.key===core.key||event.key===null){try{render(store.read())}catch{unavailable()}}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void note('visit')});
  window.addEventListener('pageshow',event=>{if(event.persisted)void note('visit')});
  return note;
}
export const visitMetricsSource='const core=('+visitMetricsCore.toString()+')();\nexport const mountVisitMetrics=options=>('+mount.toString()+')({...options,core});';
