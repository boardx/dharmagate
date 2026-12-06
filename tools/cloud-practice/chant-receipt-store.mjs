// Development adapter. The host owns authentication, membership and its live snapshot.
import {DatabaseSync} from 'node:sqlite';
import {validRecord} from '../../apps/web/src/chant/model.mjs';
import {recordDigest,recordPayload} from '../../apps/web/src/chant/record-receipts.mjs';

export function openChantReceiptStore(filename,{authorize}) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS chant_record(account TEXT, id TEXT, digest TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(account,id));
    CREATE TABLE IF NOT EXISTS chant_allocation(account TEXT, team TEXT, id TEXT, PRIMARY KEY(account,team,id));`);
  const record = db.prepare('SELECT digest FROM chant_record WHERE account=? AND id=?');
  const allocation = db.prepare('SELECT 1 FROM chant_allocation WHERE account=? AND team=? AND id=?');
  const add = db.prepare('INSERT OR IGNORE INTO chant_record VALUES(?,?,?,?)');
  const link = db.prepare('INSERT OR IGNORE INTO chant_allocation VALUES(?,?,?)');
  const reply = (body,status=200) => Response.json(body,{status,headers:{'cache-control':'private, no-store','vary':'Cookie'}});
  return {close:()=>db.close(),async fetch(request) {
    const url = new URL(request.url);
    const match = /^\/api\/chant\/groups\/([A-Za-z0-9_-]{1,100})\/records(?:\/([A-Za-z0-9_-]{1,100})\/receipt)?$/.exec(url.pathname);
    if (!match) return null;
    const [,group,receiptId] = match;
    const write = !receiptId;
    if (request.method !== (write?'POST':'GET')) return reply({error:'METHOD'},405);
    if (write && (request.headers.get('origin')!==url.origin || request.headers.get('X-DG-Chant')!=='1')) return reply({error:'ORIGIN'},403);
    let row,digest;
    if (write) {
      try {row=await request.json()} catch {return reply({error:'INVALID_RECORD'},400)}
      if (!validRecord(row)) return reply({error:'INVALID_RECORD'},400);
      digest=await recordDigest(row);
    }
    const account=await authorize(request,group);
    if (!account) return reply({error:'ACCESS_DENIED'},403);
    if (account!==request.headers.get('X-DG-Chant-Account')) return reply({error:'ACCOUNT_CHANGED'},409);
    const id=write?row.id:receiptId;
    if (!write) {
      const known=record.get(account,id);
      return reply({account,group,id,digest:known?.digest??null,status:allocation.get(account,group,id)?'allocated':'absent'});
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      const known=record.get(account,id);
      if (known && known.digest!==digest) {
        db.exec('ROLLBACK');
        return reply({error:'RECORD_CONFLICT_OR_ACCESS_CHANGED'},409);
      }
      const added=Boolean(add.run(account,id,digest,JSON.stringify(recordPayload(row))).changes);
      const allocated=Boolean(link.run(account,group,id).changes);
      db.exec('COMMIT');
      return reply({account,group,id,digest,status:'allocated',added,allocated});
    } catch(error) {db.exec('ROLLBACK');throw error}
  }};
}
