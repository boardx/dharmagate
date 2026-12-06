// Private, single-host development storage. Only explicitly reported excerpts are kept.
import {sqliteClueBoard} from '../../apps/web/src/earth/shared-clue-board.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {openSync,closeSync,constants,fstatSync,lstatSync} from 'node:fs';
import {join} from 'node:path';

export function openFixedRoomReports(directory){
 let filename=':memory:';
 if(directory){
  const dir=lstatSync(directory);
  if(!dir.isDirectory()||dir.uid!==process.getuid()||(dir.mode&0o077))throw Error('Use an owner-only room data directory');
  filename=join(directory,'fixed-room.sqlite3');
  const fd=openSync(filename,constants.O_CREAT|constants.O_RDWR|constants.O_NOFOLLOW,0o600);
  try{
   const file=fstatSync(fd);
   if(!file.isFile()||file.uid!==process.getuid()||(file.mode&0o077)||file.nlink!==1)throw Error('Use a private room database');
  }finally{closeSync(fd)}
 }
 const db=new DatabaseSync(filename);
 db.exec(`PRAGMA secure_delete=ON;
  CREATE TABLE IF NOT EXISTS room_report(id TEXT PRIMARY KEY, author TEXT NOT NULL,name TEXT NOT NULL,
   text TEXT NOT NULL,zone TEXT NOT NULL,until INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS room_restriction(author TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('mute','remove')),
   until INTEGER NOT NULL,PRIMARY KEY(author,action));
  CREATE TABLE IF NOT EXISTS room_member(subject TEXT PRIMARY KEY,id TEXT UNIQUE NOT NULL);`);
 let sweepTimer;
 const purge=db.prepare('DELETE FROM room_report WHERE until<=?');
 const purgeRestrictions=db.prepare('DELETE FROM room_restriction WHERE until<=?');
 const nextExpiry=db.prepare('SELECT MIN(until) AS deadline FROM (SELECT until FROM room_report UNION ALL SELECT until FROM room_restriction)');
 function scheduleSweep(){
  clearTimeout(sweepTimer);
  let delay;
  try{
   const at=Date.now();
   purge.run(at);purgeRestrictions.run(at);
   const {deadline}=nextExpiry.get();
   if(deadline===null)return;
   delay=Math.max(1,deadline-at);
  }catch{delay=1000}
  sweepTimer=setTimeout(scheduleSweep,delay);sweepTimer.unref();
 }
 scheduleSweep();
 const insert=db.prepare('INSERT OR IGNORE INTO room_report VALUES(?,?,?,?,?,?)');
 return {
  cluePins:sqliteClueBoard(db),
  load(at){
   purge.run(at);purgeRestrictions.run(at);
   return db.prepare('SELECT id,author,name,text,zone,until FROM room_report WHERE until>?').all(at);
  },
  save({id,author,name,text,zone,until}){insert.run(id,author,name,text,zone,until);scheduleSweep()},
  loadRestrictions(at){
   purgeRestrictions.run(at);
   return db.prepare('SELECT author,action,until FROM room_restriction WHERE until>?').all(at);
  },
  remove(id,restriction){
   db.exec('BEGIN IMMEDIATE');
   try{
    const item=db.prepare('DELETE FROM room_report WHERE id=? RETURNING author').get(id);
    if(!item)throw Error('Report is no longer pending');
    if(restriction){
     db.prepare(`INSERT INTO room_restriction VALUES(?,?,?) ON CONFLICT(author,action)
       DO UPDATE SET until=MAX(room_restriction.until,excluded.until)`).run(item.author,restriction.action,restriction.until);
    }
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e}
   scheduleSweep();
  },
  memberId(subject){
   const old=db.prepare('SELECT id FROM room_member WHERE subject=?').get(subject);
   if(old)return old.id;
   db.prepare('INSERT OR IGNORE INTO room_member VALUES(?,?)').run(subject,randomUUID());
   return db.prepare('SELECT id FROM room_member WHERE subject=?').get(subject).id;
  },
  close(){clearTimeout(sweepTimer);db.close()},
 };
}
