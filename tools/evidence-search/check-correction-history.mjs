// Development fixture. Inputs and identities exist only in this process.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {createPrivateStudyApplication} from '../../iterations-20261029/private-study-ui/application.mjs';
import {createPublicPortalApplication} from '../../apps/web/src/portal-routes.mjs';

const output=process.argv[2];
if(!output)throw Error('Usage: node check-correction-history.mjs OUTPUT_DIR');
await mkdir(output,{recursive:true});
const dir=await mkdtemp(join(tmpdir(),'correction-dev-')),origin='https://dharmagate.us';
const users=new Map([['author','member'],['editor','reviewer'],['neighbour','member']]);
const boundary=createIdentityBoundary({readLegacySession(request){
  const id=request.headers.get('cookie')?.replace('session=','');
  return users.has(id)?{user:{id},expires:new Date(Date.now()+600000).toISOString()}:null;
},lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:users.get(subjectId)})});
let reviewAuthor=true;
const identity={...boundary,canReviewCorrection(actor,scope){
  return boundary.canReviewCorrection(actor,scope)&&(scope.submittedBy!=='author'||reviewAuthor);
}};
let app,db,denyRead=false,changed=false,originalWithdrawn=false;
function open(){
  db?.close();db=new DatabaseSync(join(dir,'study.db'));
  const pins=new Map([['old/mn2:1.1','a'.repeat(64)],['new/mn2:2.1','b'.repeat(64)]]);
  const privateStudy=createPrivateStudyApplication({enabled:true,db,identity,tenantId:'dev',
    resolveCitation:({versionId,segmentKey})=>({segment_id:'dg:'+versionId+':'+segmentKey,source_sha256:versionId==='old'&&originalWithdrawn?null:pins.get(versionId+'/'+segmentKey)}),
    readStudySegment:({versionId,segmentKey,savedPosition})=>({versionId,segmentKey,savedPosition,codePointOffset:0,
      sourceSha256:changed?'c'.repeat(64):pins.get(versionId+'/'+segmentKey),display:!denyRead,text:'开发样本：已修订段落。'}),
    readReportEvidence:({versionId,locator})=>({versionId,locator,workId:'synthetic-work',published:true,current:true,actions:{read:true},contentSha256:pins.get(versionId+'/'+locator)})
  });
  app=createPublicPortalApplication({privateStudy});
}
open();
const {chromium}=createRequire(import.meta.url)('playwright'),browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
async function workspace(user){
  const c=await browser.newContext();
  await c.addCookies([{name:'session',value:user,url:origin}]);
  await c.route('**/*',async route=>{
    const req=route.request(),headers=await req.allHeaders();assert.equal(new URL(req.url()).origin,origin);
    const res=await app.fetch(new Request(req.url(),{method:req.method(),headers,body:req.postData()??undefined}));
    if(!res)return route.fulfill({status:404,body:''});
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  const page=await c.newPage();page.setDefaultTimeout(14000);await page.goto(origin+'/study');return page;
}
try{
  const owner=await workspace('author'),editor=await workspace('editor'),other=await workspace('neighbour');
  const complaint='合成报告：更正版本的本句已移至下一段。';
  await owner.locator('#version').fill('old');await owner.locator('#segment').fill('mn2:1.1');
  await owner.locator('#category').selectOption('misquotation');await owner.locator('#complaint').fill(complaint);
  await owner.locator('#report-submit').click();await owner.getByText(/报告已私存/).waitFor();
  await editor.getByText('进入资料纠错审核').click();await editor.getByText('当前没有待处理报告。').waitFor();
  await other.locator('#refresh').click();await other.getByText('尚无您提交的纠错报告。').waitFor();
  originalWithdrawn=true;
  await owner.locator('#refresh').click();await owner.getByText('将此报告原文送交本租户的独立审核员').click();
  await owner.getByText(/发生版本冲突/).waitFor();
  await editor.locator('#refresh').click();await editor.getByText('当前没有待处理报告。').waitFor();
  originalWithdrawn=false;
  await owner.getByText('将此报告原文送交本租户的独立审核员').click();
  await owner.getByText('误引 · 已送审').waitFor();
  reviewAuthor=false;await editor.locator('#refresh').click();await editor.getByText('当前没有待处理报告。').waitFor();
  assert.equal(await editor.getByText(complaint,{exact:true}).count(),0);
  reviewAuthor=true;await editor.locator('#refresh').click();
  await editor.getByText(complaint).waitFor();
  const ownerCard=owner.locator('#reports article').filter({hasText:complaint});
  const reportId=(await ownerCard.locator('small').first().innerText()).match(/报告 ([a-f0-9-]{36})/)[1];
  const reviewCard=editor.locator('#reports article').filter({hasText:complaint});
  assert.equal(await reviewCard.getByText('报告 '+reportId,{exact:true}).count(),1);
  await reviewCard.getByText('核对送审时的固定依据',{exact:true}).click();
  await reviewCard.getByText('作品 synthetic-work · 版本 old · 段落 mn2:1.1',{exact:true}).waitFor();
  await reviewCard.getByText('依据内容 SHA-256 · '+'a'.repeat(64),{exact:true}).waitFor();
  await reviewCard.getByText('来源 SHA-256 · '+'a'.repeat(64),{exact:true}).waitFor();
  await editor.getByRole('button',{name:'受理',exact:true}).click();
  await editor.getByLabel('已核准的更正版本').fill('new');const segment=editor.getByLabel('更正版本中的段落');
  await editor.getByLabel(/处理理由/).fill('新版本已登记更正段落。');
  await segment.fill('mn2:99');await editor.getByText('关联更正版本').click();await editor.getByText(/状态、引用版本或许可记录已改变/).waitFor();
  await segment.fill('mn2:2.1');await editor.getByText('关联更正版本').click();
  await editor.getByText('处理已保存。').waitFor();open();await owner.reload();
  await owner.getByText(/原版本 old · mn2:1.1/).waitFor();await owner.getByText(/审核员-.+更正版本 new · mn2:2.1/).waitFor();
  await owner.getByText('处理理由：新版本已登记更正段落。',{exact:true}).waitFor();
  await owner.locator('#reports').screenshot({path:join(output,'report-history.png')});
  await owner.getByText('有 1 条未读纠错处理结果。',{exact:true}).waitFor();
  await owner.getByRole('button',{name:'标记处理结果为已读'}).click();
  await owner.getByRole('button',{name:'标记处理结果为已读'}).waitFor({state:'detached'});
  open();await owner.reload();
  await owner.getByText('处理理由：新版本已登记更正段落。',{exact:true}).waitFor();
  assert.equal(await owner.getByText(/未读纠错处理结果/).count(),0);
  await owner.getByRole('link',{name:'阅读已采纳的更正段落'}).click();
  const accepted=owner.url();
  await owner.locator('#corrected-segment').getByText('开发样本：已修订段落。').waitFor();
  assert.equal((await other.goto(accepted)).status(),404);
  await owner.getByRole('link',{name:'返回书房'}).click();
  await owner.waitForFunction(()=>document.activeElement?.tagName==='ARTICLE');
  changed=true;assert.equal((await owner.goto(accepted)).status(),404);changed=false;
  denyRead=true;assert.equal((await owner.reload()).status(),404);denyRead=false;
  await other.goto(origin+'/study');
  await other.reload();await other.getByText('尚无您提交的纠错报告。').waitFor();
  const publicPage=await other.goto(origin+'/zh/library');assert.equal(publicPage.status(),200);assert.ok(!(await other.locator('body').innerText()).includes(complaint));
  const history=db.prepare('SELECT revision,actor,payload FROM study_report_history ORDER BY revision').all().map(r=>({revision:r.revision,actor:r.actor,status:JSON.parse(r.payload).status}));
  assert.deepEqual(history.map(r=>r.status),['queued','triaged','corrected']);
  await writeFile(join(output,'correction.json'),JSON.stringify({input:'synthetic local SQLite and three injected browser identities',privateUntilShared:true,queueRespectsSubmitterGrant:true,reviewerMatchedSubmitterReportId:true,reviewerInspectedOriginalPin:true,withdrawnBeforeHandoffRemainsPrivate:true,otherAccountReports:0,publicLibraryComplaint:false,
    unknownReplacementRejected:true,original:{version:'old',locator:'mn2:1.1'},replacement:{version:'new',locator:'mn2:2.1'},reopened:true,acceptedSegmentRead:true,returnedToReport:true,otherAccountDenied:true,changedHashDenied:true,withdrawnReadDenied:true,history},null,2)+'\n');
}finally{await browser.close();db.close();await rm(dir,{recursive:true,force:true});}
