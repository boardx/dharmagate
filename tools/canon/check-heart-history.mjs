// All source bytes are explicit local inputs. No live source or external state is modified.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openHistory} from './originals-history.mjs';
import {witnessIndex} from '../../apps/web/src/heart-sutra-witnesses.mjs';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';

const [snapshots,output] = process.argv.slice(2);
if(!snapshots||!output)throw Error('Usage: node check-heart-history.mjs DIRECTORY_OF_PINNED_COMMIT_DIRECTORIES OUTPUT');
const old='0d38ba58fa679383cc2208ecaebec5af18b78304',release='dbdea41071e1e260ad84b72faefd4587333cf76d',current='8ebac86d00719479db5777dc6cd77ba111c3067a';
const ids=['T08n0250','T08n0251'];
const scratch=mkdtempSync(join(tmpdir(),'dg-history-')),dbFile=join(scratch,'history.sqlite');
const tool=fileURLToPath(new URL('./originals-history.mjs',import.meta.url));
const books=JSON.parse(readFileSync(new URL('../../apps/web/data/originals-catalogue.json',import.meta.url)));
const app=createOriginalsApplication({books});
const request=path=>app.fetch(new Request('https://local.invalid'+path));
function cli(...args){
  const child=spawnSync(process.execPath,[tool,dbFile,...args],{encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);return JSON.parse(child.stdout);
}
function ingest(commit) {
  return cli('ingest-witnesses',commit,join(snapshots,commit));
}
try{
  // Deliberately ingest out of chronological order; the source lineage is unchanged.
  for(const commit of [current,old,release,old])ingest(commit);
  const before=cli('inspect');
  assert.deepEqual([before.editions.length,before.objects,before.versions.length,before.pins,before.groups.length],[2,4,6,18,2]);
  for(const id of ids){
    const per=before.versions.filter(v=>v.id===id);
    for(const [rev,prev] of [[current,release],[release,old],[old,null]])assert.equal(per.find(v=>v.version===rev).previous_version,prev);
  }
  const review=cli('link',...ids,'local-replay','演练人工误并两个独立版本').reviewId;
  assert.equal(cli('inspect').groups.length,1);
  cli('undo',String(review),'local-replay','撤销错误版本归并，保留同作异译');
  const after=cli('inspect');
  assert.equal(after.groups.length,2);assert.equal(after.reviews.length,1);assert.ok(after.reviews[0].revoked_at);
  assert.deepEqual(after.versions,before.versions);assert.equal(after.pins,before.pins);
  const store=openHistory(dbFile),checked=[];
  try {
    await assert.rejects(store.ingestWitnesses(current,id=>readFileSync(join(snapshots,old,id+'.xml'))),/pinned source/);
    assert.deepEqual(JSON.parse(JSON.stringify(store.inspect())),after);
    for(const commit of [old,release,current]){
      const index=await witnessIndex(commit);
      for(const [id,locators] of [[ids[0],['0847c07','0847c09','0847c10']],[ids[1],['0848c03','0848c05','0848c06']]]){
        const file=readFileSync(join(snapshots,commit,id+'.xml'));
        for(const locator of locators){
          const path=index.pathFor(id+'-'+locator);
          const record=store.read(path);
          assert.deepEqual(Buffer.from(store.bytes(path)),file);
          assert.deepEqual(await (await request(path+'?format=json')).json(),record);
          const html=await (await request(path)).text();
          assert.ok(html.includes(record.fragment.readerUrl));
          assert.ok(html.includes((await witnessIndex(old)).pathFor(id+'-'+locator))||commit===old);
          assert.match(file.toString().split(/\r?\n/)[record.fragment.xmlLine-1],new RegExp('<lb [^>]*n="'+locator+'"'));
          checked.push({id,commit,path,xmlLine:record.fragment.xmlLine,sha:record.asset.sha256});
        }
      }
    }
  }finally{store.close();}
  assert.equal(new Set(checked.map(row=>row.path)).size,18);
  mkdirSync(output,{recursive:true});
  writeFileSync(join(output,'history.json'),JSON.stringify({before,after,checked,scope:'publisher original bytes; simulated explicit operator correction'},null,2)+'\n');
  console.log('2 witnesses, 3 source revisions, 4 stored byte objects, 6 edition versions and 18 stable citations; replay, out-of-order lineage, SQLite restart, wrong file and operator undo verified.');
}finally{rmSync(scratch,{recursive:true,force:true});}
