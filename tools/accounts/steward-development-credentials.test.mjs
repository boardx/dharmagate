import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {provisionDevelopmentAccounts,readDevelopmentVerifier} from './steward-development-credentials.mjs';
test('existing credential bindings remain valid and the optional second applicant requires a distinct credential',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'steward-bindings-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const withSecondApplicant of [false,true]){
    const keys=join(dir,String(withSecondApplicant)),file=join(keys,'bindings.json');
    await provisionDevelopmentAccounts(keys,{withSecondApplicant});
    const verify=await readDevelopmentVerifier(file),configured=JSON.parse(await readFile(file));
    const subjects=withSecondApplicant?['local-demo','local-reviewer','local-second']:['local-demo','local-reviewer'];
    assert.deepEqual(Object.keys(configured).sort(),subjects.sort());
    for(const who of subjects){
      const proof=(await readFile(join(keys,who+'.key'),'utf8')).trim();
      assert.equal(await verify(new Request('http://localhost/login',{method:'POST',body:new URLSearchParams({credential:proof})})),who);
    }
    if(withSecondApplicant){
      for(const malformed of [{...configured,'local-second':configured['local-demo']},{...configured,'extra-reviewer':'0'.repeat(64)}]){
        await writeFile(file,JSON.stringify(malformed));
        await assert.rejects(readDevelopmentVerifier(file),/INVALID_DEVELOPMENT_CREDENTIAL_BINDINGS/);
      }
    }
  }
});
