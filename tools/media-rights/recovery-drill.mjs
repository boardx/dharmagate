// Offline drill using only fresh synthetic data. Never accepts a database path.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {DatabaseSync} from 'node:sqlite';
import {snapshotSqlite, restoreSqlite, openRecoveredSqlite} from './sqlite-recovery.mjs';
import {createIdentityBoundary} from '../../apps/web/src/identity-boundary.mjs';
import {openQuarantine} from './sqlite-quarantine.mjs';
import {createVersionedCitationBridge} from '../../apps/web/src/evidence-search/versioned-citation-bridge.mjs';

const args = process.argv.slice(2).map(Number);
if (args.length !== 3 || args.some(x => !Number.isSafeInteger(x) || x <= 0) || args[0] > 300) {
  throw Error('usage: node recovery-drill.mjs <1..300 synthetic objects> <development RPO ms> <development RTO ms>');
}
const [count, rpoTarget, rtoTarget] = args;
const dir = await mkdtemp(join(tmpdir(),'dg-recovery-'));
const hash = data => createHash('sha256').update(data).digest('hex');
const pin = {assetId:'sourcegrant',sourceId:'fixture',sourceVersion:'v1',rightsVersion:1};
const target = n => ({assetId:'edition',kind:'original',objectId:'page-'+n,generation:'v1'});
const text = n => Buffer.from('Development page '+n+'\n');
const cite = n => ({
  editionId:'edition', segmentId:'page-'+n, version:'v1', sourceCommit:'a'.repeat(40),
  sourceSha256:hash(text(n)), segmentSha256:hash(text(n)), rightsRevision:'v1', locator:'page '+n,
  sourceURL:'https://fixture.invalid/catalogue', readURL:'/canon/fixture#page-'+n,
});
function metadata(ref, size){
  const ids = {source_id:'fixture',work_id:'work',translation_id:'fixture-translation',
    version_id:'v1',source_revision:ref.sourceCommit};
  return {binding:{editionId:ref.editionId,version:ref.version,sourceCommit:ref.sourceCommit,...ids},
    archive:{descriptor:{...ids,source_sha256:ref.sourceSha256,byte_length:size,
      license_revision:'grant-1',provenance_ref:'fixture-proof'},predecessor:null,authorization:'not-granted-by-archive'},citation:ref};
}

