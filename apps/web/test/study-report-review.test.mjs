import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPrivateStudyApplication} from '../../../iterations-20261029/private-study-ui/application.mjs';
import {createIdentityBoundary} from '../src/identity-boundary.mjs';
import {createRouter} from '../src/create-router.mjs';

test('private reports reach independent review only on handoff; authoritative versions, processors and permissions survive reopen',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'report-review-')),origin='https://dharmagate.us';
  let drift=false,asset='licensed-source';
  let db,router,tenant='one',withdrawn=false,withdrawalPin=4,withdrawSource='old',changeDuringRead=false;
  const sessions=new Map([['owner','member'],['other','member'],['reviewer','reviewer'],['staff2','reviewer']]);
  const boundary=createIdentityBoundary({
    readLegacySession:req=>{const id=req.headers.get('cookie');return sessions.has(id)?{user:{id},expires:new Date(Date.now()+120000).toISOString()}:null;},
    lookupMembership:(id,tenantId)=>({tenantId,subjectId:id,role:sessions.get(id)})
  });
  const excluded=new Set();
  const identity={...boundary,canReviewCorrection(actor,scope){
    return boundary.canReviewCorrection(actor,scope)&&!excluded.has(scope.submittedBy);
  }};
  const open=()=>{
    db?.close();db=new DatabaseSync(join(dir,'study.sqlite'));
    const app=createPrivateStudyApplication({enabled:true,db,tenantId:tenant,identity,
      resolveCitation:({versionId,segmentKey})=>withdrawn&&versionId==='old'?null:{segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:'a'.repeat(64)},
      readReportEvidence:({versionId,locator})=>{
        if(changeDuringRead){sessions.set('reviewer','member');changeDuringRead=false;}
        if(versionId==='old'&&withdrawn||locator==='mn2:99')return null;
        return {workId:versionId==='other-work'?'other':'mn2',versionId,locator,published:true,current:true,actions:{read:true},
          contentSha256:(versionId==='old'&&!drift?'a':'b').repeat(64),assetId:asset,originalText:'NEVER_STORE'};
      },
      reportRightsStore:{get:id=>id==='rights.licensed-source'&&{category:'asset-rights',assetId:'licensed-source',status:withdrawn?'withdrawn':'approved',
        registration:{sourceVersion:withdrawSource},cleanup:{withdrawnVersion:withdrawalPin},rightsVersion:4,contact:'NEVER_STORE'}}
    });
    router=createRouter({fetch:()=>new Response('original site')},'Home',{privateStudy:app});
  };
  open();t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const send=async(user,path,body,method)=>{const r=await router.fetch(new Request(origin+path,{method:method||(body?'POST':'GET'),
    headers:{cookie:user,origin,'sec-fetch-site':'same-origin','x-dg-study-request':'1','content-type':'application/json'},
    ...(body?{body:JSON.stringify(body)}:{})}));return {status:r.status,data:r.headers.get('content-type')?.includes('application/json')?await r.json():await r.text()};};
  const reports='/api/study/reports',review='/api/study/report-review';
  const submit=(category,as='owner')=>send(as,reports,{category,versionId:'old',segmentKey:'mn2:1.1',complaint:'Private evidence '+category,requestId:crypto.randomUUID()});
  const decision=(user,id,action,expectedRevision,extra={})=>send(user,review,{id,action,expectedRevision,...(['decline','correct','withdrawn'].includes(action)?{reason:'开发样本：已逐项核查'}:{}),requestId:crypto.randomUUID(),...extra});
  const ids={};for(const cat of ['misquotation','typo','rights'])ids[cat]=(await submit(cat)).data.id;
  assert.equal((await send('reviewer','/study/report-review')).status,200);
  assert.equal((await send('other','/study/report-review')).status,403);
  assert.equal((await send('guest',review)).status,401);
  assert.deepEqual((await send('reviewer',review)).data.items,[]);
  db.prepare("INSERT INTO study_reports VALUES(?,?,?,?,?,?,?,'submitted',1)").run('one','other','legacy-report','old','mn2:1.1','typo','Legacy private complaint');
  assert.equal((await decision('reviewer','legacy-report','triage',1)).status,404);
  assert.equal((await decision('other','legacy-report','share',1)).status,200);
  assert.equal((await decision('reviewer','legacy-report','triage',2)).status,200);
  assert.equal((await decision('reviewer','legacy-report','decline',3,{reason:undefined})).status,400);
  assert.equal((await decision('reviewer','legacy-report','decline',3,{reason:' '.repeat(3)})).status,400);
  assert.equal((await decision('reviewer','legacy-report','decline',3)).status,200);
  assert.equal((await send('other',reports)).data.reports[0].history.at(-1).reason,'开发样本：已逐项核查');

  assert.equal((await decision('other',ids.typo,'share',1)).status,404);
  assert.equal((await decision('reviewer',ids.typo,'triage',1)).status,404);
  assert.deepEqual((await send('other',reports)).data.reports.map(r=>r.id),['legacy-report']);
  const privateOwn=(await submit('typo','reviewer')).data.id;
  await decision('reviewer',privateOwn,'share',1);
  assert.equal((await decision('reviewer',privateOwn,'triage',2)).status,403);
  const shareTypo=()=>decision('owner',ids.typo,'share',1,{requestId:'share-'+ids.typo});
  withdrawn=true;assert.equal((await shareTypo()).status,409);
  assert.equal((await decision('owner',ids.rights,'share',1,{requestId:'share-'+ids.rights})).status,200);
  withdrawn=false;drift=true;assert.equal((await shareTypo()).status,409);
  drift=false;asset='other-asset';assert.equal((await shareTypo()).status,409);asset='licensed-source';
  assert.equal((await send('owner',reports)).data.reports.find(row=>row.id===ids.typo).status,'submitted');
  assert.ok(!(await send('reviewer',review)).data.items.some(row=>row.id===ids.typo));
  for(const id of Object.values(ids)){
    const batch=await Promise.all([1,2].map(()=>decision('owner',id,'share',1,{requestId:'share-'+id})));
    assert.deepEqual(batch.map(x=>x.status),[200,200]);
    assert.equal((await decision('reviewer',id,'triage',2)).status,200);
  }
  const seed=db.prepare("INSERT INTO study_reports VALUES('one',?,?,'old','mn2:1.1','typo',?,'queued',2)");
  for(let i=0;i<32;i++)seed.run(i<29?'other':'owner','fixture-'+String(i).padStart(2,'0'),'queue fixture');
  excluded.add('other');
  const scoped=(await send('reviewer',review)).data;
  assert.ok(scoped.items.some(row=>row.id==='fixture-31'));
  assert.ok(!scoped.items.some(row=>row.id==='fixture-00'));
  assert.equal(scoped.next,null);
  assert.equal((await decision('reviewer','fixture-00','triage',2)).status,403);
  excluded.clear();
  const firstPage=(await send('reviewer',review)).data;
  assert.equal(firstPage.items.length,25);
  assert.equal(firstPage.next,firstPage.items.at(-1).id);
  const secondPage=(await send('reviewer',review+'?after='+firstPage.next)).data;
  assert.ok(secondPage.items.every(row=>row.id>firstPage.next));
  assert.equal(secondPage.next,null);
  db.prepare("DELETE FROM study_reports WHERE tenant='one' AND id LIKE 'fixture-%'").run();
  assert.equal((await decision('reviewer',ids.rights,'withdrawn',3)).status,409);
  assert.equal((await decision('reviewer',ids.typo,'correct',3,{versionId:'old'})).status,409);
  assert.equal((await decision('reviewer',ids.typo,'correct',3,{versionId:'other-work'})).status,409);
  changeDuringRead=true;assert.equal((await decision('reviewer',ids.typo,'correct',3,{versionId:'new'})).status,403);
  sessions.set('reviewer','reviewer');
  assert.equal((await decision('reviewer',ids.typo,'correct',3,{versionId:'new',segmentKey:'mn2:99'})).status,409);
  const fix={versionId:'new',segmentKey:'mn2:2.1',requestId:'relocated-typo'};
  assert.equal((await decision('reviewer',ids.typo,'correct',3,fix)).status,200);
  assert.equal((await decision('reviewer',ids.typo,'correct',3,fix)).status,200);
  assert.equal((await decision('reviewer',ids.typo,'correct',3,{...fix,segmentKey:'mn2:3'})).status,409);
  assert.equal((await decision('reviewer',ids.typo,'correct',3,{...fix,reason:'changed'})).status,409);
  assert.equal((await decision('staff2',ids.typo,'decline',3)).status,409);
  assert.equal((await decision('staff2',ids.misquotation,'correct',3,{versionId:'new'})).status,200);
  withdrawn=true;withdrawSource='another-version';assert.equal((await decision('reviewer',ids.rights,'withdrawn',3)).status,409);
  withdrawSource='old';withdrawalPin=3;assert.equal((await decision('reviewer',ids.rights,'withdrawn',3)).status,409);
  withdrawalPin=4;assert.equal((await decision('reviewer',ids.rights,'withdrawn',3)).status,200);
  open();const {reports:restored}= (await send('owner',reports)).data;
  for(const row of restored){
    assert.equal(row.version_id,'old');assert.equal(row.history[0].original.versionId,'old');assert.equal(row.revision,4);
    if(row.category==='typo'){assert.equal(row.history[0].original.locator,'mn2:1.1');assert.equal(row.history[2].replacement.locator,'mn2:2.1');}
    assert.equal(row.history[2].reason,'开发样本：已逐项核查');
    assert.match(row.history[2].processor,/^审核员-/);
    const audit=db.prepare('SELECT actor FROM study_report_history WHERE report_id=? AND revision=4').get(row.id);
    assert.equal(audit.actor,row.category==='misquotation'?'staff2':'reviewer');
    if(row.category==='rights')assert.equal(row.history[2].withdrawal.rightsVersion,4);
    else assert.equal(row.history[2].replacement.versionId,'new');
  }
  const notice='/api/study/report-notice',reading={id:ids.typo,revision:4};
  assert.equal(restored.length,3);
  assert.ok(restored.every(row=>row.decisionUnread===true));
  assert.equal((await send('other',notice,reading)).status,404);
  assert.equal((await send('owner',notice,{...reading,revision:3})).status,404);
  for(let i=0;i<2;i++)assert.equal((await send('owner',notice,reading)).status,200);
  open();
  assert.equal((await send('owner',reports)).data.reports.find(r=>r.id===ids.typo).decisionUnread,false);
  assert.equal((await send('owner',reports)).data.reports.filter(r=>r.decisionUnread).length,2);
  assert.doesNotMatch(JSON.stringify(restored),/NEVER_STORE|staff2/);
  tenant='two';open();assert.deepEqual((await send('owner',reports)).data.reports,[]);assert.deepEqual((await send('staff2',review)).data.items,[]);
  tenant='one';open();await send('owner','/api/study/private-data',{confirm:'DELETE_MY_PRIVATE_STUDY'},'DELETE');
  assert.equal(db.prepare("SELECT count(*) n FROM study_report_history WHERE owner='owner'").get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM study_report_notices WHERE owner='owner'").get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM study_report_pins WHERE owner='owner'").get().n,0);
});
