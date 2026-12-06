import {recoverHistoricalNavigation} from './historical-navigation.mjs';
import {eventLoginReturn} from '../../apps/web/src/operations-workbench/event-paths.mjs';
import {sendPreviewResponse} from './send-preview-response.mjs';
// Local development bindings only. Run: node tools/cloud-practice/steward-preview.mjs
import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {studyLibrarySearch} from './study-library-search.mjs';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createFilmLibrary} from '../../apps/web/src/film-library.mjs';
import {createVideoStudyLibrary} from '../../apps/web/src/video-study-library.mjs';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';
import {readFile,stat} from 'node:fs/promises';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';
import {createPracticeOnline,activityPath,sittingPath} from './practice-online.mjs';
import {recordsPath,createAccountPracticeRecords} from './account-practice-records.mjs';
import {createChantAccountGoal} from './chant-account-goal.mjs';
import {localBrandAssets} from './local-brand-assets.mjs';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {practiceCanonReader} from './practice-canon-reader.mjs';
import {createPracticeApplication} from '../../apps/web/src/practice/application.mjs';
import {openMullerStudy} from './private-study-muller.mjs';
import {openOperationsEvidence} from './operations-bilara-evidence.mjs';
import {openStudyTranslation} from './private-study-bilara.mjs';
import {changedLoginSession,readDevelopmentVerifier} from '../accounts/steward-development-credentials.mjs';
import {createServer} from 'node:http';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createAdminCsrf} from "../../apps/web/src/resource-admin-csrf.mjs";
import {createSiteRecordWorkbench} from './site-record-workbench.mjs';
import {randomUUID,randomBytes,createHash,createHmac} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {createOperationsWorkbench} from '../../apps/web/src/operations-workbench/application.mjs';
import {createD1OperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';
import {createAnswerReviewDesk,reviewPath} from '../evidence-search/quality-candidates/review-desk.mjs';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';

function inspectDevelopmentDatabase(db,mode){
  const marker=db.prepare("SELECT type FROM main.sqlite_master WHERE name='dev_login_mode'").get();
  if(marker){
    if(marker.type!=='table')throw Error('INVALID_DEVELOPMENT_DATABASE_MARKER');
    const rows=db.prepare('SELECT id,mode FROM main.dev_login_mode LIMIT 2').all();
    if(rows.length!==1||rows[0].id!==1||rows[0].mode!==mode)throw Error('INCOMPATIBLE_DEVELOPMENT_LOGIN_MODE');
    return true;
  }
  // Shared operations tables alone do not identify a development account database.
  if(db.prepare('SELECT 1 FROM main.sqlite_master LIMIT 1').get()||
     db.prepare('PRAGMA application_id').get().application_id!==0||
     db.prepare('PRAGMA user_version').get().user_version!==0)
    throw Error('EXPECTED_EMPTY_OR_MARKED_DEVELOPMENT_DATABASE');
  return false;
}

export async function openDevelopmentDatabase(database,mode){
  if(!['credential-bound','account-picker-fixture'].includes(mode))throw Error('INVALID_DEVELOPMENT_LOGIN_MODE');
  if(database!==':memory:'){
    let present;
    try{present=await stat(database);}catch(error){if(error.code!=='ENOENT')throw error;}
    if(present?.size){
      const existing=new DatabaseSync(database,{readOnly:true});
      try{inspectDevelopmentDatabase(existing,mode);}finally{existing.close();}
    }
  }
  const db=new DatabaseSync(database);
  try{
    db.exec('BEGIN IMMEDIATE');
    // Recheck under the writer lock before claiming a new database.
    if(!inspectDevelopmentDatabase(db,mode)){
      db.exec('CREATE TABLE dev_login_mode(id INTEGER PRIMARY KEY CHECK(id=1),mode TEXT NOT NULL)');
      db.prepare('INSERT INTO dev_login_mode VALUES(1,?)').run(mode);
    }
    db.exec('COMMIT');
    return db;
  }catch(error){if(db.isTransaction)db.exec('ROLLBACK');db.close();throw error;}
}

export async function startStewardPreview({port=0,brandEntry=false,database=':memory:',yardSessions=false,fixedRoomSessions=false,studyTranslationFile,credentialFile,fixtureAccounts=false,privateMedia,evidencePreviewFactory,studyMullerFile,studyQuoteGrantFile,answerReviews,canonXml,m9Development}={}){
  if(typeof fixtureAccounts!=='boolean' || (credentialFile!==undefined)===fixtureAccounts)throw Error('EXACTLY_ONE_DEVELOPMENT_LOGIN_MODE_REQUIRED');
  // Synthetic account choice is explicit and lives in a separate database.
  // A credential-bound database can never be opened as an account-picker preview (or vice versa).
  if(evidencePreviewFactory&&(typeof evidencePreviewFactory!=='function'||!credentialFile))throw Error('CREDENTIAL_BOUND_EVIDENCE_PREVIEW_REQUIRED');
  if(studyQuoteGrantFile&&!studyMullerFile)throw Error('REGISTERED_MULLER_SOURCE_REQUIRED');
  if(studyMullerFile&&(!credentialFile||!studyTranslationFile||evidencePreviewFactory))throw Error('TWO_SOURCE_CREDENTIAL_BOUND_PREVIEW_REQUIRED');
  if(privateMedia&&(!credentialFile||!Array.isArray(privateMedia.assets)||!privateMedia.bucket||typeof privateMedia.ledger?.getCurrent!=='function'))throw Error('CREDENTIAL_BOUND_PRIVATE_MEDIA_REQUIRED');
  if(answerReviews&&!credentialFile)throw Error('CREDENTIAL_BOUND_REVIEW_REQUIRED');
  if(m9Development&&(!credentialFile||typeof m9Development.mount!=='function'||!['local-reviewer','local-demo','local-second'].includes(m9Development.hostSubject)))throw Error('CREDENTIAL_BOUND_M9_HOST_REQUIRED');
  const verifier=credentialFile===undefined?null:await readDevelopmentVerifier(credentialFile);
  const mode=verifier?'credential-bound':'account-picker-fixture';
  const db=await openDevelopmentDatabase(database,mode);
  db.exec(`CREATE TABLE IF NOT EXISTS dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,revision INTEGER,updated_at INTEGER,payload TEXT);
    CREATE TABLE IF NOT EXISTS dg_ops_events(task_id TEXT,revision INTEGER,payload TEXT,PRIMARY KEY(task_id,revision));
    CREATE TABLE IF NOT EXISTS dg_ops_requests(actor TEXT,request_id TEXT,digest TEXT,result TEXT,PRIMARY KEY(actor,request_id));
    CREATE TABLE IF NOT EXISTS dev_reviewer_grants(subject TEXT PRIMARY KEY,enabled INTEGER NOT NULL CHECK(enabled IN (0,1)));
    INSERT OR IGNORE INTO dev_reviewer_grants VALUES('local-reviewer',1),('local-reviewer-2',1);
    CREATE TEMP VIEW dev_reviewers AS SELECT subject FROM dev_reviewer_grants WHERE enabled=1;
    CREATE TEMP TABLE dev_sessions(token TEXT PRIMARY KEY,subject TEXT NOT NULL,expires INTEGER NOT NULL);`);
  function statement(sql,args=[]){
    const stmt=db.prepare(sql);
    return {bind:(...values)=>statement(sql,values),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)};
  }
  const token=req=>/(?:^|;\s*)dg_steward_dev=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.get('cookie')||'')?.[1]||'';
  const evidenceForOperations=openOperationsEvidence();
  db.function('dg_current_public_evidence',(versionId,locator,workId,hash)=>{
    const current=evidenceForOperations.read({versionId,locator});
    return Number(current?.workId===workId&&current?.contentSha256===hash);
  });
  const store=createD1OperationsStore({prepare:statement,batch(statements){
    db.exec('BEGIN IMMEDIATE');try{for(const s of statements)s.run();db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
  }},{mutationGuard:({actor,request,action,evidencePins=[]})=>[statement(
    "SELECT CASE WHEN EXISTS(SELECT 1 FROM dev_sessions WHERE token=? AND subject=? AND expires>? AND (?<>'operations.review' OR subject IN (SELECT subject FROM dev_reviewers))) THEN 1 ELSE abs(-9223372036854775808) END",
    [token(request),actor.subject,Date.now(),action]),...evidencePins.map(pin=>statement(
      'SELECT CASE WHEN dg_current_public_evidence(?,?,?,?) THEN 1 ELSE abs(-9223372036854775808) END',
      [pin.versionId,pin.locator,pin.workId,pin.contentSha256]))]});
  let origin,app,closeM9;
  const server=createServer(async(req,res)=>{
    try{
      if(!origin||req.headers.host!==new URL(origin).host||!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return;}
      const init={method:req.method,headers:req.headers};
      if(!['GET','HEAD'].includes(req.method)){init.body=req;init.duplex='half';}
      const result=await app.fetch(new Request(new URL(req.url,origin),init));
      await sendPreviewResponse(result,req.method,res);
    }catch{if(res.headersSent||res.destroyed){res.destroy();return;}res.writeHead(500);res.end();}
  });
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
    origin='http://127.0.0.1:'+server.address().port;
    const tenantId='local-development';
    const loginStateKey=verifier&&randomBytes(32);
    const logoutTokens=verifier&&await createAdminCsrf(randomBytes(32),{ttlMs:3600000});
    const identity=createIdentityBoundary({
      readLegacySession(request){
        const session=db.prepare('SELECT subject,expires FROM dev_sessions WHERE token=?').get(token(request));
        return session&&{user:{id:session.subject},expires:new Date(session.expires).toISOString()};
      },
      lookupMembership(subjectId,tenant){
        if(tenant!==tenantId)return null;
        const reviewer=!!db.prepare('SELECT 1 FROM dev_reviewers WHERE subject=?').get(subjectId);
        return {subjectId,tenantId,role:reviewer?'reviewer':'member'};
      }
    });
    const nativeCanon=canonXml?await practiceCanonReader(canonXml):null;
    const research=nativeCanon?JSON.parse(await readFile(new URL('../../apps/web/data/practice-research.json',import.meta.url),'utf8')):undefined;
    const accountGoal=verifier&&createChantAccountGoal({db,origin,identity,tenantId,sessionToken:token,formTokens:await createAdminCsrf(randomBytes(32))});
    const metricOptions=verifier&&{db,origin,identity,tenantId,sessionToken:token,formTokens:await createAdminCsrf(randomBytes(32))};
    const practiceOnline=verifier&&createPracticeOnline({...metricOptions,formTokens:await createAdminCsrf(randomBytes(32),{ttlMs:3600000})});
    const practiceSitting=verifier&&createPracticeOnline({...metricOptions,formTokens:await createAdminCsrf(randomBytes(32),{ttlMs:3600000})},'sitting');
    const practiceRecords=verifier&&createAccountPracticeRecords({...metricOptions,online:practiceOnline,sitting:practiceSitting});
    const practice=(privateMedia||accountGoal)&&createPracticeApplication({research,accountGoal,accountRecords:Boolean(practiceRecords),media:privateMedia&&{
      privateR2:{assets:privateMedia.assets,identity},ledger:privateMedia.ledger,
      tracks:privateMedia.tracks,loadCues:privateMedia.loadCues
    }});
    const operations=createOperationsWorkbench({enabled:true,adminHome:true,store,origin,eventLoginReturnEnabled:Boolean(verifier),m9PilotEnabled:Boolean(m9Development),m9RoomAvailable:Boolean(m9Development),clock:m9Development?.clock,canReviewSiteRecord:(request,site)=>directoryRecords.canReview(request,site),allowLoopbackPreview:true,readEvidence:evidenceForOperations.read,publicEvidenceReferences:evidenceForOperations.publicReferences,stewardFormTokens:await createAdminCsrf(randomBytes(32)),
      async authorize(request,{action}){
        const principal=await identity.resolve(request,tenantId);
        if(!principal.authenticated)return null;
        const reviewer=principal.role==='reviewer';
        if(action==='events.host'){
          const appointed=Boolean(m9Development&&principal.subjectId===m9Development.hostSubject);
          return {allowed:appointed,scope:appointed?'all':'own',subject:principal.subjectId,sessionRevision:token(request),expiresAt:principal.expires};
        }
        return {allowed:['operations.read','operations.submit'].includes(action)||Boolean(verifier&&action==='events.attend')||['operations.workbench','operations.review'].includes(action)&&reviewer,
          scope:reviewer?'all':'own',subject:principal.subjectId,sessionRevision:token(request),expiresAt:principal.expires};
      }});
    const directoryRecords=createSiteRecordWorkbench({db,origin,authorize(request,site){
      const session=token(request),user=db.prepare('SELECT subject FROM dev_sessions WHERE token=? AND expires>?').get(session,Date.now());
      if(!user)return null;
      const review=!!db.prepare('SELECT 1 FROM dev_reviewers WHERE subject=?').get(user.subject);
      const propose=!!db.prepare("SELECT 1 FROM dg_ops_tasks WHERE owner=? AND status='approved' AND json_extract(payload,'$.category')='steward' AND json_extract(payload,'$.siteId')=?").get(user.subject,site);
      const scope=createHash('sha256').update(JSON.stringify(['directory-record',session,site])).digest('hex');
      return {subject:user.subject,scope,review,propose};
    }});
    app=createMonasteryEntry({async fetch(request){
      const url=new URL(request.url);
      if(yardSessions&&url.pathname==='/development/yard-session'){
        const headers={'cache-control':'no-store'};
        if(request.method!=='GET')return new Response(null,{status:405,headers});
        const row=db.prepare('SELECT subject FROM dev_sessions WHERE token=? AND expires>?').get(token(request),Date.now());
        return row?Response.json({id:row.subject},{headers}):new Response(null,{status:401,headers});
      }
      const result=await operations.fetch(request);if(result)return result;
      const signingOut=verifier&&['/zh/logout','/en/logout'].includes(url.pathname);
      if(signingOut||['/zh/login','/en/login'].includes(url.pathname)){
        const en=url.pathname.startsWith('/en/'),label=en?'Sign in as local test applicant':'以本地开发申请人登录';
        const headers={'cache-control':'no-store','content-type':'text/html;charset=utf-8','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
        const returnTo=verifier&&url.search?eventLoginReturn(url.searchParams.get('returnTo'),en?'en':'zh'):null;
        if(verifier&&url.search&&(!returnTo||[...url.searchParams].length!==1))return new Response(null,{status:400,headers});
        function scriptNonce(){
          const notice=randomUUID();
          headers['content-security-policy']+="; script-src 'nonce-"+notice+"'";
          return notice;
        }
        function authChangeScript(destination=null){
          const notice=scriptNonce();
          const resume=destination?'location.replace('+JSON.stringify(destination)+')':'';
          return '<script nonce="'+notice+'">try{if(window.BroadcastChannel){const c=new BroadcastChannel("dg-steward-auth");c.postMessage("changed");c.close()}else{try{localStorage.setItem("dg.steward.auth-change","changed");localStorage.removeItem("dg.steward.auth-change")}catch{}}}finally{'+resume+'}</script>';
        }
        const language=en?'en':'zh';
        const logoutPath='/'+language+'/logout'+(returnTo?'?returnTo='+encodeURIComponent(returnTo):'');
        const currentSession=()=>{
          const sessionId=token(request);
          const row=db.prepare('SELECT subject FROM dev_sessions WHERE token=? AND expires>?').get(sessionId,Date.now());
          return row&&{sessionId,user:{id:row.subject}};
        };
        async function logoutForm(session){
          if(!session)return '';
          const proof=await logoutTokens.issue(session);
          return '<form method="post" action="'+logoutPath+'"><input type="hidden" name="proof" value="'+proof+'"><input type="submit" value="'+(en?'Sign out':'退出登录')+'"></form>';
        }
        // A form marker identifies the rendered session without exposing its cookie.
        const loginFormState=()=>createHmac('sha256',loginStateKey).update(currentSession()?.sessionId||'anonymous').digest('hex');
        function changedSessionPage(){
          const loginPath=logoutPath.replace('/logout','/login');
          const title=en?'Your sign-in changed':'登录状态已变更';
          return new Response('<!doctype html><html lang="'+language+'"><meta charset="utf-8"><title>'+title+'</title><h1>'+title+'</h1><a href="'+loginPath+'">'+(en?'Review current sign-in':'查看当前登录状态')+'</a></html>',{status:409,headers});
        }
        if(signingOut){
          if(request.method!=='POST')return new Response(null,{status:405,headers:{...headers,allow:'POST'}});
          if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')return new Response(null,{status:403,headers});
          const session=currentSession();
          const proof=new URLSearchParams(await request.text()).get('proof');
          if(!session||!await logoutTokens.verify(proof,session)){
            return changedSessionPage();
          }
          db.prepare('DELETE FROM dev_sessions WHERE token=?').run(session.sessionId);
          headers['set-cookie']='dg_steward_dev=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0';
          const title=en?'Signed out':'已退出登录';
          const link=returnTo?(en?'Return to invitation':'返回邀请'):(en?'Main site':'返回主站');
          return new Response('<!doctype html><html lang="'+language+'"><meta charset="utf-8"><title>'+title+'</title><h1>'+title+'</h1><a href="'+(returnTo||('/?lang='+language))+'">'+link+'</a>'+authChangeScript()+'</html>',{headers});
        }
        const credentialPage=async failed=>{
          const title=en?'Development account sign-in':'开发账户登录';
          const loginPath=logoutPath.replace('/logout','/login');
          const notice='<p id="changed" role="status" hidden>'+(en?'Your sign-in changed in another tab.':'登录状态已在其他标签页变更。')+' <a href="'+loginPath+'">'+(en?'Reload sign-in form':'重新打开登录表单')+'</a></p>';
          const watch='<script nonce="'+scriptNonce()+'">'+`(()=>{
            const field=document.querySelector('[name=credential]'),form=field.form;
            function suspend(){
              field.value='';field.disabled=true;form.querySelector('button').disabled=true;
              document.getElementById('changed').hidden=false;
            }
            if(typeof BroadcastChannel==='function'){
              const channel=new BroadcastChannel('dg-steward-auth');
              channel.onmessage=event=>{if(event.data==='changed')suspend();};
            }
            window.addEventListener('storage',event=>{if(event.key==='dg.steward.auth-change'&&event.newValue==='changed')suspend();});
          })();`+'</script>';
          return new Response('<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><title>'+title+'</title><h1>'+title+'</h1>'+(failed?'<p role="alert">'+(en?'Sign-in failed. Try again.':'登录未成功，请重试。')+'</p>':'')+'<form method="post"><input type="hidden" name="state" value="'+loginFormState()+'"><label>'+(en?'Account credential':'账户凭据')+'<input name="credential" type="password" required maxlength="64" autocomplete="current-password"></label><button>'+(en?'Sign in':'登录')+'</button></form>'+notice+await logoutForm(currentSession())+watch+'</html>',{status:failed?401:200,headers});
        };
        if(verifier&&request.method==='GET')return credentialPage(false);
        if(request.method==='GET')return new Response('<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><meta charset="utf-8"><title>'+label+'</title><h1>'+label+'</h1><form method="post"><button>'+label+'</button><button formaction="?as=second">'+(en?'Sign in as second applicant':'以第二名申请人登录')+'</button><button formaction="?as=reviewer">'+(en?'Sign in as local reviewer':'以本地审核员登录')+'</button></form>',{headers});
        if(request.method!=='POST'||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')return new Response(null,{status:403,headers});
        let subject;
        if(verifier){
          subject=await verifier(request,loginFormState);
          if(subject===changedLoginSession)return changedSessionPage();
          if(!subject)return credentialPage(true);
        }else{
          const alias=url.searchParams.get('as')||'primary';
          if(!['primary','second','reviewer','reviewer2'].includes(alias))return new Response(null,{status:400,headers});
          subject={primary:'local-demo',second:'local-second',reviewer:'local-reviewer',reviewer2:'local-reviewer-2'}[alias];
        }
        if(verifier||fixedRoomSessions)db.prepare('UPDATE dev_sessions SET expires=0 WHERE token=?').run(token(request));
        const id=randomUUID();db.prepare('INSERT INTO dev_sessions VALUES(?,?,?)').run(id,subject,Date.now()+3600000);
        const sessionCookie='dg_steward_dev='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600';
        if(returnTo){
          if(request.headers.get('sec-fetch-mode')!=='navigate')return new Response(null,{status:303,headers:{...headers,location:returnTo,'set-cookie':sessionCookie}});
          const label=en?'Return to invitation':'返回邀请';
          // The browser installs the session cookie before this document notifies sibling tabs.
          const handoff='<!doctype html><html lang="'+language+'"><meta charset="utf-8"><title>'+label+'</title><noscript><meta http-equiv="refresh" content="0;url='+returnTo+'"></noscript><a href="'+returnTo+'">'+label+'</a>'+authChangeScript(returnTo)+'</html>';
          return new Response(handoff,{headers:{...headers,'set-cookie':sessionCookie}});
        }
        const notify=authChangeScript();
        const operationsLink=db.prepare('SELECT 1 FROM dev_reviewers WHERE subject=?').get(subject)?
          '<a href="/admin">'+(en?'Open operations':'进入运营后台')+'</a>':'';
        return new Response('<!doctype html><meta charset="utf-8"><p>'+(en?'Signed in. Return to the original application tab.':'已登录。请返回原申请标签页。')+'</p>'+'<a href="/'+(en?'?lang=en':'')+'">'+(en?'Main site':'返回主站')+'</a> '+operationsLink+ (verifier?await logoutForm({sessionId:id,user:{id:subject}}):'')+notify,{headers:{...headers,'set-cookie':sessionCookie}});
      }
      return new Response(null,{status:404});
    }},{enabled:true,directoryRecords});
    function mountBoundSearch(evidence,withReader){
      if(!evidence)return null;
      return {enabled:true,async fetch(request){
        const url=new URL(request.url),path=url.pathname;
        if(!(withReader&&path==='/canon/dhammapada-muller'||path==='/resources/search'||path.startsWith('/resources/search/citation/')||
             path.startsWith('/api/evidence-search/')||path.startsWith('/_evidence-search/')))return null;
        if(request.method==='POST'&&request.headers.get('origin')!==origin)return new Response(null,{status:403});
        const headers=new Headers(request.headers);
        if(headers.get('origin')===origin)headers.set('origin','https://dharmagate.us');
        const init={method:request.method,headers};
        if(request.body){init.body=request.body;init.duplex='half';}
        return evidence.fetch(new Request('https://dharmagate.us'+path+url.search,init));
      }};
    }
    const standaloneEvidence=evidencePreviewFactory?await evidencePreviewFactory({db,identity,tenantId,origin}):null;
    let privateStudy,muller,boundSearch=mountBoundSearch(standaloneEvidence,false);
    if(studyTranslationFile){
      const reader=openStudyTranslation(studyTranslationFile);
      if(studyMullerFile)muller=await openMullerStudy({path:studyMullerFile,quoteGrantFile:studyQuoteGrantFile,db,identity,tenantId,legacy:reader});
      const resolvers=muller||reader;
      const study=createPrivateStudyApplication({enabled:true,db,identity,tenantId,loopbackOrigin:origin,studyReader:true,
        async readReportEvidence(ref,context){
          if(muller){const result=await muller.readReportEvidence(ref,context);if(result)return result;}
          const segment=await reader.resolveCitation({versionId:ref.versionId,segmentKey:ref.locator});
          const evidence=segment&&evidenceForOperations.read(ref);
          return evidence&&evidence.contentSha256===segment.source_sha256?evidence:null;
        },resolveCitation:resolvers.resolveCitation,readStudySegment:resolvers.readStudySegment});
      if(!standaloneEvidence)boundSearch=mountBoundSearch(await studyLibrarySearch({reader,muller,identity,tenantId,locations:sqliteCitationLocations(db)}),!!muller);
      privateStudy={enabled:true,pathFeedback:study.pathFeedback,async fetch(request){return await reader.fetch(request)??await study.fetch(request);}};
    }
    // These public destinations are available independently of a private study source.
    const hasPortal=Boolean(privateStudy||practice||nativeCanon);
    if(hasPortal){
      const publicPractice=createPracticeApplication({research}),films=createFilmLibrary(),videos=createVideoStudyLibrary();
      const originals=createOriginalsApplication({books:JSON.parse(await readFile(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url),'utf8'))});
      const unavailableLinks=new Set(['/explore','/explore?kind=school','/explore/research',
        '/zh/articles','/whitepaper','/canon','/chatrooms','/zh#agents','/#experience']);
      if(!nativeCanon)unavailableLinks.add('/canon/zh');
      const portal=createPublicPortalApplication({privateStudy,evidenceSearch:boundSearch,unavailableLinks,serveShellCss:true}),legacy=app;
      app={async fetch(request){
        return await portal.fetch(request)??await originals.fetch(request)??await films.fetch(request)??
          await videos.fetch(request)??await publicPractice.fetch(request)??await legacy.fetch(request);
      }};
    }
    const reviewDesk=answerReviews?await createAnswerReviewDesk({db,origin,identity,tenantId,config:answerReviews}):null;
    const services=app;
    app={async fetch(request){
      const url=new URL(request.url),path=url.pathname;
      if(practiceOnline&&(path===activityPath||path===activityPath+'.js'))return practiceOnline.fetch(request);
      if(practiceSitting&&(path===sittingPath||path===sittingPath+'.js'))return practiceSitting.fetch(request);
      if(practiceRecords&&path===recordsPath)return practiceRecords(request);
      if(reviewDesk&&path===reviewPath)return reviewDesk.fetch(request);
      if(practice&&(path==='/practice'||path.startsWith('/practice/'))){
        const result=await practice.fetch(request,{PRIVATE_MEDIA:privateMedia?.bucket});
        if(result&&practiceSitting&&path==='/practice/sounds')return practiceSitting.decorate(request,result);
        if(result&&practiceOnline&&['/practice','/practice/','/practice/chant','/practice/chant/','/practice/timer','/practice/history'].includes(path))
          return practiceOnline.decorate(request,['/practice','/practice/','/practice/timer','/practice/history'].includes(path)?await practiceSitting.decorate(request,result):result);
        if(result)return result;
      }
      if(nativeCanon){
        const result=await nativeCanon.fetch(request);
        if(result)return result;
      }
      if(!hasPortal&&boundSearch){
        const result=await boundSearch.fetch(request);if(result)return result;
      }
      if(['/zh','/zh/','/en','/en/'].includes(path) && ['GET','HEAD'].includes(request.method)){
        return new Response(null,{status:302,headers:{location:path.startsWith('/en')?'/?lang=en':'/','cache-control':'no-store'}});
      }
      let home='';
      if(['/', '/bodi','/bodi/'].includes(path)){
        const actor=await identity.resolve(request,tenantId);
        const en=url.searchParams.get('lang')==='en',lang=en?'en':'zh';
        const access=actor.authenticated?'<a href="/institutions/submit">'+(en?'Submit institution materials':'机构资料提交')+'</a>':'<a href="/'+lang+'/login">'+(en?'Sign in':'登录')+'</a>';
        const admin=actor.role==='reviewer'?' <a href="/admin">'+(en?'Operations':'运营后台')+'</a>':'';
        const reviews=reviewDesk?.allowed(actor)?' <a href="'+reviewPath+'">'+(en?'Answer review':'回答与引文审阅')+'</a>':'';
        const search=boundSearch?' <a href="/resources/search">'+(en?'Evidence search':'原文检索')+'</a>':'';
        const library=hasPortal?' <a href="/zh/library">'+(en?'Library':'资料库')+'</a>':'';
        const monastery=verifier?'':' <a href="/monastery/earth?lang='+lang+'">'+(en?'Monasteries':'道场')+'</a>';
        const chant=accountGoal?' <a href="'+recordsPath+'">'+(en?'My practice records':'账户修行记录')+'</a> <a href="/practice/chant">'+(en?'Recitation practice':'念佛练习')+'</a>':'';
        const media=practice?' <a href="/practice/media">'+(en?'Media library':'影音播放')+'</a>':'';
        const hub=hasPortal?' <a href="/zh/practice">'+(en?'Practice tools':'修学应用')+'</a>':'';
        home='<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>达摩之门</title></head><body><main><h1>达摩之门</h1><nav>'+access+admin+reviews+hub+library+search+media+chant+monastery+'</nav></main></body></html>';
      }
      const response=await createRouter(services,home,{operationsWorkbench:operations,privateStudy,worldEntry:!!verifier,brandEntry}).fetch(request,brandEntry?{ASSETS:localBrandAssets}:undefined);
      return recoverHistoricalNavigation(request,response);
    }};
    if(m9Development)closeM9=await m9Development.mount({server,origin,admission:operations.m9EventAdmission});
    return {origin,
      // In-process controls for development regressions, never exposed as HTTP routes.
      roomSession(cookie){
        if(!fixedRoomSessions)return null;
        const revision=token(new Request(origin,{headers:{cookie:cookie||''}}));
        const user=db.prepare('SELECT subject FROM dev_sessions WHERE token=? AND expires>?').get(revision,Date.now());
        return user?{subject:user.subject,revision}:null;
      },
      expireSession(id){db.prepare('UPDATE dev_sessions SET expires=0 WHERE token=?').run(id);},
      setReviewAccess(subject,enabled){
        if(!['local-reviewer','local-reviewer-2'].includes(subject))throw Error('UNKNOWN_DEVELOPMENT_REVIEWER');
        db.prepare('UPDATE dev_reviewer_grants SET enabled=? WHERE subject=?').run(enabled?1:0,subject);
      },
      async close(){closeM9?.();await new Promise(r=>{server.close(r);server.closeAllConnections();});db.close();}};
  }catch(error){server.close();db.close();throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const credentialFile=process.env.DG_STEWARD_DEV_CREDENTIALS;
  const fixture=process.argv.length===3 && process.argv[2]==='--fixture-accounts';
  if(!fixture&&!credentialFile || fixture&&credentialFile)throw Error('CONFIGURE_DEVELOPMENT_CREDENTIALS_OR_AN_ISOLATED_FIXTURE');
  const service=await startStewardPreview({credentialFile,fixtureAccounts:fixture,canonXml:process.env.DG_PRACTICE_CANON_XML,answerReviews:process.env.DG_ANSWER_REVIEW_CONFIG?JSON.parse(await readFile(process.env.DG_ANSWER_REVIEW_CONFIG,'utf8')):undefined,brandEntry:process.env.DG_HOME_BRAND_ENTRY==='1',port:Number(process.env.PORT||8790),database:process.env.DG_STEWARD_DEV_DB||':memory:',studyTranslationFile:process.env.DG_STUDY_BILARA_MN10,studyMullerFile:process.env.DG_STUDY_MULLER_US_SOURCE,studyQuoteGrantFile:process.env.DG_STUDY_MULLER_QUOTE_GRANT,yardSessions:process.env.DG_STEWARD_YARD_SESSIONS==='1'});
  console.log(service.origin+'/monastery/earth?lang=zh');
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>service.close());
}
