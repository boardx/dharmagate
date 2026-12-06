import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile,access,chmod,readdir,mkdir,symlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
import {snapshotSqlite,restoreSqlite,openRecoveredSqlite} from './sqlite-recovery.mjs';

test('online snapshot preserves committed WAL, user version and legacy receipt; restore is exclusive',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-image-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'source.db'), db=new DatabaseSync(path);
  t.after(()=>db.close());
  db.exec("PRAGMA journal_mode=WAL; PRAGMA user_version=7; CREATE TABLE history(value TEXT); INSERT INTO history VALUES('old')");
  const receipt=await snapshotSqlite(path,join(dir,'snapshot'));
  db.exec("INSERT INTO history VALUES('new')");
  const snapshot=join(dir,'snapshot','image.sqlite'), dest=join(dir,'restored');
  const legacy={sha256:receipt.sha256,bytes:receipt.bytes};
  const results=await Promise.allSettled([restoreSqlite(snapshot,legacy,dest),restoreSqlite(snapshot,receipt,dest)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const restored=new DatabaseSync(join(dest,'image.sqlite'),{readOnly:true});
  try {
    assert.equal(restored.prepare('PRAGMA user_version').get().user_version,7);
    assert.deepEqual(restored.prepare('SELECT value FROM history').all().map(x=>x.value),['old']);
  } finally {restored.close();}
  await assert.rejects(restoreSqlite(snapshot,{...receipt,format:'unknown'},join(dir,'future')),/UNSUPPORTED_BACKUP_RECEIPT/);
  const corrupt=await readFile(snapshot);
  corrupt[corrupt.length-1]^=1;
  await writeFile(join(dir,'bad'),corrupt);
  await assert.rejects(restoreSqlite(join(dir,'bad'),receipt,join(dir,'retry')),/BACKUP_PIN_MISMATCH/);
  await assert.rejects(access(join(dir,'retry')),{code:'ENOENT'});
  await restoreSqlite(snapshot,receipt,join(dir,'retry'));
});

test('matching hash alone cannot publish a non-database or broken foreign keys',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-image-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'input');
  for(const broken of [false,true]){
    if(!broken)await writeFile(path,Buffer.alloc(512));
    else {
      await rm(path);
      const db=new DatabaseSync(path);
      db.exec('PRAGMA foreign_keys=OFF; CREATE TABLE parent(id INTEGER PRIMARY KEY); CREATE TABLE child(id REFERENCES parent); INSERT INTO child VALUES(9)');
      db.close();
    }
    const data=await readFile(path);
    const pin={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
    await assert.rejects(restoreSqlite(path,pin,join(dir,'dest')),broken?/DATABASE_INTEGRITY_FAILED/:/INVALID_SQLITE_IMAGE/);
    await assert.rejects(access(join(dir,'dest')),{code:'ENOENT'});
  }
});

test('standalone and legacy WAL snapshots can be queried in read-only recovery directories',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-readonly-image-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source=join(dir,'live'),db=new DatabaseSync(source);
  try{
    db.exec('PRAGMA journal_mode=WAL; CREATE TABLE received(id PRIMARY KEY); INSERT INTO received VALUES(17)');
    const fresh=join(dir,'snapshot'),pin=await snapshotSqlite(source,fresh);
    assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
    assert.deepEqual(await readdir(fresh),['image.sqlite']);
    const restored=join(dir,'current');
    await restoreSqlite(join(fresh,'image.sqlite'),pin,restored);
    const old=join(dir,'legacy.sqlite');
    await backup(db,old);
    const bytes=await readFile(old),oldPin={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
    const legacy=join(dir,'legacy ?#');
    await restoreSqlite(old,oldPin,legacy);
    for (const [location,receipt] of [[restored,pin],[legacy,oldPin]]){
      await chmod(location,0o500);
      try{
        const reader=await openRecoveredSqlite(location,receipt);
        try {
          assert.equal(reader.prepare('SELECT id FROM received').get().id,17);
          assert.throws(()=>reader.exec('DELETE FROM received'),/readonly/);
        }finally{reader.close();}
        if(location===restored){
          const standard=new DatabaseSync(join(location,'image.sqlite'),{readOnly:true});
          try{assert.equal(standard.prepare('SELECT id FROM received').get().id,17);}finally{standard.close();}
        }
        assert.deepEqual(await readdir(location),['image.sqlite']);
      }finally{await chmod(location,0o700);}
    }
    await writeFile(join(legacy,'image.sqlite-wal'),'unmerged');
    await assert.rejects(openRecoveredSqlite(legacy,oldPin),/RECOVERY_IMAGE_HAS_SIDECARS/);
  }finally{db.close();}
});

test('restore refuses a live WAL beside a matching legacy main file and snapshot includes the updated permission and citation',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dg-wal-source-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const legacy=join(dir,'legacy image.sqlite'), seed=new DatabaseSync(join(dir,'fixture.db'));
  try{
    seed.exec("PRAGMA journal_mode=WAL; CREATE TABLE source(id INTEGER PRIMARY KEY, display INTEGER, citation TEXT); INSERT INTO source VALUES(1,1,'first')");
    await backup(seed,legacy);
  }finally{seed.close();}
  const bytes=await readFile(legacy),pin={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const live=new DatabaseSync(legacy);
  try{
    live.exec("PRAGMA wal_autocheckpoint=0; UPDATE source SET display=0,citation='revised' WHERE id=1");
    assert.deepEqual(await readFile(legacy),bytes);
    const restored=join(dir,'restore');
    await assert.rejects(restoreSqlite(legacy,pin,restored),/RECOVERY_IMAGE_HAS_SIDECARS/);
    await assert.rejects(access(restored),{code:'ENOENT'});
    const linked=join(dir,'linked');
    await mkdir(linked);
    await symlink(legacy,join(linked,'image.sqlite'));
    await assert.rejects(openRecoveredSqlite(linked,pin),/RECOVERY_IMAGE_HAS_SIDECARS/);
    await assert.rejects(restoreSqlite(join(linked,'image.sqlite'),pin,restored),/RECOVERY_IMAGE_HAS_SIDECARS/);
    const fresh=join(dir,'fresh'),current=await snapshotSqlite(legacy,fresh);
    await restoreSqlite(join(fresh,'image.sqlite'),current,restored);
    const checked=await openRecoveredSqlite(restored,current);
    try{
      assert.deepEqual({...checked.prepare('SELECT display,citation FROM source WHERE id=1').get()},{display:0,citation:'revised'});
    }finally{checked.close();}
  }finally{live.close();}
});
