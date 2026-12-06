import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startDiamondWorkbench} from './diamond-witness-workbench.mjs';
import {diamondEditions,revision} from '../../apps/web/src/diamond-sutra-comparison.mjs';

const [directory,out]=process.argv.slice(2);
assert.ok(directory&&out,'Pass the directory of complete pinned XML files and an evidence directory');
const temp=await mkdtemp(join(tmpdir(),'diamond-')),password=randomUUID(),database=join(temp,'reviews.sqlite');
const [left,right]=diamondEditions.map(e=>e.id);
const root='/canon/originals/compare',pair='?left='+left+'&right='+right;
const grants=new Map(diamondEditions.map(e=>[e.id,{id:e.id,revision,sha256:e.sha256,compare:true,display:true}]));
const options={directory,database,password,resolveRights:({id})=>grants.get(id)};
const proposals=[];
options.machineSuggestions=()=>proposals;
let host=await startDiamondWorkbench(options);
const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{
  const page=await browser.newPage({httpCredentials:{username:'editor',password}});
  const go=path=>page.goto(host.origin+path);
  const rows=page.locator('section').filter({has:page.getByRole('heading',{name:/人工对照/})});
  const checks=[];
  async function commit(action,reason){
    const b=page.locator('button[value="'+action+'"]');
    await b.locator('xpath=ancestor::form').locator('[name=reason]').fill(reason);
    await b.click();
  }
  assert.equal((await fetch(host.origin+root+'/edit')).status,401);
  await go(root);
  await page.getByRole('link',{name:/金刚经/}).click();
  assert.equal(await page.locator('section[id]').count(),5);
  await page.locator('#verse a[href*="/edit?"]').click();
  const quotes=await page.locator('blockquote').allTextContents();
  assert.match(quotes[0],/一切有為法/);assert.match(quotes[1],/應觀有為法/);
  const links=await page.getByRole('link',{name:'回读此段来源'}).evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
  const edit=page.url();
  for(const href of links){
    const url=new URL(href,host.origin);
    assert.ok(Number(url.searchParams.get('page'))>1);
    await go(href);await page.waitForFunction(id=>document.activeElement.id===id,decodeURIComponent(url.hash.slice(1)));
  }
  checks.push('两译本末偈跨阅读页回读到各自行号');
  await page.goto(edit);
  const hash=s=>createHash('sha256').update(s).digest('hex');
  proposals.push({left,right,leftRevision:revision,rightRevision:revision,a:left+':0752b28',b:right+':0766b23',leftHash:hash(quotes[0]),rightHash:hash(quotes[1])});
  await go(root+pair);
  await page.getByRole('heading',{name:'机器对齐建议 · 待人工复核'}).waitFor();
  assert.equal(await rows.count(),0);
  await page.goto(edit);await commit('confirm','开发自查：依据两部原件末偈确认起始行。');
  const record=new URL(page.url()).searchParams.get('id');assert.ok(record);
  await page.locator('input[name=a]:not([type=hidden])').fill(left+':0752b29');
  await page.getByRole('button',{name:'预览两个来源'}).click();
  await commit('confirm','开发自查：修订左侧所选行，保留旧记录。');
  assert.match(await page.locator('main').innerText(),/修订 2/);
  await go(root+'?witnesses=diamond-sutra&order=reverse');
  await page.locator('#seat a[href*="/edit?"]').click();
  await commit('gap-right','开发自查：姚秦本起首相邻上下文未见陈本礼佛段。');
  await go(root+pair);assert.equal(await rows.count(),2);
  assert.match(await rows.allTextContents().then(s=>s.join('')),/此处缺段/);
  await host.close();host=await startDiamondWorkbench(options);
  await go(root+pair);assert.equal(await rows.count(),2);
  await go(root+'/edit'+pair+'&id='+record);
  await commit('withdraw','开发自查：撤回末偈段落对应。');
  await go(root+pair);assert.equal(await rows.count(),1);
  for(const reason of ['开发回放：确认现有作品关系。','开发回放：补充同一固定版本关系的依据。']){
    await go(root+'/edit'+pair);await commit('work-same',reason);
    await go(root+pair);assert.equal(await rows.count(),1);
  }
  await go(root+'/edit'+pair);await commit('work-apart','开发自查：暂将两译本的作品关系分开。');
  assert.equal((await go(root+pair)).status(),400);
  for(const suffix of ['', '&order=reverse']){
    await go(root+'?witnesses=diamond-sutra'+suffix);
    await page.getByRole('heading',{name:'独立版本来源'}).waitFor();
    assert.equal(await page.locator('section[id]').count(),0);
    const independent=await page.locator('main li a').evaluateAll(nodes=>nodes.map(a=>a.href.split('/').pop()));
    assert.deepEqual(independent,(suffix?[...[left,right]].reverse():[left,right]).map(id=>id+'.xml'));
  }
  await page.getByRole('link',{name:'复核作品关系'}).click();
  assert.equal(new URL(page.url()).pathname,root+'/edit');
  await go(root+'/edit'+pair);await commit('work-same','开发自查：复核题署后恢复异译关系。');
  await go(root+'?witnesses=diamond-sutra');assert.equal(await page.locator('section[id]').count(),5);
  await go(root+pair);assert.equal(await rows.count(),0);
  checks.push('机器建议与人工条目分开','确认与修订有历史','倒序明确标示左侧缺段','重启保留两条','撤回段落','更正作品关系后重审','固定导览及倒序旧入口同步撤下段落线索，恢复后重新可读','不改变同作关系的补充依据保留已核段落');
  grants.get(left).compare=false;
  await go(root+pair);assert.equal(await page.locator('blockquote').count(),0);
  assert.equal((await fetch(host.origin+links[0])).status,404);
  checks.push('撤掉比对许可后屏蔽建议、引用和受限本地回读');
  await mkdir(out,{recursive:true});
  await writeFile(join(out,'browser.json'),JSON.stringify({revision,editions:diamondEditions.map(e=>({id:e.id,sha256:e.sha256})),links,checks,scope:'本机开发编辑账号，独立人工校勘状态待核'},null,2));
}finally{await browser.close();await host.close();await rm(temp,{recursive:true,force:true});}
