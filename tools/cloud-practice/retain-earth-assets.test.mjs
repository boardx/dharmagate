import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('restore distinguishes a legacy missing import from an incomplete new capture',async t=>{
  const store=await mkdtemp(join(tmpdir(),'retained-import-'));
  t.after(()=>rm(store,{recursive:true,force:true}));
  async function put(body){
    const sha256=createHash('sha256').update(body).digest('hex');
    await writeFile(join(store,sha256),body);
    return {sha256,bytes:Buffer.byteLength(body)};
  }
  const responses={'/x/client.js':{...await put("import './library.js';"),type:'text/javascript'}};
  async function verify(schema){
    const {sha256}=await put(JSON.stringify({schema,modules:{},responses}));
    return spawnSync(process.execPath,[fileURLToPath(new URL('./retain-earth-assets.mjs',import.meta.url)),'verify',store,sha256],{encoding:'utf8'});
  }
  const legacy=await verify(1);
  assert.equal(legacy.status,0);
  assert.deepEqual(JSON.parse(legacy.stdout).missingStaticImports,[{path:'/x/client.js',dependency:'/x/library.js'}]);
  assert.notEqual((await verify(2)).status,0);
  responses['/x/library.js']={...await put('export default 1'),type:'text/html'};
  assert.notEqual((await verify(2)).status,0);
  responses['/x/library.js'].type='application/javascript; charset=utf-8';
  assert.equal((await verify(2)).status,0);
});
