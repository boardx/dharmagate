// Offline recovery of the admitted canon's two source objects and its lexical index.
import {createHash} from 'node:crypto';
import {copyFile,mkdir,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {snapshotSqlite,restoreSqlite,openRecoveredSqlite} from '../media-rights/sqlite-recovery.mjs';
import {indexHistory} from './index-history.mjs';
import {citationAddress,readCitationLocation,sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {admittedCanonObjects,canonHistoryService,queryCanonHistory} from './canon-history-reader.mjs';
import {PHRASE_SCOPE as edition} from '../../apps/web/src/evidence-search/phrase-search.mjs';

const format='dg-canon-recovery-v1';
async function digest(path){return createHash('sha256').update(await readFile(path)).digest('hex');}
async function exclusiveDirectory(path,fn){
  await mkdir(path,{mode:0o700});
  try{return await fn();}catch(error){await rm(path,{recursive:true,force:true});throw error;}
}
function objects(dir){
  return {raw:join(dir,'source.xml'),document:join(dir,'reading.json'),index:join(dir,'index')};
}
async function recoveredReader(db,paths,approval){
  const {stored,readCurrent}=await admittedCanonObjects(paths.raw,paths.document,approval);
  return {stored,history:indexHistory(db,{readCurrent,readOnly:true})};
}
async function verifyCitationPins(db){
  // Old snapshots from before location issuance have no citation table.
  if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='dg_search_citation_locations'").get())return;
  for(const {key,citation} of db.prepare('SELECT key,citation FROM dg_search_citation_locations').iterate()){
    let ref;
    try{ref=JSON.parse(citation);}catch{throw Error('CANON_RECOVERY_CITATION_PIN_MISMATCH');}
    if(!ref||await citationAddress(ref)!==key)throw Error('CANON_RECOVERY_CITATION_PIN_MISMATCH');
  }
}
async function verify(objects,receipt,approval,read){
  if(receipt.format!==format||receipt.unit!==edition.unit||receipt.commit!==edition.commit||
      receipt.rawSha256!==edition.sourceSHA256||!/^[0-9a-f]{64}$/.test(receipt.generation)||
      await digest(objects.raw)!==receipt.rawSha256||await digest(objects.document)!==receipt.documentSha256){
    throw Error('CANON_RECOVERY_OBJECT_MISMATCH');
  }
  const db=await openRecoveredSqlite(objects.index,receipt.index);
  try{
    const reader=await recoveredReader(db,objects,approval);
    if(reader.history.head()!==receipt.generation)throw Error('CANON_RECOVERY_GENERATION_MISMATCH');
    return await read(reader,db);
  }finally{db.close();}
}
async function snapshot(db,raw,document,approval,directory){
  return exclusiveDirectory(directory,async()=>{
    const dest=objects(directory);
    await copyFile(raw,dest.raw);await copyFile(document,dest.document);
    const index=await snapshotSqlite(db,dest.index);
    const image=await openRecoveredSqlite(dest.index,index);
    let generation;
    try{
      const reader=await recoveredReader(image,dest,approval);
      generation=(await reader.history.open()).revision;
      await verifyCitationPins(image);
    }finally{image.close();}
    const rawSha256=await digest(dest.raw);
    if(rawSha256!==edition.sourceSHA256)throw Error('CANON_RECOVERY_OBJECT_MISMATCH');
    return {format,unit:edition.unit,commit:edition.commit,generation,rawSha256,documentSha256:await digest(dest.document),index};
  });
}
async function restore(directory,receipt,approval,destDir){
  return exclusiveDirectory(destDir,async()=>{
    const src=objects(directory),dest=objects(destDir);
    await copyFile(src.raw,dest.raw);await copyFile(src.document,dest.document);
    await restoreSqlite(join(src.index,'image.sqlite'),receipt.index,dest.index);
    await verify(dest,receipt,approval,async(reader,db)=>{
      await reader.history.open();
      await verifyCitationPins(db);
    });
    return {restored:receipt.unit,generation:receipt.generation};
  });
}
export async function runCanonRecovery(args){
  const [command,...paths]=args;
  if(command==='snapshot-set'&&paths.length===5)return snapshot(...paths);
  if(['restore-set','query-set','citation-set'].includes(command)&&paths.length===4){
    const [dir,receiptFile,approval,argument]=paths;
    const receipt=JSON.parse(await readFile(receiptFile,'utf8'));
    if(command==='restore-set')return restore(dir,receipt,approval,argument);
    return verify(objects(dir),receipt,approval,async(reader,db)=>{
      if(command==='query-set')return queryCanonHistory(reader,argument);
      if(!/^\/resources\/search\/citation\/[a-f0-9]{64}$/.test(argument))throw Error('INVALID_CITATION_LOCATION');
      const {service}=await canonHistoryService(reader);
      const response=await readCitationLocation(new Request('https://dharmagate.us'+argument),service,sqliteCitationLocations(db,{readOnly:true}));
      return {status:response.status,html:await response.text()};
    });
  }
  throw Error('snapshot-set DB XML READING APPROVAL NEW_DIR | restore-set SET RECEIPT APPROVAL NEW_DIR | query-set RESTORED RECEIPT APPROVAL TERM | citation-set RESTORED RECEIPT APPROVAL CITATION_PATH');
}
