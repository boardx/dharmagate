// Local SQLite host. The supplied authorize function reads the host's current session
// and site-specific steward/reviewer grants synchronously in the mutation transaction.
import {stewardScript} from '../../apps/web/src/earth/steward-client.mjs';
import {siteSources} from '../../apps/web/src/earth/site-evidence.mjs';
import {sites} from '../../apps/web/src/earth/site-directory-data.mjs';

const known=new Set(sites.map(site=>site.id));
const trim=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=n?s.trim():null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fail=status=>{throw Object.assign(Error(),{status});};
export function createSiteRecordWorkbench({db,authorize,origin,clock=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS dg_site_proposals(id INTEGER PRIMARY KEY,site TEXT,base INTEGER,author TEXT,
    source TEXT,zh TEXT,en TEXT,created INTEGER);
    CREATE TABLE IF NOT EXISTS dg_site_record_log(site TEXT,revision INTEGER,proposal INTEGER,reviewer TEXT,
    updated INTEGER,reason TEXT,PRIMARY KEY(site,revision));`);
  db.exec('CREATE TABLE IF NOT EXISTS dg_site_proposal_sources(proposal INTEGER PRIMARY KEY, evidence TEXT NOT NULL)');
  const sourceAt=(site,id)=>siteSources[site]?.find(s=>s.id===id);
  const describe=source=>JSON.stringify([source.id,source.institution,source.title,source.kind,source.href]);
  const retained=id=>db.prepare('SELECT evidence FROM dg_site_proposal_sources WHERE proposal=?').get(id)?.evidence;
  function sourceState(p){
    const registered=sourceAt(p.site,p.source),saved=retained(p.id);
    if(!registered)return 'changed';
    return !saved?'legacy':saved===describe(registered)?'current':'changed';
  }
  function sourceDetail(p){
    const saved=retained(p.id);
    if(!saved)return '<p>旧记录只保存了出处编号：'+esc(p.source)+'。</p>';
    const [id,institution,title,,url]=JSON.parse(saved);
    return '<dl><dt>提议时登记的出处</dt><dd>'+esc(id)+' · '+esc(institution)+' · '+esc(title)+'</dd><dt>当时登记的网址</dt><dd>'+esc(url)+'</dd></dl>';
  }
  const last=site=>db.prepare('SELECT * FROM dg_site_record_log WHERE site=? ORDER BY revision DESC LIMIT 1').get(site);
  const proposal=id=>db.prepare('SELECT * FROM dg_site_proposals WHERE id=?').get(id);
  const current=site=>{
    const active=last(site);if(!active?.proposal)return null;
    const p=proposal(active.proposal);
    if(p?.site!==site||sourceState(p)==='changed')return null;
    return {zh:p.zh,en:p.en,sourceId:p.source,revision:active.revision,updatedAt:new Date(active.updated).toISOString()};
  };
  function canReview(request,site){
    if(!known.has(site)||authorize(request,site)?.review!==true)return false;
    return Boolean(last(site)||db.prepare('SELECT 1 FROM dg_site_proposals WHERE site=? AND base=0 LIMIT 1').get(site));
  }
  return {current,canReview,async fetch(request){
    const url=new URL(request.url),m=/^\/monastery\/earth\/sites\/(DG-\d{2})\/record-edits$/.exec(url.pathname);
    if(!m||!known.has(m[1]))return null;
    const site=m[1],headers={'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','referrer-policy':'same-origin','content-security-policy':"default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
    const response=(status,body,view='')=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>地点资料校正</title><main'+(view?' data-record-view="'+esc(view)+'"':'')+'><a href="/monastery/earth/sites/'+site+'">返回地点档案</a><h1>'+site+' 地点资料校正</h1>'+body+'</main><script src="'+stewardScript+'" defer></script></html>',{status,headers:view?{...headers,'x-dg-record-view':view}:headers});
    try{
      if(url.origin!==origin||url.search)fail(400);
      if(!['GET','HEAD','POST'].includes(request.method))fail(405);
      const access=()=>{
        const actor=authorize(request,site);
        if(!actor)fail(401);
        if(!actor.subject||(!actor.propose&&!actor.review))fail(403);
        return actor;
      };
      const initial=access();
      const view=[initial.scope,Number(initial.propose),Number(initial.review)].join('.');
      if(request.method==='HEAD'){
        // Match editor availability without loading any proposal text or review history.
        db.prepare('SELECT 1 FROM dg_site_record_log, dg_site_proposals, dg_site_proposal_sources LIMIT 0').all();
        return response(200,'',view);
      }
      if(request.method==='POST'){
        if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'||
           !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))fail(403);
        const reader=request.body?.getReader();if(!reader)fail(400);
        const chunks=[];let size=0;
        for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>24000){await reader.cancel();fail(413);}chunks.push(value);}
        const form=new URLSearchParams(await new Blob(chunks).text());
        const keys=form.get('action')==='propose'?['action','base','scope','source','zh','en']:['action','base','scope','target','reason'];
        if(keys.some(k=>form.getAll(k).length!==1)||form.size!==keys.length)fail(400);
        db.exec('BEGIN IMMEDIATE');
        try{
          const actor=access(),revision=last(site)?.revision||0;
          if(actor.subject!==initial.subject||actor.scope!==form.get('scope'))fail(403);
          if(form.get('base')!==String(revision))fail(409);
          const action=form.get('action');
          if(action==='propose'){
            const source=form.get('source'),zh=trim(form.get('zh'),1200),en=trim(form.get('en'),1200);
            if(!actor.propose)fail(403);
            if(!zh||!en||!siteSources[site]?.some(s=>s.id===source))fail(400);
            const evidence=describe(sourceAt(site,source));
            const prior=db.prepare('SELECT p.id FROM dg_site_proposals p JOIN dg_site_proposal_sources s ON p.id=s.proposal WHERE site=? AND base=? AND author=? AND source=? AND zh=? AND en=? AND evidence=?').get(site,revision,actor.subject,source,zh,en,evidence);
            if(!prior){
              const inserted=db.prepare('INSERT INTO dg_site_proposals(site,base,author,source,zh,en,created) VALUES(?,?,?,?,?,?,?)').run(site,revision,actor.subject,source,zh,en,clock());
              db.prepare('INSERT INTO dg_site_proposal_sources VALUES(?,?)').run(inserted.lastInsertRowid,evidence);
            }
          }else{
            if(!actor.review)fail(403);
            const reason=trim(form.get('reason'),500);if(!reason||!/^\d{1,12}$/.test(form.get('target')))fail(400);
            const target=Number(form.get('target'));let id;
            if(action==='approve'){
              const p=proposal(target);if(!p||p.site!==site||p.base!==revision)fail(409);
              if(p.author===actor.subject)fail(403);if(sourceState(p)!=='current')fail(409);id=p.id;
            }else if(action==='restore'){
              if(target>=revision)fail(409);
              const previous=target&&db.prepare('SELECT proposal FROM dg_site_record_log WHERE site=? AND revision=?').get(site,target);
              if(target&&!previous)fail(409);id=previous?.proposal??null;
              if(id&&proposal(id)?.author===actor.subject)fail(403);
              if(id&&sourceState(proposal(id))!=='current')fail(409);
            }else fail(400);
            db.prepare('INSERT INTO dg_site_record_log VALUES(?,?,?,?,?,?)').run(site,revision+1,id,actor.subject,clock(),reason);
          }
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
        return new Response(null,{status:303,headers:{...headers,location:url.pathname}});
      }
      const rev=last(site)?.revision||0,base='<input type="hidden" name="base" value="'+rev+'"><input type="hidden" name="scope" value="'+esc(initial.scope)+'">';
      let body='<p>当前修订 '+rev+'。主理人提议由另一名运营审核员审阅。</p>';
      if(initial.propose){
        const references=siteSources[site]||[];
        body+=references.length?'<form method="post">'+base+'<input type="hidden" name="action" value="propose"><label>依据 <select name="source">'+references.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.title)+'</option>').join('')+'</select></label><label>中文介绍<textarea name="zh" required maxlength="1200"></textarea></label><label>English introduction<textarea name="en" required maxlength="1200"></textarea></label><button>提交校正</button></form>':'<p>此地点尚未登记可引用的机构来源。</p>';
      }
      if(initial.propose){
        const mine=db.prepare('SELECT * FROM dg_site_proposals WHERE site=? AND base=? AND author=? ORDER BY id DESC').all(site,rev,initial.subject);
        if(mine.length)body+='<h2>我在本修订提交的校正</h2>';
        for(const p of mine)body+='<article><p>建议 '+p.id+' · '+esc(new Date(p.created).toISOString())+'</p><p>'+esc(p.zh)+'</p><p lang="en">'+esc(p.en)+'</p>'+sourceDetail(p)+
          (sourceState(p)==='current'?'<p>待另一名运营审核员审阅。</p>':'<p>请按当前登记出处核对并重新提交。</p>')+'</article>';
      }
      const history=db.prepare('SELECT * FROM dg_site_record_log WHERE site=? ORDER BY revision DESC').all(site);
      if(initial.review){
        body+='<p><a href="/admin/stewards?site='+site+'">返回此地点的审核队列</a></p>';
        const reviewForm=(action,id,label)=>'<form method="post">'+base+'<input type="hidden" name="action" value="'+action+'"><input type="hidden" name="target" value="'+id+'"><label>审阅理由<input name="reason" required maxlength="500"></label><button>'+label+'</button></form>';
        for(const p of db.prepare('SELECT * FROM dg_site_proposals WHERE site=? AND base=? ORDER BY id').all(site,rev)){
          body+='<article><h2>建议 '+p.id+'</h2><p>'+esc(p.author)+' · '+esc(new Date(p.created).toISOString())+'</p><p>'+esc(p.zh)+'</p><p lang="en">'+esc(p.en)+'</p><a href="/monastery/earth/sites/'+site+'#source-'+esc(p.source)+'">核对出处</a>'+sourceDetail(p)+(sourceState(p)!=='current'?'<p>出处已变更或缺少原记录，请主理人核对后重新提交。</p>':initial.subject!==p.author?reviewForm('approve',p.id,'审核采用'):'')+'</article>';
        }
        if(rev)body+=reviewForm('restore',0,'恢复目录原版');
        for(const h of history){
          body+='<p>修订 '+h.revision+' · '+esc(h.reviewer)+' · '+esc(new Date(h.updated).toISOString())+' · '+esc(h.reason)+'</p>';
          const reviewed=h.proposal?proposal(h.proposal):null;
          if(reviewed)body+='<details><summary>查看此次采用的内容和出处</summary><p>'+esc(reviewed.zh)+'</p><p lang="en">'+esc(reviewed.en)+'</p>'+sourceDetail(reviewed)+'</details>';
          if(h.revision<rev&&(!reviewed||reviewed.author!==initial.subject&&sourceState(reviewed)==='current'))body+=reviewForm('restore',h.revision,'恢复修订 '+h.revision);
        }
      }
      return response(200,body,view);
    }catch(e){
      const status=e.status||503;
      return response(status,'<p role="alert">'+({400:'请核对表单与出处。',401:'请登录后重新读取此地点。',403:'当前账户没有此地点的操作权限。',409:'资料版本已改变，请重新读取。'}[status]||'资料服务暂时不可用。')+'</p>'+([401,403].includes(status)?'<a href="/zh/login" target="_blank" rel="noopener">'+(status===401?'登录':'切换登录账户')+'</a>':'')+' <a href="'+url.pathname+'">重新读取</a>');
    }
  }};
}
