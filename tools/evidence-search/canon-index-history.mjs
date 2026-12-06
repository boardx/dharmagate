import {sqliteCitationLocations} from '../../apps/web/src/evidence-search/citation-locations.mjs';
import {indexHistory} from './index-history.mjs';
import {DatabaseSync} from 'node:sqlite';
import {admittedCanonObjects,queryCanonHistory} from './canon-history-reader.mjs';
import {PHRASE_SCOPE as pin} from '../../apps/web/src/evidence-search/phrase-search.mjs';
if(['snapshot-set','restore-set','query-set','citation-set'].includes(process.argv[2])){
  const {runCanonRecovery}=await import('./canon-recovery.mjs');
  console.log(JSON.stringify(await runCanonRecovery(process.argv.slice(2))));
}else{
  const [dbPath,rawPath,documentPath,approvalPath,action,arg,expected]=process.argv.slice(2);
  if(!['build','select','query','locate','head'].includes(action))throw Error('Usage: node canon-index-history.mjs DATABASE SOURCE_XML READING_JSON APPROVAL_JSON build [LINE_COUNT] | select GENERATION EXPECTED_HEAD_OR_NONE | query TERM | locate TERM | head');
  const {doc,stored,readCurrent}=await admittedCanonObjects(rawPath,documentPath,approvalPath);
  const db=new DatabaseSync(dbPath);
  try{
    const history=indexHistory(db,{readCurrent});
    let result;
    if(action==='build'){
      const n=arg===undefined?doc.lines.length:Number(arg);
      if(!Number.isSafeInteger(n)||n<1||n>doc.lines.length)throw Error('INVALID_LINE_COUNT');
      const handles=doc.lines.slice(0,n).map(line=>({editionId:pin.unit,segmentId:line.id}));
      result={revision:await history.build(handles),segments:handles.length};
    }else if(action==='select'){
      if(!expected)throw Error('EXPECTED_HEAD_REQUIRED');
      result={active:await history.activate(arg,expected==='none'?null:expected)};
    }else if(action==='query'||action==='locate'){
      result=await queryCanonHistory({history,stored},arg,action==='locate'?sqliteCitationLocations(db):undefined);
    }else result={active:history.head()};
    console.log(JSON.stringify(result));
  }finally{db.close();}
}
