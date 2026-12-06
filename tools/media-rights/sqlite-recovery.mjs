// Offline SQLite snapshots. A recovered file is never attached to a running application.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, mkdir, open, readFile, readdir, realpath, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync, backup } from 'node:sqlite';

async function fingerprint(path) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return {bytes, sha256:hash.digest('hex')};
}

function checkReceipt(receipt) {
  // The original R50 drill kept only the byte count and SHA-256 outside the image.
  if (!receipt || (Object.hasOwn(receipt,'format') && receipt.format !== 'dg-sqlite-image-v1') ||
      !Number.isSafeInteger(receipt.bytes) || receipt.bytes < 512 || !/^[a-f0-9]{64}$/.test(receipt.sha256)) {
    throw Error('UNSUPPORTED_BACKUP_RECEIPT');
  }
}

// Only standalone, privately held backup images may skip the WAL. Never use
// immutable mode for a running database: it would ignore committed WAL pages.
function openImage(path) {
  const uri=pathToFileURL(resolve(path));
  uri.searchParams.set('immutable','1');
  const db=new DatabaseSync(uri.href,{readOnly:true});
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
    const integrity=db.prepare('PRAGMA integrity_check').all();
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' ||
        db.prepare('PRAGMA foreign_key_check').get()) throw Error('DATABASE_INTEGRITY_FAILED');
    return db;
  } catch (error) {db.close();throw error;}
}

async function requireStandalone(path) {
  const name=basename(path);
  const entries=await readdir(dirname(path));
  if (entries.some(entry=>[name+'-wal',name+'-shm',name+'-journal'].includes(entry))) {
    throw Error('RECOVERY_IMAGE_HAS_SIDECARS');
  }
}

async function standalonePath(source) {
  const path=await realpath(source);
  if(resolve(source)!==path)await requireStandalone(source);
  await requireStandalone(path);
  return path;
}

export async function openRecoveredSqlite(directory,receipt) {
  checkReceipt(receipt);
  const path=await standalonePath(join(directory,'image.sqlite'));
  const actual=await fingerprint(path);
  if(actual.bytes!==receipt.bytes||actual.sha256!==receipt.sha256)throw Error('BACKUP_PIN_MISMATCH');
  await requireStandalone(path);
  return openImage(path);
}

async function buildImage(directory, build) {
  await mkdir(directory,{mode:0o700}); // Atomic, fails if the destination exists.
  try {
    const stage = join(directory,'.partial');
    const result = await build(stage);
    await chmod(stage,0o600);
    await rename(stage,join(directory,'image.sqlite'));
    return result;
  } catch (error) {
    await rm(directory,{recursive:true,force:true});
    throw error;
  }
}

export async function snapshotSqlite(source,directory) {
  if (!(await stat(source)).isFile()) throw Error('SOURCE_FILE_REQUIRED');
  return buildImage(directory,async stage => {
    const db = new DatabaseSync(resolve(source),{readOnly:true});
    try {await backup(db,stage);} finally {db.close();}
    // The online backup includes committed WAL pages. Change only the offline
    // copy so ordinary read-only SQLite clients can use it on read-only media.
    const image=new DatabaseSync(stage);
    try {
      if(image.prepare('PRAGMA journal_mode=DELETE').get().journal_mode!=='delete')throw Error('SNAPSHOT_JOURNAL_MODE');
    } finally {image.close();}
    openImage(stage).close();
    return {format:'dg-sqlite-image-v1',...await fingerprint(stage)};
  });
}

export async function restoreSqlite(source,receipt,directory) {
  checkReceipt(receipt);
  return buildImage(directory,async stage => {
    const path=await standalonePath(source);
    if ((await stat(path)).size !== receipt.bytes) throw Error('BACKUP_PIN_MISMATCH');
    await copyFile(path,stage);
    // A writer may have opened the source while the copy was in progress.
    await requireStandalone(path);
    const {bytes,sha256} = await fingerprint(stage);
    if (bytes !== receipt.bytes || sha256 !== receipt.sha256) throw Error('BACKUP_PIN_MISMATCH');
    const handle = await open(stage,'r');
    try {
      const header = Buffer.alloc(16);
      await handle.read(header,0,16,0);
      if (header.toString('latin1') !== 'SQLite format 3\0') throw Error('INVALID_SQLITE_IMAGE');
    } finally {await handle.close();}
    openImage(stage).close();
    return {bytes,sha256,integrity:'ok'};
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action,...args] = process.argv.slice(2);
  if (action === 'snapshot' && args.length === 2) console.log(JSON.stringify(await snapshotSqlite(...args)));
  else if (action === 'restore' && args.length === 3) {
    const [source,receipt,directory] = args;
    console.log(JSON.stringify(await restoreSqlite(source,JSON.parse(await readFile(receipt,'utf8')),directory)));
  } else throw Error('sqlite-recovery.mjs snapshot LOCAL_DB NEW_DIR | restore SNAPSHOT RECEIPT_JSON NEW_DIR');
}
