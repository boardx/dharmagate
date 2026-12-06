import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,copyFile,rm,appendFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openOperationsEvidence} from './operations-bilara-evidence.mjs';

test('withdrawn license or modified source cannot back a new task or a public reference hint',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ops-proof-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source='mn10_translation-en-sujato.json',license='Bilara-LICENSE.md';
  const copy=name=>copyFile(new URL('baselines/development-r105/DG-024/'+name,import.meta.url),join(dir,name));
  await Promise.all([copy(source),copy(license)]);
  const authority=openOperationsEvidence(pathToFileURL(dir+'/'));
  const [book,proof]=authority.publicReferences();
  assert.equal(authority.read(book).workId,'mn10');
  await appendFile(join(dir,source),' ');
  assert.equal(authority.read(book),null);
  assert.deepEqual(authority.publicReferences(),[proof]);
  await copy(source);await rm(join(dir,license));
  assert.equal(authority.read(book),null);assert.equal(authority.read(proof),null);
  assert.deepEqual(authority.publicReferences(),[]);
});
