// Development adapter for a single tenant's SQLite operations database.
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {assetId,createManagedRightsLedger,intactEdition} from '../../apps/web/src/operations-workbench/managed-rights.mjs';
import {firstBatch,firstBatchCommit} from '../../apps/web/src/canon-first-batch.mjs';
import {operationsForm} from '../../apps/web/src/operations-workbench/form-body.mjs';
import {evaluateRights} from '../../apps/web/src/rights-policy.mjs';

const surfaces = Object.freeze({
  intact:['download','redistribution'],original:['public_display'], index:['fulltext_index','public_display'], embedding:['embedding'], answer:['rag_quote','public_display'],
  download:['public_display','download'], redistribution:['public_display','redistribution'],
  training:['model_training'],
});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const deny=()=>{throw Error('PUBLICATION_UNAVAILABLE');};
const permitted=(surface,grant,at)=>surfaces[surface].every(p=>evaluateRights(grant,p,at).allowed);

export function openPublicationGate({db,tenantId,identity,assertCurrentActor,origin,managedCanonEditions=[],clock=Date.now}) {
  if (!db?.prepare || !assetId(tenantId) || !identity?.canApprovePublication || typeof assertCurrentActor!=='function') deny();
  db.exec(`CREATE TABLE IF NOT EXISTS dg_local_publication (
    tenant TEXT NOT NULL, id TEXT NOT NULL, surface TEXT NOT NULL, submitter TEXT NOT NULL,
    dependencies TEXT NOT NULL, digest TEXT NOT NULL, body BLOB NOT NULL, stage_stamp TEXT NOT NULL, approval TEXT,
    PRIMARY KEY(tenant,id))`);
  db.exec('CREATE TABLE IF NOT EXISTS dg_local_publication_tenant (singleton INTEGER PRIMARY KEY CHECK(singleton=1), tenant TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO dg_local_publication_tenant VALUES(1,?)').run(tenantId);
  if(db.prepare('SELECT tenant FROM dg_local_publication_tenant WHERE singleton=1').get()?.tenant!==tenantId)deny();
  // Receipt-backed editions stay bound on restart, including when the host omits its optional routes.
  db.exec('CREATE TABLE IF NOT EXISTS dg_publication_intake_units(tenant TEXT,unit TEXT,publication TEXT NOT NULL,PRIMARY KEY(tenant,unit))');
  const needsReceipt=db.prepare('SELECT 1 FROM dg_publication_intake_units WHERE tenant=? AND unit=?');
  function intakeRevision(edition){
    if(!needsReceipt.get(tenantId,edition.id))return null;
    const row=db.prepare(`SELECT q.revision,q.descriptor,q.body FROM canon_intake q
      JOIN canon_delivery_receipts r ON r.unit=q.unit AND r.revision=q.revision
      WHERE q.unit=? AND q.state='verified' AND length(q.body)=? AND r.bytes=? AND r.sha256=?`)
      .get(edition.id,edition.sourceBytes,edition.sourceBytes,edition.rawSha256);
    if(!row)deny();
    const pin=JSON.parse(row.descriptor);
    if(pin.unit!==edition.id||pin.version!==firstBatchCommit||pin.sha256!==edition.rawSha256||pin.bytes!==edition.sourceBytes||pin.actions?.download!==true||
       pin.rightsRevision!=='cbeta-taisho-nc-intact:'+edition.headerSha256||hash(row.body)!==edition.rawSha256)deny();
    return row.revision;
  }
  const canonLinks=new Map(),receiptLinks=[];
  for(const {unit,publicationId,requireIntakeReceipt=false} of managedCanonEditions){
    const edition=firstBatch.find(e=>e.id===unit);
    if(!edition||!assetId(publicationId)||canonLinks.has(unit)||typeof requireIntakeReceipt!=='boolean')deny();
    if(requireIntakeReceipt)receiptLinks.push({unit,publicationId});
    canonLinks.set(unit,{edition,publicationId});
  }
  if(receiptLinks.length)transaction(true,()=>{
    const bind=db.prepare('INSERT INTO dg_publication_intake_units VALUES(?,?,?) ON CONFLICT(tenant,unit) DO UPDATE SET publication=excluded.publication');
    for(const {unit,publicationId} of receiptLinks)bind.run(tenantId,unit,publicationId);
  });
  for(const stored of db.prepare('SELECT unit,publication FROM dg_publication_intake_units WHERE tenant=?').all(tenantId)){
    const edition=firstBatch.find(item=>item.id===stored.unit);
    if(!edition||!assetId(stored.publication))deny();
    canonLinks.set(stored.unit,{edition,publicationId:stored.publication});
  }
  const reviewSecret=randomBytes(32);
  db.exec('CREATE TABLE IF NOT EXISTS dg_local_publication_quarantine(tenant TEXT,id TEXT,digest TEXT,reviewer TEXT,at INTEGER,PRIMARY KEY(tenant,id))');
  const cleared=db.prepare('SELECT 1 FROM dg_local_publication_quarantine WHERE tenant=? AND id=?');
  const readTask=db.prepare('SELECT payload FROM dg_ops_tasks WHERE id=?');
  const select=db.prepare('SELECT tenant,id,surface,submitter,dependencies,digest,stage_stamp,approval FROM dg_local_publication WHERE tenant=? AND id=?');
  function transaction(write,fn){
    db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
    try{const result=fn();db.exec('COMMIT');return result;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  async function grants(row){
    // Capture every transitive row the existing ledger visits, and compare its exact
    // serialized content inside the final transaction before marking/serving bytes.
    const inputs=new Map();
    const ledger=createManagedRightsLedger({get(id){
      const raw=readTask.get(id)?.payload;
      if(!raw||(inputs.has(id)&&inputs.get(id)!==raw))deny();
      inputs.set(id,raw);return JSON.parse(raw);
    }});
    const pins=[];
    for(const id of JSON.parse(row.dependencies)){
      const grant=await ledger.getCurrent(id);
      if(grant?.assetId!==id||!permitted(row.surface,grant,clock()))deny();
      pins.push(grant);
    }
    // Use all ledger dependencies, including parents of derived assets.
    let intact=false;
    const intake=new Map();
    for(const raw of inputs.values()){
      const item=JSON.parse(raw),edition=intactEdition(item.registration.sourceId);
      if(!edition)continue;
      intact=true;
      intake.set(edition,intakeRevision(edition));
      if(item.registration.sourceVersion!==firstBatchCommit||item.proof.contentSha256!==edition.headerSha256||row.surface!=='intact'||
         row.digest!==edition.rawSha256||!['download','redistribution'].every(p=>item.registration.permissions[p]==='allowed'))deny();
    }
    if(row.surface==='intact'&&!intact)deny();
    const stampParts=pins.map(g=>[g.assetId,g.rightsVersion,g.evidence.snapshotSha256,g.dependencyStamp]);
    for(const [edition,revision] of intake)if(revision!==null)stampParts.push(['intake',edition.id,revision]);
    return {
      intactEdition:intact,
      stamp:hash(JSON.stringify(stampParts)),
      verify(){
        for(const [edition,revision] of intake)if(intakeRevision(edition)!==revision)deny();
        if([...inputs].some(([id,raw])=>readTask.get(id)?.payload!==raw)||pins.some(g=>!permitted(row.surface,g,clock())))deny();
      }
    };
  }
  function revoked(row){
    const stack=JSON.parse(row.dependencies),seen=new Set();
    while(stack.length){
      const id=stack.pop();if(seen.has(id))continue;
      if(seen.size>=100)return false;
      seen.add(id);
      const raw=readTask.get('rights.'+id)?.payload;
      if(!raw)continue;
      const item=JSON.parse(raw);
      if(item.assetId!==id||item.category!=='asset-rights')continue;
      if(item.status==='withdrawn')return true;
      stack.push(...item.registration.dependsOn);
    }
    return false;
  }
  function same(row){
    const fresh=select.get(tenantId,row.id);
    if(cleared.get(tenantId,row.id)||!fresh||fresh.surface!==row.surface||fresh.dependencies!==row.dependencies||fresh.submitter!==row.submitter||
       fresh.digest!==row.digest||fresh.stage_stamp!==row.stage_stamp)deny();
    return fresh;
  }
  function verifiedBody(row){
    const body=db.prepare('SELECT body FROM dg_local_publication WHERE tenant=? AND id=?').get(tenantId,row.id)?.body;
    if(!body||hash(body)!==row.digest)deny();
    return body;
  }
  function actor(request,principal){
    // Must compare authoritative session/role inside this same synchronous DB transaction.
    if(!principal.authenticated||principal.tenantId!==tenantId || principal.expires<=clock() ||
       assertCurrentActor(db,request,principal)!==true)deny();
  }
  const formStamp=(who,id,digest,op='approve')=>createHmac('sha256',reviewSecret).update(JSON.stringify([tenantId,who.subjectId,who.expires,id,digest,op])).digest('hex');
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return {
    async canonResponse(request){
      const url=new URL(request.url),match=/^\/canon\/zh\/api\/(unit|page|source)\/([^/]+)$/.exec(url.pathname);
      const binding=match&&canonLinks.get(match[2]);
      if(!binding)return null;
      const unavailable=()=>new Response(null,{status:404,headers:{'cache-control':'private, no-store'}});
      if(match[1]!=='source'||url.search||!['GET','HEAD'].includes(request.method))return unavailable();
      const row=select.get(tenantId,binding.publicationId);
      if(row?.surface!=='intact'||row.digest!==binding.edition.rawSha256)return unavailable();
      const target=new URL('/local-publication/intact/'+binding.publicationId,url);
      const result=await this.publicResponse(new Request(target,{method:request.method}));
      if(result.status===200)result.headers.set('content-disposition','attachment; filename="'+binding.edition.id+'.xml"');
      return result;
    },
    async reviewResponse(request){
      const headers={'cache-control':'private, no-store','content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
      try{
        const url=new URL(request.url);
        if(!origin||url.origin!==origin||url.pathname!=='/admin/rights/publications')deny();
        const principal=await identity.resolve(request,tenantId);
        if(principal.role!=='reviewer')deny();
        transaction(false,()=>actor(request,principal));
        if(request.method==='POST'){
          if(url.search||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')deny();
          const form=await operationsForm(request,['id','digest','stamp','op'],2048);
          const op=form.op??'approve';
          if(!['approve','quarantine'].includes(op)||!assetId(form.id)||!/^[a-f0-9]{64}$/.test(form.digest)||form.stamp!==formStamp(principal,form.id,form.digest,op))deny();
          if(op==='quarantine'){
            transaction(true,()=>{
              actor(request,principal);
              const row=select.get(tenantId,form.id);
              if(!row||row.digest!==form.digest||!revoked(row))deny();
              if(!cleared.get(tenantId,row.id)){
                db.prepare('UPDATE dg_local_publication SET body=? WHERE tenant=? AND id=?').run(Buffer.alloc(0),tenantId,row.id);
                db.prepare('INSERT INTO dg_local_publication_quarantine VALUES(?,?,?,?,?)').run(tenantId,row.id,row.digest,principal.subjectId,clock());
              }
            });
            return new Response(null,{status:303,headers:{...headers,location:url.pathname+'?cleanup=1'}});
          }
          await this.approve(request,form.id,form.digest,principal);
          return new Response(null,{status:303,headers:{...headers,location:url.pathname}});
        }
        if(['GET','HEAD'].includes(request.method)&&url.searchParams.has('item')){
          const id=url.searchParams.get('item');
          if([...url.searchParams].length!==1||!assetId(id))deny();
          const row=select.get(tenantId,id);if(!row||row.approval)deny();
          const checked=await grants(row);
          const bytes=transaction(false,()=>{
            actor(request,principal);checked.verify();
            const fresh=same(row);if(fresh.approval||fresh.stage_stamp!==checked.stamp)deny();
            return verifiedBody(fresh);
          });
          return new Response(request.method==='HEAD'?null:bytes,{headers:{...headers,'content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff'}});
        }
        const cleanup=url.searchParams.get('cleanup')==='1';
        const after=url.searchParams.get('after');
        if(!['GET','HEAD'].includes(request.method)||[...url.searchParams].some(([key])=>key!=='after'&&!(cleanup&&key==='cleanup'&&url.searchParams.getAll(key).length===1))||url.searchParams.getAll('after').length>1||after!==null&&!assetId(after))deny();
        const rows=db.prepare('SELECT id,surface,submitter,dependencies,digest FROM dg_local_publication p WHERE tenant=? AND '+(cleanup?'1':'approval IS NULL')+' AND NOT EXISTS(SELECT 1 FROM dg_local_publication_quarantine q WHERE q.tenant=p.tenant AND q.id=p.id) AND id>? ORDER BY id LIMIT 26').all(tenantId,after||'');
        if(cleanup){
          const cards=rows.slice(0,25).filter(revoked).map(r=>'<article><h2>'+esc(r.id)+'</h2><p>'+esc(r.surface)+' · '+esc(r.digest)+'</p><form method="post"><input type="hidden" name="op" value="quarantine"><input type="hidden" name="id" value="'+esc(r.id)+'"><input type="hidden" name="digest" value="'+esc(r.digest)+'"><input type="hidden" name="stamp" value="'+formStamp(principal,r.id,r.digest,'quarantine')+'"><button>清除本地副本</button></form></article>');
          transaction(false,()=>actor(request,principal));
          return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><main><a href="'+url.pathname+'">返回审校</a><h1>已撤权的本地发布副本</h1>'+(cards.join('')||'<p>本页没有已撤权的副本。</p>')+(rows.length>25?'<a href="?cleanup=1&amp;after='+encodeURIComponent(rows[24].id)+'">检查下一页</a>':'')+'</main></html>',{headers});
        }
        const cards=rows.slice(0,25).map(r=>'<article><h2>'+esc(r.id)+'</h2><p>'+esc(r.surface)+' · 提交人 '+esc(r.submitter)+'</p><p>依赖 '+esc(JSON.parse(r.dependencies).join('、'))+'</p><p>内容 SHA-256 '+esc(r.digest)+'</p><a href="?item='+encodeURIComponent(r.id)+'">核对待审内容</a>'+
          (r.submitter===principal.subjectId?'<p>须由另一位审核员处理。</p>':'<form method="post"><input type="hidden" name="id" value="'+esc(r.id)+'"><input type="hidden" name="digest" value="'+esc(r.digest)+'"><input type="hidden" name="stamp" value="'+formStamp(principal,r.id,r.digest)+'"><button>核对当前许可并批准</button></form>')+'</article>');
        transaction(false,()=>actor(request,principal));
        return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><main><a href="/admin/rights">来源权利登记</a><h1>发布前审校</h1><a href="?cleanup=1">处理已撤权的本地发布副本</a>'+ (cards.join('')||'<p>没有待审内容。</p>')+(rows.length>25?'<a href="?after='+encodeURIComponent(rows[24].id)+'">下一页</a>':'')+'</main></html>',{headers});
      }catch{return new Response(null,{status:403,headers});}
    },
    // Trusted ingest calls this with its own provenance and finalized output bytes.
    // Never accept dependency lists or precomputed answer/cache bytes from public clients.
    async stage({request,id,surface,dependencies,bytes}){
      if(!assetId(id)||!Object.hasOwn(surfaces,surface)||!Array.isArray(dependencies)||!dependencies.length||
         dependencies.length>32||!dependencies.every(assetId)||new Set(dependencies).size!==dependencies.length||
         !(bytes instanceof Uint8Array)||!bytes.length||bytes.length>1048576)deny();
      const body=Buffer.from(bytes), refs=JSON.stringify([...dependencies].sort()), digest=hash(body);
      const who=await identity.resolve(request,tenantId);
      if(!who.authenticated||!['editor','reviewer'].includes(who.role))deny();
      const checked=await grants({dependencies:refs,surface,digest});
      return transaction(true,()=>{
        actor(request,who);checked.verify();if(!['editor','reviewer'].includes(who.role))deny();
        const existing=select.get(tenantId,id);
        if(existing){
          if(cleared.get(tenantId,id))deny();
          if(existing.submitter!==who.subjectId||existing.surface!==surface||existing.dependencies!==refs||existing.digest!==digest||existing.stage_stamp!==checked.stamp)deny();
          return {id,digest};
        }
        db.prepare('INSERT INTO dg_local_publication VALUES(?,?,?,?,?,?,?,?,NULL)').run(tenantId,id,surface,who.subjectId,refs,digest,body,checked.stamp);
        return {id,digest};
      });
    },
    async approve(request,id,digest,expectedActor){
      const row=select.get(tenantId,id);
      if(!row||row.digest!==digest)deny();
      const who=await identity.resolve(request,tenantId);
      if(expectedActor&&(expectedActor.subjectId!==who.subjectId||expectedActor.expires!==who.expires))deny();
      if(!identity.canApprovePublication(who,{tenantId,submittedBy:row.submitter}))deny();
      const checked=await grants(row);
      return transaction(true,()=>{
        actor(request,who);checked.verify();
        const fresh=same(row);
        if(fresh.stage_stamp!==checked.stamp)deny();
        verifiedBody(fresh);
        if(fresh.approval){
          const existing=JSON.parse(fresh.approval);
          if(existing.stamp!==checked.stamp||existing.digest!==fresh.digest)deny();
          return existing;
        }
        const approval={stamp:checked.stamp,reviewer:who.subjectId,at:clock(),digest};
        db.prepare('UPDATE dg_local_publication SET approval=? WHERE tenant=? AND id=?').run(JSON.stringify(approval),tenantId,id);
        return approval;
      });
    },
    async publicResponse(request){
      const url=new URL(request.url);
      const m=/^\/local-publication\/(intact|original|index|answer|download|redistribution)\/([A-Za-z0-9_-]{1,90})$/.exec(url.pathname);
      const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','content-type':'application/octet-stream'};
      try{
        if(!m||url.search||!['GET','HEAD'].includes(request.method))deny();
        const row=select.get(tenantId,m[2]);if(row?.surface!==m[1]||!row.approval)deny();
        const checked=await grants(row);
        const bytes=transaction(false,()=>{
          checked.verify();const fresh=same(row);
          const approval=JSON.parse(fresh.approval);
          if(approval.stamp!==checked.stamp||approval.digest!==fresh.digest)deny();
          return verifiedBody(fresh);
        });
        if(checked.intactEdition){
          headers.link='<https://cbeta.org/copyright>; rel="describedby", <https://creativecommons.org/licenses/by-nc-sa/4.0/>; rel="license"';
          headers['x-cbeta-source-commit']=firstBatchCommit;
        }
        return new Response(request.method==='HEAD'?null:bytes,{headers});
      }catch{return new Response(null,{status:404,headers});}
    }
  };
}
