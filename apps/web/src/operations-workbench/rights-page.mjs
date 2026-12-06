import {firstBatch,firstBatchCommit} from '../canon-first-batch.mjs';
import {runDueCleanup} from './cleanup-schedule.mjs';
import {purposes} from '../rights-policy.mjs';

const names={metadata_index:'目录索引',fulltext_index:'全文索引',embedding:'语义嵌入',preserve_original:'保存原件',public_display:'公开展示',download:'下载',derive:'衍生加工',rag_quote:'检索增强引用',model_training:'模型训练',redistribution:'再分发'};
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function rightsPage({rows,offset,hasMore,publicationReview=false}) {
  const matrix=purposes.map(p=>`<label>${names[p]}<select name="${p}" data-purpose><option value="unknown">未知</option><option value="denied">禁止</option><option value="conditional">有条件，待核实</option><option value="allowed">允许</option></select></label>`).join('');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>来源权利登记</title><style>body{max-width:54rem;margin:auto;padding:1rem;font:1rem/1.6 system-ui;color:#203c31}label{display:block;margin:.6rem 0}input,textarea,select{display:block;max-width:100%;width:30rem;box-sizing:border-box;padding:.55rem;font:inherit}button{font:inherit;padding:.45rem .8rem;margin:.3rem}fieldset{margin:1rem 0}ul{padding-left:1.5rem}output{display:block;white-space:pre-wrap}summary{cursor:pointer}a{color:inherit}</style><main><a href="/admin/workbench">运营工作台</a><h1>来源权利登记</h1>${publicationReview?'<a href="/admin/rights/publications">审校待公开内容</a>':''}
<section><h2>已登记资产</h2><ul id="registered">${rows.map(r=>`<li><button type="button" data-asset="${esc(r.assetId)}">${esc(r.assetId)}</button> · ${esc(r.sourceId)} · ${r.status==='approved'?'已登记':'已撤回'} · ${r.reviewOn?'复审日 '+esc(r.reviewOn)+(r.reviewDue?'（已到期）':''):'复审日待补录'}</li>`).join('')}</ul>
${offset>0?`<a href="?offset=${Math.max(0,offset-25)}">上一页</a>`:''} ${hasMore?`<a href="?offset=${offset+25}">下一页</a>`:''}
<form id="lookup"><label>资产标识<input name="assetId" required maxlength="90" pattern="[A-Za-z0-9_-]+"></label><button>打开或新建登记</button></form></section>
<section id="editor" hidden><h2 id="asset-title"></h2><form id="grant"><label>来源标识<input name="sourceId" list="intact-sources" required maxlength="100"></label><datalist id="intact-sources" data-version="${firstBatchCommit}">${firstBatch.map(e=>'<option value="cbeta-intact-'+esc(e.id)+'">'+esc(e.title)+'</option>').join('')}</datalist><p><a href="/canon/zh/first-batch">核对首批原件的固定版本与用途</a></p><label>来源版本<input name="sourceVersion" required maxlength="100"></label><label>权利联系人或公开联系渠道<input name="contact" required maxlength="250"></label>
<fieldset><legend>许可条款快照</legend><label>证明版本<input name="versionId" required maxlength="100"></label><label>条款定位<input name="locator" required maxlength="160"></label><label>有效期截止（UTC，留空表示无固定期限）<input type="datetime-local" name="expiresAt"></label><label>复审日（UTC）<input type="date" name="reviewOn" required></label></fieldset>
<label>所依赖的资产标识（以逗号分隔）<input name="dependsOn" maxlength="2200"></label><fieldset><legend>各项用途</legend>${matrix}</fieldset><button>保存新版权利登记</button></form>
<form id="withdraw" hidden><h3>撤回授权</h3><label>撤回原因<input name="reason" maxlength="600" required></label><label>清退完成期限（UTC）<input type="datetime-local" name="dueAt" required></label><button>立即撤回并建立清退任务</button></form>
<section id="cleanup"></section><details><summary>登记及清退历史</summary><ol id="history"></ol></details></section><output aria-live="polite" id="status"></output></main><script src="/_dharmagate/operations/rights.js" defer></script></html>`;
}

function mountRights() {
  const $=id=>document.getElementById(id),grant=$('grant'),withdraw=$('withdraw'),lookup=$('lookup');
  grant.elements.sourceId.addEventListener('change',()=>{
    const list=$('intact-sources');
    const selected=[...list.options].find(option=>option.value===grant.elements.sourceId.value);
    if(selected)grant.elements.sourceVersion.value=list.dataset.version;
  });
  const kinds={original:'原件',copy:'副本',captions:'字幕',transcript:'转写',thumbnail:'缩略图',index:'索引',cache:'缓存'};
  const states={inventory_pending:'等待盘点',inventory_unavailable:'待接入资产依赖清单',inventory_failed:'盘点失败，可重试',inventoried:'已完成盘点',
    pending:'等待处理',adapter_unavailable:'缺少此类存储适配器，待办',processing:'结果待核对，可按同一对象版本重试',retryable_failure:'处理失败，可重试',
    quarantined:'已隔离',already_absent:'该版本已不存在',retained_newer:'已保留新版本',retained_shared:'已保留独立许可引用'};
  const actions={register:'登记',withdraw:'撤回',inventory:'盘点依赖',claim:'开始处理',process:'清退回执'};
  const purposeNames={metadata_index:'目录索引',fulltext_index:'全文索引',embedding:'语义嵌入',preserve_original:'保存原件',public_display:'公开展示',download:'下载',derive:'衍生加工',rag_quote:'检索增强引用',model_training:'模型训练',redistribution:'再分发'};
  const decisions={allowed:'允许',denied:'禁止',conditional:'有条件',unknown:'未知'};
  const errors={STALE_REVISION:'记录已更新，请重新打开资产后核对。',AUTH_CHANGED:'管理权限已变化。',ACTION_DENIED:'需要权利管理权限。',
    CLEANUP_IN_PROGRESS:'有清退操作等待确定回执，请先重试并核对结果。',EVIDENCE_NOT_CURRENT_OR_PERMITTED:'证明未获准读取或版本已变化。'};
  let asset=null,revision=0,ticket=0,busy=false,pending=null;
  const note=t=>{$('status').textContent=t;};
  function node(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
  async function api(url,payload){
    const r=await fetch(url,{method:payload?'POST':'GET',cache:'no-store',credentials:'same-origin',
      headers:payload?{'content-type':'application/json','x-dg-operations':'1'}:{},body:payload?JSON.stringify(payload):undefined});
    if([401,403].includes(r.status)){$('editor').hidden=true;$('registered').replaceChildren();asset=null;}
    if(r.status===404&&!payload)return null;
    const data=await r.json();if(!r.ok)throw Error(errors[data.error]||data.error||'请求失败');return data;
  }
  function button(parent,label,fn){const b=node('button',label);b.type='button';b.addEventListener('click',fn);parent.append(b);}
  async function open(id){
    const turn=++ticket;asset=null;$('editor').hidden=true;
    const data=await api('/api/operations/rights/'+encodeURIComponent(id));if(turn!==ticket)return;
    asset=id;revision=data?.record.revision||0;
    $('asset-title').textContent=id+' · '+(data?.record.status==='withdrawn'?'已撤回':data?'已登记':'新资产')+' · 修订 '+revision;
    grant.reset();withdraw.reset();withdraw.hidden=data?.record.status!=='approved';
    const record=data?.record,r=record?.registration;
    if(r){
      for(const k of ['sourceId','sourceVersion','contact'])grant.elements[k].value=r[k];
      grant.elements.versionId.value=r.proof.versionId;grant.elements.locator.value=r.proof.locator;
      grant.elements.reviewOn.value=r.reviewOn??'';
      grant.elements.expiresAt.value=r.expiresAt?.slice(0,16)||'';grant.elements.dependsOn.value=r.dependsOn.join(',');
      for(const el of grant.querySelectorAll('[data-purpose]'))el.value=r.permissions[el.name];
    }
    const panel=$('cleanup');panel.replaceChildren();
    for(const cleanup of [...(record?.pastCleanups||[]),record?.cleanup].filter(Boolean)){
      panel.append(node('h3','依赖资产清退 · 撤回版本 '+cleanup.withdrawnVersion),node('p','完成期限 '+cleanup.dueAt+(cleanup.finishedAt?'（已处理 '+new Date(cleanup.finishedAt).toISOString()+'）':Date.parse(cleanup.dueAt)<Date.now()?'（期限已到）':'')));
      const schedule=data.cleanupSchedules?.find(s=>s.withdrawnVersion===cleanup.withdrawnVersion);
      if(schedule&&schedule.state!=='complete'){
        panel.append(node('p','待处理 '+schedule.remaining+' 项'+(schedule.overdue?' · 已逾期':'')+(schedule.state==='retry_wait'?' · 下次重试 '+new Date(schedule.next.at).toISOString():'')));
        button(panel,'执行当前到期任务',async()=>{
          if(busy||!asset)return;
          busy=true;const id=asset,url='/api/operations/rights/'+encodeURIComponent(id);
          try{
            const batch=await runDueCleanup({load:()=>api(url),submit:(op,body)=>api(url+'/'+op,body),withdrawnVersion:cleanup.withdrawnVersion});
            await open(id);note('本批处理 '+batch.steps+' 项。');
          }catch(error){note(error.message)}finally{busy=false}
        });
      }
      for(const g of cleanup.groups){
        const group=node('section','');group.append(node('h4',kinds[g.kind]+' · '+states[g.status]));
        if(g.status!=='inventoried')button(group,'盘点或重试',()=>submit('inventory',{kind:g.kind,withdrawnVersion:cleanup.withdrawnVersion}));
        if(g.status==='inventoried'&&!g.items.length)group.append(node('p','完整清单中没有该类对象。'));
        g.items.forEach((target,index)=>{
          const row=node('p',target.assetId+' / '+target.objectId+' · '+target.generation+' · '+states[target.status]+(target.receiptId?' · 回执 '+target.receiptId:''));
          if(!['quarantined','already_absent','retained_newer','retained_shared'].includes(target.status))button(row,'处理或重试',()=>submit('process',{kind:g.kind,index,withdrawnVersion:cleanup.withdrawnVersion}));
          group.append(row);
        });panel.append(group);
      }
    }
    const history=$('history');history.replaceChildren();
    for(const e of data?.events||[]){
      const row=node('li',new Date(e.at).toISOString()+' · '+actions[e.op]+' · '+e.actor+' · 权利版本 '+(e.rightsVersion??'—'));
      if(e.registration){
        const r=e.registration;row.append(node('p',r.sourceId+' / '+r.sourceVersion+' · '+r.contact+' · '+(r.expiresAt||'无固定期限')+
          ' · '+(r.reviewOn?'复审日 '+r.reviewOn:'复审日待补录')+' · 证明 '+e.proof.versionId+' '+e.proof.locator+' · '+e.proof.contentSha256));
        row.append(node('p',Object.entries(r.permissions).map(([p,v])=>purposeNames[p]+' '+decisions[v]).join('，')));
      }
      if(e.reason)row.append(node('p',e.reason+' · '+e.dueAt));
      if(e.kind)row.append(node('p',kinds[e.kind]+' '+(states[e.status]||'')+' '+(e.generation||'')+' '+(e.receiptId||'')));
      history.append(row);
    }
    $('editor').hidden=false;
  }
  async function submit(op,fields){
    if(busy||!asset)return;busy=true;
    const id=asset,body={expectedRevision:revision,...fields},marker=JSON.stringify([id,op,body]);
    if(pending?.marker!==marker)pending={marker,key:crypto.randomUUID()};
    try{
      const result=await api('/api/operations/rights/'+encodeURIComponent(id)+'/'+op,{...body,requestId:pending.key});
      pending=null;await open(id);note('已记录修订 '+result.revision+'。');
    }catch(error){note(error.message);}finally{busy=false;}
  }
  function select(id){if(!busy)open(id).then(()=>note('')).catch(e=>note(e.message));}
  lookup.addEventListener('submit',e=>{e.preventDefault();select(lookup.elements.assetId.value.trim());});
  $('registered').addEventListener('click',e=>{const b=e.target.closest('button[data-asset]');if(b)select(b.dataset.asset);});
  grant.addEventListener('submit',e=>{
    e.preventDefault();const f=grant.elements,permissions={};for(const el of grant.querySelectorAll('[data-purpose]'))permissions[el.name]=el.value;
    submit('register',{registration:{sourceId:f.sourceId.value.trim(),sourceVersion:f.sourceVersion.value.trim(),contact:f.contact.value.trim(),permissions,
      reviewOn:f.reviewOn.value,expiresAt:f.expiresAt.value?new Date(f.expiresAt.value+'Z').toISOString():null,dependsOn:f.dependsOn.value.split(',').map(x=>x.trim()).filter(Boolean),
      proof:{versionId:f.versionId.value.trim(),locator:f.locator.value.trim()}}});
  });
  withdraw.addEventListener('submit',e=>{e.preventDefault();submit('withdraw',{reason:withdraw.elements.reason.value.trim(),dueAt:new Date(withdraw.elements.dueAt.value+'Z').toISOString()});});
}
export const rightsClient=runDueCleanup.toString()+'\n('+mountRights.toString()+')();';
