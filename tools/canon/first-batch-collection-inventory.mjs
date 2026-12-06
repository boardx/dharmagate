// Inventory metadata and the presence of intact registered originals. Never return the XML body.
import {firstBatch,firstBatchCommit} from '../../apps/web/src/canon-first-batch.mjs';
import {originalIntakePin} from './first-batch-intake.mjs';
import {stat} from 'node:fs/promises';
const [directory]=process.argv.slice(2);
if(!directory||!(await stat(directory)).isDirectory())throw Error('Supply the original XML directory');
const records=[];
for(const row of firstBatch){
  let status='verified';
  try{await originalIntakePin(row.id,directory,'noncommercial-intact-original');}
  catch(error){
    if(error.code==='ENOENT')status='missing';
    else if(['ORIGINAL_MISMATCH','EDITION_NOTICE_MISMATCH'].includes(error.message))status='mismatch';
    else throw error;
  }
  records.push({collection:'CBETA',id:row.id,institution:'CBETA',sourceRecordId:row.id,title:row.title,
    editionLabel:firstBatchCommit,candidateWorkReference:null,frameRecords:0,
    source:'https://github.com/cbeta-org/xml-p5/blob/'+firstBatchCommit+'/T/'+row.id.slice(0,3)+'/'+row.id+'.xml',
    originalText:{status,sha256:row.rawSha256,bytes:row.sourceBytes,rightsRevision:'cbeta-taisho-nc-intact:'+row.headerSha256}});
}
console.log(JSON.stringify(records));
