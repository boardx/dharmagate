import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {startStewardPreview} from '../../../tools/cloud-practice/steward-preview.mjs';
import {siteSources} from '../src/earth/site-evidence.mjs';

test('Nalanda, Plum Village and the Borobudur archive independently roll verified corrections back to the packaged record',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'directory-records-')),database=join(dir,'test.sqlite');
  const dev=await startStewardPreview({fixtureAccounts:true,database}),db=new DatabaseSync(database);
  t.after(async()=>{db.close();await dev.close();await rm(dir,{recursive:true,force:true});});
  const base=dev.origin;
  async function login(as){
    const res=await fetch(base+'/en/login?as='+as,{method:'POST',headers:{origin:base,'sec-fetch-site':'same-origin'}});
    return res.headers.get('set-cookie').split(';')[0];
  }
  const steward=await login('primary'),staff=await login('reviewer'),other=await login('second');
  const get=(path,cookie='')=>fetch(base+path,{headers:{cookie}});
  const post=(path,cookie,body)=>fetch(base+path,{method:'POST',redirect:'manual',headers:{origin:base,'sec-fetch-site':'same-origin',cookie},body:new URLSearchParams(body)});
  const input=(html,name)=>html.match(new RegExp('name="'+name+'" value="([^"]+)"'))?.[1];
  for(const site of ['DG-28','DG-61','DG-49']){
    const profile='/monastery/earth/sites/'+site,edit=profile+'/record-edits',source=siteSources[site][0].id;
    const old=await (await get(profile+'?lang=en')).text();
    assert.equal((await get(edit)).status,401);assert.equal((await get(edit,steward)).status,403);
    const apply=profile+'/steward?lang=en',form=await (await get(apply,steward)).text();
    assert.equal((await post(apply,steward,{requestId:input(form,'requestId'),statement:'Synthetic source-check and maintenance plan for '+site})).status,303);
    const {id}=db.prepare("SELECT id FROM dg_ops_tasks WHERE json_extract(payload,'$.siteId')=?").get(site);
    const decision=await fetch(base+'/api/operations/stewards/'+id+'/review',{method:'POST',
      headers:{origin:base,'sec-fetch-site':'same-origin',cookie:staff,'x-dg-operations':'1','content-type':'application/json'},
      body:JSON.stringify({requestId:'dev-approve-'+site,status:'approved',expectedRevision:1})});
    assert.equal(decision.status,200);
    const page=await (await get(edit,steward)).text(),editorScope=input(page,'scope');
    const suggestion={scope:editorScope,action:'propose',base:0,source,zh:'本地合成校正 '+site,en:'Private synthetic correction '+site};
    assert.equal((await post(edit,other,suggestion)).status,403);
    assert.equal((await post(edit,steward,{...suggestion,source:'unknown-source'})).status,400);
    assert.equal((await post(edit,steward,suggestion)).status,303);assert.equal((await post(edit,steward,suggestion)).status,303);
    assert.equal(await (await get(profile+'?lang=en')).text(),old);
    const queue=await (await get(edit,staff)).text(),scope=input(queue,'scope'),target=input(queue,'target');
    assert.ok(queue.includes(suggestion.zh));assert.ok(queue.includes(source));
    assert.match(await (await get(edit,steward)).text(),/我在本修订提交的校正/);
    const citation=siteSources[site][0],oldTitle=citation.title;
    const captured=JSON.parse(db.prepare('SELECT evidence FROM dg_site_proposal_sources WHERE proposal=?').get(target).evidence);
    assert.deepEqual(captured,[citation.id,citation.institution,oldTitle,citation.kind,citation.href]);
    const command={scope,action:'approve',base:0,target,reason:'Compared against the registered source, isolated test.'};
    assert.equal((await post(edit,steward,{...command,scope:editorScope})).status,403);
    try{
      citation.title=oldTitle+' (development source revision)';
      const drifted=await (await get(edit,staff)).text();
      assert.match(drifted,/出处已变更/);assert.doesNotMatch(drifted,/审核采用/);
      assert.equal((await post(edit,staff,command)).status,409);
    }finally{citation.title=oldTitle;}
    assert.equal((await post(edit,staff,command)).status,303);assert.equal((await post(edit,staff,command)).status,409);
    const revised=await (await get(profile+'?lang=en')).text();
    assert.ok(revised.includes(suggestion.en));assert.ok(revised.includes('#source-'+source));
    assert.match(revised,/Operations review · Updated/);assert.ok(!revised.includes('local-reviewer'));
    try{
      citation.title=oldTitle+' (changed after approval)';
      assert.doesNotMatch(await (await get(profile+'?lang=en')).text(),/Private synthetic correction/);
    }finally{citation.title=oldTitle;}
    assert.equal((await post(edit,staff,{scope,action:'restore',base:1,target:0,reason:'Restore packaged directory entry.'})).status,303);
    assert.equal(await (await get(profile+'?lang=en')).text(),old);
    const history=await (await get(edit,staff)).text();
    assert.match(history,/查看此次采用的内容和出处/);assert.ok(history.includes(suggestion.en));
    try{
      citation.title=oldTitle+' (changed before restore)';
      assert.equal((await post(edit,staff,{scope,action:'restore',base:2,target:1,reason:'Test stale source.'})).status,409);
    }finally{citation.title=oldTitle;}
    const records=db.prepare('SELECT revision,reviewer FROM dg_site_record_log WHERE site=? ORDER BY revision').all(site);
    assert.deepEqual(records.map(x=>x.revision),[1,2]);assert.ok(records.every(x=>x.reviewer==='local-reviewer'));
    assert.equal(db.prepare('SELECT count(*) n FROM dg_site_proposals WHERE site=?').get(site).n,1);
  }
});
