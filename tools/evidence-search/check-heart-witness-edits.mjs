// Browser development exercise, with a disposable local editor and persistent SQLite file.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,copyFile,rename,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startHeartWorkbench} from './heart-witness-workbench.mjs';
const [input,out]=process.argv.slice(2);assert.ok(input&&out);
const temp=await mkdtemp(join(tmpdir(),'dg033-real-')),database=join(temp,'review.sqlite'),password=randomUUID();
const ids=['T08n0250','T08n0251'];
for(const id of ids)await copyFile(join(input,id+'.xml'),join(temp,id+'.xml'));
await mkdir(out,{recursive:true});
let host=await startHeartWorkbench({directory:temp,database,password});
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const root='/canon/originals/compare',both='?left='+ids[0]+'&right='+ids[1];
try{
  assert.equal((await fetch(host.origin+root+'/edit')).status,401);
  const page=await browser.newPage({httpCredentials:{username:'editor',password},viewport:{width:920,height:760}});
  await page.route(url=>url.origin!==host.origin,r=>r.abort());
  const go=path=>page.goto(host.origin+path);
  async function commit(action,reason){
    const button=page.locator('button[value="'+action+'"]');
    await button.locator('xpath=ancestor::form').locator('[name=reason]').fill(reason);
    await button.click();
  }
  await go(root+'?witnesses=heart-sutra');
  await page.locator('#opening a[href*="/edit?"]').click();
  assert.equal(await page.locator('blockquote').count(),2);
  const first=await page.locator('blockquote').allTextContents();
  await commit('confirm','开发操作：分别核对两部固定原件起首。');
  await page.waitForLoadState('domcontentloaded');
  const record=page.url();assert.ok(new URL(record).searchParams.get('id'),await page.locator('main').innerText());
  await page.locator('input[name=a]:not([type=hidden])').fill('T08n0250:0847c11');
  await page.getByRole('button',{name:'预览两个来源'}).click();
  await commit('confirm','开发操作：左侧改为下一行，复核修订。');
  await page.getByText('校勘历史',{exact:true}).waitFor();
  assert.match(await page.locator('main').innerText(),/修订 2/);
  await go(root+'?witnesses=heart-sutra&order=reverse');
  await page.locator('#three-times a[href*="/edit?"]').click();
  await commit('gap-left','开发操作：三时单列句在另一短本此处无对应行。');
  const publicHost=await startHeartWorkbench({directory:temp,database});
  const reader=await browser.newPage();
  try{
    for(const reverse of [false,true]){
      await reader.goto(publicHost.origin+root+'?witnesses=heart-sutra'+(reverse?'&order=reverse':''));
      assert.equal(await reader.locator('a[href*="/edit"]').count(),0);
      await reader.getByRole('link',{name:'查看当前人工对照'}).click();
      const pair=new URL(reader.url()).searchParams;
      assert.deepEqual([pair.get('left'),pair.get('right')],reverse?[...ids].reverse():ids);
      assert.equal(await reader.getByRole('heading',{name:/人工对照/}).count(),2);
      assert.match(await reader.locator('main').innerText(),/此处缺段/);
    }
  }finally{await reader.close();await publicHost.close();}
  await go(root+both);
  const rows=page.locator('section').filter({has:page.getByRole('heading',{name:/人工对照/})});
  assert.equal(await rows.count(),2);
  const links=await rows.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href));
  for(const href of new Set(links)){
    const link=new URL(href),unit=link.searchParams.get('unit'),segment=decodeURIComponent(link.hash.slice(1));
    assert.ok(segment.startsWith(unit+':'));
    await page.goto(href);
    await page.waitForFunction(s=>document.activeElement.id===s,segment);
  }
  await go(root+'?left='+ids[1]+'&right='+ids[0]);await page.screenshot({path:join(out,'reverse.png')});
  assert.match(await page.locator('main').innerText(),/此处缺段/);
  await host.close();host=await startHeartWorkbench({directory:temp,database,password});
  await go(root+both);assert.equal(await rows.count(),2);
  for(const reason of ['开发回放：确认现有作品关系。','开发回放：补充同一固定版本关系的依据。']){
    await go(root+'/edit'+both);await commit('work-same',reason);
    await go(root+both);assert.equal(await rows.count(),2);
  }
  await go(root+'/edit'+both);await commit('work-apart','开发操作：暂时撤销同作判断。');
  assert.equal((await go(root+both)).status(),400);
  for(const suffix of ['', '&order=reverse']){
    await go(root+'?witnesses=heart-sutra'+suffix);
    await page.getByRole('heading',{name:'独立版本来源'}).waitFor();
    assert.equal(await page.locator('section[id]').count(),0);
    const independent=await page.locator('main li a').evaluateAll(nodes=>nodes.map(a=>a.href.split('/').pop()));
    assert.deepEqual(independent,(suffix?[...ids].reverse():ids).map(id=>id+'.xml'));
  }
  await page.getByRole('link',{name:'复核作品关系'}).click();
  assert.equal(new URL(page.url()).pathname,root+'/edit');
  await go(root+'/edit'+both);await commit('work-same','开发操作：复核同作异本，旧记录按旧关系修订保留。');
  await go(root+'?witnesses=heart-sutra');assert.equal(await page.locator('section[id]').count(),4);
  await go(root+both);assert.equal(await rows.count(),0);
  const key=new URL(record).searchParams.get('id');
  await go(root+'/edit'+both+'&id='+key);
  await commit('confirm','开发操作：恢复同作关系后重新核对原行。');
  await go(root+both);assert.equal(await rows.count(),1);
  const missing=join(temp,ids[0]+'.xml');
  await rename(missing,missing+'.removed');
  await go(root+'?witnesses=heart-sutra');assert.equal(await page.locator('section[id]').count(),4);
  await go(root+both);assert.equal(await rows.count(),0);
  await writeFile(join(out,'actual-editions.json'),JSON.stringify({ids,initialText:first,readerLines:[...new Set(links.map(l=>decodeURIComponent(new URL(l).hash.slice(1))))],persistedRecords:2,checks:['read-only fixed-page navigation in both edition orders','edit authorization','paragraph correction','explicit gap','reverse order','reader focus','SQLite restart','work separation and restoration','same-work rationale updates preserve reviewed segments','fixed witness route and reverse link respect current work decision','missing-source suppression'],review:'Development exercise, no independent human adjudication'},null,2));
}finally{await browser.close();await host.close();await rm(temp,{recursive:true,force:true});}
