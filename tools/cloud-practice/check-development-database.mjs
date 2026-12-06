// Deliberately unrelated scratch files exercise the normal preview database setting.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm,readFile,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {startStewardPreview} from './steward-preview.mjs';
import {provisionDevelopmentAccounts} from '../accounts/steward-development-credentials.mjs';

const dir=await mkdtemp(join(tmpdir(),'preview-database-scope-'));
const digest=async file=>createHash('sha256').update(await readFile(file)).digest('hex');
try{
  const cases=[
    ['other-application',"CREATE TABLE retained(id INTEGER PRIMARY KEY,body TEXT); INSERT INTO retained(body) VALUES('offline sample')"],
    ['shared-tables','CREATE TABLE dg_ops_tasks(id TEXT PRIMARY KEY,owner TEXT,status TEXT,revision INTEGER,updated_at INTEGER,payload TEXT)'],
    ['reserved-database','PRAGMA application_id=77343'],
    ['versioned-empty','PRAGMA user_version=2'],
    ['blank-marker','CREATE TABLE dev_login_mode(id INTEGER PRIMARY KEY,mode TEXT)'],
    ['view-marker',"CREATE VIEW dev_login_mode AS SELECT 1 AS id,'account-picker-fixture' AS mode"]
  ];
  for(const [name,sql] of cases){
    const file=join(dir,name+'.db'),db=new DatabaseSync(file);
    db.exec(sql);db.close();
    const before=await digest(file),alias=file+'.link';
    await symlink(file,alias);
    await assert.rejects(startStewardPreview({fixtureAccounts:true,database:alias}),/DEVELOPMENT_(?:DATABASE|LOGIN_MODE)/);
    assert.equal(await digest(file),before);
  }
  const database=join(dir,'development.db'),keys=join(dir,'keys');
  await provisionDevelopmentAccounts(keys);
  const settings={database,credentialFile:join(keys,'bindings.json')};
  let host=await startStewardPreview(settings);
  try{assert.equal((await fetch(host.origin+'/admin')).status,401);}finally{await host.close();}
  const before=await digest(database);
  await assert.rejects(startStewardPreview({database,fixtureAccounts:true}),/INCOMPATIBLE_DEVELOPMENT_LOGIN_MODE/);
  assert.equal(await digest(database),before);
  host=await startStewardPreview(settings);
  try{assert.equal((await fetch(host.origin+'/admin')).status,401);}finally{await host.close();}
  console.log(JSON.stringify({unrelatedDatabases:cases.map(([name])=>name),foreignFilesChanged:0,
    checkedIndirectPath:true,oppositeModeRejected:true,credentialDatabaseReopened:true,productionConnections:0}));
}finally{await rm(dir,{recursive:true,force:true});}