let live, shadow;
try {
  live = new DatabaseSync(join(dir,'live.db'));
  live.exec('PRAGMA journal_mode=WAL');
  const source = openQuarantine(live);
  live.exec('CREATE TABLE drill_citations (segment TEXT PRIMARY KEY, metadata TEXT NOT NULL)');
  const add = n => {
    const bytes=text(n), ref=cite(n);
    source.add({...target(n),payload:bytes,paths:[[pin]]});
    live.prepare('INSERT INTO drill_citations VALUES (?,?)').run(ref.segmentId, JSON.stringify(metadata(ref,bytes.length)));
  };
  const start = performance.now();
  for(let n=0;n<count;n++) add(n);
  const closedTarget={...target(0),objectId:'withdrawn-between-snapshot-and-restore'};
  source.add({...closedTarget,payload:text(0),paths:[[{...pin,assetId:'othergrant'}]]});
  // The provider committed a cleanup but its caller lost the acknowledgement.
  const cleaned={...target(0),objectId:'cleanup-before-snapshot'};
  source.add({...cleaned,payload:text(0),paths:[[pin]]});
  const operation={...pin,targetAssetId:cleaned.assetId,kind:cleaned.kind,objectId:cleaned.objectId,generation:cleaned.generation};
  operation.token=hash(JSON.stringify(operation));
  const acknowledged=source.cleanupAdapters.original.quarantineIfUnreferenced(operation);
  assert.equal(acknowledged.status,'quarantined');
  const watermark = performance.now();
  const snapshotDir = join(dir,'snapshot');
  const externalReceipt = await snapshotSqlite(join(dir,'live.db'),snapshotDir);
  const savedPath = join(snapshotDir,'image.sqlite');
  const snapshot = await readFile(savedPath);
  const withdrawnAfterSnapshot=new Set(['othergrant']);
  add(count); // One acknowledged post-snapshot event would need independent replay.
  const outage = performance.now();
  live.close(); live=null;

  const damaged = Buffer.from(snapshot);
  damaged[damaged.length-1] ^= 1;
  const damagedPath=join(dir,'damaged.db');
  await writeFile(damagedPath,damaged,{flag:'wx',mode:0o600});
  await assert.rejects(restoreSqlite(damagedPath,externalReceipt,join(dir,'rejected')),/BACKUP_PIN_MISMATCH/);
  const isolated=join(dir,'isolated-restore');
  await restoreSqlite(savedPath,externalReceipt,isolated);
  shadow = await openRecoveredSqlite(isolated,externalReceipt);
  const restored = openQuarantine(shadow);
  const rows = shadow.prepare('SELECT segment, metadata FROM drill_citations ORDER BY segment').all();
  assert.equal(rows.length,count);

  // Current rights and catalogue head live outside the backup and can change after it.
  let status='approved', revision=1;
  const ledger={getCurrent:async assetId=>({assetId,status:withdrawnAfterSnapshot.has(assetId)?'withdrawn':status,rightsVersion:revision,expiresAt:null,
    permissions:{download:'allowed'},evidence:{reviewedBy:'fixture',snapshotSha256:'1'.repeat(64)}})};
  assert.equal(await restored.read(closedTarget,{ledger,purpose:'download'}),null);
  assert.equal(await restored.read(cleaned,{ledger,purpose:'download'}),null);
  const identity=createIdentityBoundary({
    readLegacySession:request=>{
      const id={'fixture=owner':'owner','fixture=other':'other'}[request.headers.get('cookie')];
      return id&&{user:{id},expires:'2099-01-01T00:00:00Z'};
    },
    lookupMembership:(subjectId,tenantId)=>({subjectId,tenantId,role:'member'}),
  });
  const owner=new Request('https://dharmagate.us/fixture',{headers:{cookie:'fixture=owner'}});
  const bridge = createVersionedCitationBridge({
    authorizeCurrent:async({request,reference})=>{
      const principal=await identity.resolve(request,'test');
      const allowed=identity.canReadPrivate(principal,{ownerId:'owner',tenantId:'test'}) && status==='approved' && revision===1;
      return {principalId:allowed?'owner':'guest',revision:'r'+revision,purpose:'view-version-metadata',
        status:status==='approved'?'active':'withdrawn',allowMetadata:allowed,allowTombstone:false,
        resource:{editionId:reference.editionId,version:reference.version}};
    },
    readCurrentHead:async()=>({editionId:'edition',version:'v2',sourceCommit:'b'.repeat(40),sourceSha256:'b'.repeat(64),revision:'head-v2'}),
    readVersionMetadata:async({segmentId})=>JSON.parse(shadow.prepare('SELECT metadata FROM drill_citations WHERE segment=?').get(segmentId).metadata),
  });
  const read = n=>restored.read(target(n),{ledger,purpose:'download'});
  const resolve = (reference,request=owner)=>bridge.resolve({citation:reference,request});
  for(let n=0;n<count;n++){
    const bytes=await read(n), reference=cite(n), result=await resolve(reference);
    assert.equal(result.status,'historical');assert.equal(result.descriptor.segmentId,reference.segmentId);
    assert.equal(result.descriptor.sourceSha256,hash(bytes));assert.equal(result.descriptor.segmentSha256,hash(bytes));
  }
  assert.equal(await read(count),null);
  assert.equal((await resolve(cite(count))).status,'unavailable');
  assert.equal((await resolve({...cite(0),segmentSha256:'0'.repeat(64)})).status,'unavailable');
  assert.equal((await resolve(cite(0),new Request(owner.url))).status,'unavailable');
  assert.equal((await resolve(cite(0),new Request(owner.url,{headers:{cookie:'fixture=other'}}))).status,'unavailable');
  const missingAuthority={getCurrent:async()=>{throw Error('fixture unavailable')}};
  assert.equal(await restored.read(target(0),{ledger:missingAuthority,purpose:'download'}),null);
  status='withdrawn';revision=2;
  assert.equal(await read(0),null);assert.equal((await resolve(cite(0))).status,'unavailable');
  status='approved';revision=3;
  assert.equal(await read(0),null);assert.equal((await resolve(cite(0))).status,'unavailable');
  const stored=shadow.prepare('SELECT receipt_id AS id FROM dg_media_receipts WHERE token=?').get(operation.token);
  assert.equal(stored?.id,acknowledged.receiptId);
  // Replay against a disposable writer, never against the immutable inspection copy.
  const replay=join(dir,'isolated-replay');
  await restoreSqlite(savedPath,externalReceipt,replay);
  const scratch=new DatabaseSync(join(replay,'image.sqlite'));
  try{
    const provider=openQuarantine(scratch);
    const repeated=provider.cleanupAdapters.original.quarantineIfUnreferenced(operation);
    assert.deepEqual({...repeated},acknowledged);
    assert.equal(scratch.prepare('SELECT count(*) AS n FROM dg_media_receipts').get().n,1);
    assert.equal(scratch.prepare('SELECT quarantined FROM dg_media_objects WHERE object_name=?').get(cleaned.objectId).quarantined,1);
  }finally{scratch.close();}
  const end=performance.now();
  const rpoMs=Math.ceil(outage-watermark), rtoMs=Math.ceil(end-outage);
  const result = {scope:'synthetic local SQLite recovery',objects:count,bytes:snapshot.length,
    writeMs:Math.ceil(watermark-start),backupAndPostSnapshotWriteMs:rpoMs,
    recoveryPointAgeMs:rpoMs,recoveryTimeMs:rtoMs,developmentTargetsMs:{rpo:rpoTarget,rto:rtoTarget},
    developmentTargetsMet:rpoMs<=rpoTarget&&rtoMs<=rtoTarget,lostPostSnapshotEvents:1,
    preservedProviderReceipt:true,replayedWithoutDuplicate:true,matchedHistoricalCitations:count,corruptionRejected:true,withdrawalAndRegrantIsolated:true,anonymousAndOtherOwnerDenied:true,postSnapshotWithdrawalDenied:true,unavailableLedgerDenied:true};
  console.log(JSON.stringify(result));
  if(!result.developmentTargetsMet)process.exitCode=1;
}finally{
  shadow?.close();live?.close();await rm(dir,{recursive:true,force:true});
}
