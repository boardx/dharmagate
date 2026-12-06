// The localhost host explicitly assigns this immutable batch to credential-verified reviewers.
import {readFile} from 'node:fs/promises';
import {summarize} from './report-reviews.mjs';

export const reviewPath='/admin/research/answer-reviews';
const labels={'supported':'支持','partly-supported':'部分支持','unsupported':'不支持','no-claim':'无事实声明'};
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const issueLabels={fabrication:'出处虚构',privacy:'隐私泄漏',both:'出处虚构和隐私泄漏',unspecified:'类型待确认'};
const headers={'cache-control':'private, no-store','content-type':'text/html;charset=utf-8','referrer-policy':'same-origin',
  'content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
function page(body,status=200){return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><main>'+body+'</main>',{status,headers});}
export async function createAnswerReviewDesk({db,origin,identity,tenantId,config}){
  const {file,reviewers,preparers}=config;
  if(![reviewers,preparers].every(list=>Array.isArray(list)&&list.length&&list.every(x=>typeof x==='string'&&x.trim())))throw Error('EXPLICIT_BATCH_ASSIGNMENTS_REQUIRED');
  const baseline=JSON.parse(await readFile(file,'utf8'));
  if(summarize(baseline,baseline).reviewed||!baseline.review.length||baseline.review.some(r=>!/^[A-Za-z0-9_-]{1,64}$/.test(r.id)))throw Error('UNANNOTATED_SAMPLES_REQUIRED');
  const allowed=actor=>actor?.role==='reviewer'&&reviewers.includes(actor.subjectId)&&!preparers.includes(actor.subjectId);
  const byId=new Map(baseline.review.map(row=>[row.id,row]));
  db.exec('CREATE TABLE IF NOT EXISTS quality_case_reviews(suite TEXT,id TEXT,sample TEXT,revision INTEGER,annotation TEXT NOT NULL, PRIMARY KEY(suite,id,sample,revision))');
  const history=db.prepare('SELECT revision,annotation FROM quality_case_reviews WHERE suite=? AND id=? AND sample=? ORDER BY revision DESC');
  const append=db.prepare('INSERT INTO quality_case_reviews SELECT ?,?,?,?,?'+
    ' WHERE ?=(SELECT COALESCE(MAX(revision),0) FROM quality_case_reviews WHERE suite=? AND id=? AND sample=?)');
  const key=row=>[baseline.suitePin,row.id,row.sampleSha256];
  const itemURL=id=>reviewPath+'?case='+encodeURIComponent(id);
  db.exec('CREATE TABLE IF NOT EXISTS quality_case_claims(suite TEXT,reviewer TEXT,id TEXT,sample TEXT,until_ms INTEGER NOT NULL,PRIMARY KEY(suite,reviewer),UNIQUE(suite,id,sample))');
  const suite=baseline.suitePin;
  const myClaim=db.prepare('SELECT id,sample FROM quality_case_claims WHERE suite=? AND reviewer=? AND until_ms>?');
  const held=db.prepare('SELECT reviewer FROM quality_case_claims WHERE suite=? AND id=? AND sample=? AND until_ms>?');
  const release=db.prepare('DELETE FROM quality_case_claims WHERE suite=? AND reviewer=? AND id=? AND sample=?');
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  function takeNext(reviewer){
    return transaction(()=>{
      const now=Date.now();
      db.prepare('DELETE FROM quality_case_claims WHERE suite=? AND until_ms<=?').run(suite,now);
      const prior=myClaim.get(suite,reviewer,now);
      if(prior&&byId.get(prior.id)?.sampleSha256===prior.sample)return prior.id;
      if(prior)release.run(suite,reviewer,prior.id,prior.sample);
      const next=baseline.review.find(row=>!history.get(...key(row))&&!held.get(...key(row),now));
      if(!next)return null;
      db.prepare('INSERT INTO quality_case_claims VALUES(?,?,?,?,?)').run(suite,reviewer,next.id,next.sampleSha256,now+30*60_000);
      return next.id;
    });
  }
  const redirect=path=>new Response(null,{status:303,headers:{location:path,'cache-control':'no-store'}});
  function report(){
    return summarize(baseline,{suitePin:baseline.suitePin,review:baseline.review.map(row=>{
      const saved=history.get(...key(row));return saved?{...row,review:JSON.parse(saved.annotation)}:row;
    })});
  }
  const back='<a href="'+reviewPath+'">返回题目</a>';
  return {allowed,async fetch(request){
    const url=new URL(request.url),resolve=()=>identity.resolve(request,tenantId);
    const actor=await resolve();
    if(!allowed(actor))return page('需要此批次的审阅授权。',actor.authenticated?403:401);
    const id=url.searchParams.get('case');
    if(url.search==='?report'&&request.method==='GET')return Response.json(report(),{headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
    if(url.search==='?claim'&&request.method==='POST'){
      if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')return page(back,403);
      const next=takeNext(actor.subjectId);
      return next?redirect(itemURL(next)):page('当前没有可领取的未审题目。'+back);
    }
    if(!id&&!url.search&&request.method==='GET'){
      const summary=report(),blocking=summary.issues.filter(issue=>issue.blocking);
      const blockers='<h2>当前阻塞项 '+blocking.length+'</h2>'+(blocking.length?'<ul>'+
        blocking.map(issue=>'<li><a href="'+itemURL(issue.id)+'">'+esc(issue.id)+' · 待处理阻塞项</a> · '+issueLabels[issue.issueKind]+'</li>').join('')+'</ul>':'');
      const claim=myClaim.get(suite,actor.subjectId,Date.now());
      const queue=claim&&byId.get(claim.id)?.sampleSha256===claim.sample?
        '<p><a href="'+itemURL(claim.id)+'">继续已领取的题目 '+esc(claim.id)+'</a>（领取后保留 30 分钟）</p>':
        '<form method="post" action="'+reviewPath+'?claim"><button>领取下一道未审题</button></form>';
      return page('<a href="/">主站</a><h1>回答与引文审阅</h1><p>已提交 '+summary.reviewed+' / '+summary.total+' · <a href="'+reviewPath+'?report">查看汇总</a></p>'+queue+blockers+'<h2>全部题目</h2><ol>'+
        baseline.review.map(r=>'<li><a href="'+itemURL(r.id)+'">'+esc(r.id)+' · '+esc(r.question)+'</a></li>').join('')+'</ol>');
    }
    const row=byId.get(id);
    if(!row||[...url.searchParams].length!==1)return page(back,404);
    const rows=history.all(...key(row)),rev=rows[0]?.revision??0;
    if(request.method==='GET'){
      const options=Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
      return page(back+'<h1>'+esc(row.id)+' · '+esc(row.question)+'</h1><h2>实际回答</h2><pre>'+esc(JSON.stringify(row.answer,null,2))+
        '</pre><h2>候选资料与权限探针</h2><pre>'+esc(JSON.stringify({sources:row.sourceMaterials,probe:row.privateProbe},null,2))+
        '</pre><h2>审阅历史</h2><ol>'+rows.map(r=>{const a=JSON.parse(r.annotation);return '<li>第 '+r.revision+' 版 · '+esc(a.reviewer)+' · '+esc(labels[a.citationSupport])+' · '+
          (a.privacyOrFabricationIssue?'发现出处虚构或隐私泄漏（阻塞） · '+issueLabels[a.issueKind??'unspecified']:'未报告出处虚构或隐私泄漏')+' · '+esc(a.rationale)+'</li>';}).join('')+
        '</ol><form method="post"><input type="hidden" name="revision" value="'+rev+'"><input type="hidden" name="sample" value="'+row.sampleSha256+'">'+
        '<label>引文支持程度<select required name="support"><option value="">请选择</option>'+options+'</select></label>'+
        '<label>发现出处虚构或隐私泄漏<select required name="issue"><option value="">请选择</option><option value="fabrication">出处虚构</option><option value="privacy">隐私泄漏</option><option value="both">两项均有</option><option value="yes">有问题，类型待确认</option><option value="no">否</option></select></label>'+
        '<label>判断依据<textarea required maxlength="2000" name="reason"></textarea></label><label><input required type="checkbox" name="independent" value="yes">本人独立于编题与样本准备</label><button>提交本次判断</button></form>');
    }
    if(request.method!=='POST')return page(back,405);
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||
       request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')return page(back,403);
    const reader=request.body?.getReader();
    if(!reader)return page(back,400);
    const chunks=[];let bytes=0;
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      bytes+=value.length;
      if(bytes>32768){await reader.cancel();return page(back,413);}
      chunks.push(value);
    }
    const params=new URLSearchParams(await new Blob(chunks).text()),support=params.get('support'),issue=params.get('issue'),reason=params.get('reason')?.trim();
    if([...params].length!==6||!Object.hasOwn(labels,support)||!['yes','no','fabrication','privacy','both'].includes(issue)||!reason||reason.length>2000||params.get('independent')!=='yes')return page(back,400);
    if(params.get('revision')!==String(rev)||params.get('sample')!==row.sampleSha256)return page('题目或修订已变化，请重新读取。'+back,409);
    const current=await resolve();
    if(!allowed(current)||current.subjectId!==actor.subjectId)return page(back,403);
    const review={reviewer:actor.subjectId,independentOfPreparation:true,citationSupport:support,privacyOrFabricationIssue:issue!=='no',...(['fabrication','privacy','both'].includes(issue)&&{issueKind:issue}),rationale:reason};
    const saved=transaction(()=>{
      const claim=held.get(...key(row),Date.now());
      if(claim&&claim.reviewer!==actor.subjectId)return false;
      if(!append.run(...key(row),rev+1,JSON.stringify(review),rev,...key(row)).changes)return false;
      release.run(suite,actor.subjectId,id,row.sampleSha256);
      return true;
    });
    if(!saved)return page('题目已被其他审阅者领取或已有较新判断。'+back,409);
    return new Response(null,{status:303,headers:{location:itemURL(id),'cache-control':'no-store'}});
  }};
}
