// The local operator supplies redacted provider receipts. No mail transport is used here.
import {instant} from './receipt-time.mjs';
import {DatabaseSync} from 'node:sqlite';

const sha = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const kinds = ['synthetic-development','supplied-pilot-receipts'];

export function storeEmailTaskReceipts(path,kind,row){
  const events=row.usage.taskReceipts;
  const db=new DatabaseSync(path);
  try{
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS email_task_meter (
        kind TEXT NOT NULL, account TEXT NOT NULL, delivery TEXT NOT NULL,
        cohort TEXT NOT NULL, task TEXT NOT NULL, delivered_at TEXT NOT NULL, receipt TEXT NOT NULL,
        PRIMARY KEY(kind,account,delivery), UNIQUE(kind,account,receipt)
      );
      CREATE INDEX IF NOT EXISTS email_task_scope ON email_task_meter(kind,account,cohort,task,delivered_at);
      BEGIN IMMEDIATE`);
    const lookup=db.prepare('SELECT cohort,task,delivered_at,receipt FROM email_task_meter WHERE kind=? AND account=? AND delivery=?');
    const insert=db.prepare('INSERT INTO email_task_meter VALUES(?,?,?,?,?,?,?)');
    let imported=0;
    for(const event of events){
      const key=[kind,row.accountScopeSha256,event.deliveryScopeSha256];
      const previous=lookup.get(...key);
      if(previous){
        if(previous.cohort!==row.cohortScopeSha256||previous.task!==event.taskScopeSha256||
          previous.delivered_at!==event.deliveredAt||previous.receipt!==event.receiptSha256)throw new Error('Conflicting email delivery receipt');
        continue;
      }
      insert.run(...key,row.cohortScopeSha256,event.taskScopeSha256,event.deliveredAt,event.receiptSha256);
      imported++;
    }
    db.exec('COMMIT');
    return {kind:kind,imported,alreadyRecorded:events.length-imported,receiptAuthenticity:'requires independent verification'};
  }finally{db.close();} // Closing rolls back the entire batch on any failure.
}

export function readEmailTaskUsage(path,kind,account,cohort,task,window=null){
  if(!kinds.includes(kind)||![account,cohort,task].every(sha))throw new Error('Invalid email task scope');
  if(window!==null&&(!instant(window.start)||!instant(window.end)||window.start>=window.end))throw new Error('Invalid email attribution period');
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    const query='SELECT COUNT(*) AS n FROM email_task_meter WHERE kind=? AND account=? AND cohort=? AND task=?';
    const args=[kind,account,cohort,task];
    const {n}=window===null?db.prepare(query).get(...args):
      db.prepare(query+' AND delivered_at>=? AND delivered_at<?').get(...args,window.start,window.end);
    return {kind,taskScopeSha256:task,...(window===null?{}:{window:{start:window.start,end:window.end}}),recordedDeliveries:n||null,
      source:n?'imported-delivery-receipts':'no-task-receipts',receiptAuthenticity:'requires independent verification'};
  }finally{db.close();}
}
