// Export private intake descriptors only for the reviewed, intact noncommercial originals.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {firstBatch,firstBatchCommit} from '../../apps/web/src/canon-first-batch.mjs';

const sum=value=>createHash('sha256').update(value).digest('hex');
export async function originalIntakePin(id,directory,purpose){
  if(purpose!=='noncommercial-intact-original')throw Error('EXPLICIT_INTACT_ORIGINAL_PURPOSE_REQUIRED');
  const r=firstBatch.find(entry=>entry.id===id);
  if(!r)throw Error('EDITION_NOT_IN_FIRST_BATCH');
  const bytes=await readFile(join(directory,r.id+'.xml'));
  if(bytes.length!==r.sourceBytes||sum(bytes)!==r.rawSha256)throw Error('ORIGINAL_MISMATCH');
  const xml=bytes.toString('utf8'),header=xml.match(/<teiHeader>[\s\S]*?<\/teiHeader>/)?.[0];
  if(!header||sum(header)!==r.headerSha256||!xml.split('\n')[r.noticeLine-1]?.includes(
    'Available for non-commercial use when distributed with this header intact.'))throw Error('EDITION_NOTICE_MISMATCH');
  const path='T/'+r.id.slice(0,3)+'/'+r.id+'.xml';
  const gitBlob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  return {gitBlob,unit:id,work:r.title,version:firstBatchCommit,sha256:r.rawSha256,bytes:r.sourceBytes,
    provenance:'https://github.com/cbeta-org/xml-p5/blob/'+firstBatchCommit+'/'+path+'#L'+r.noticeLine,
    sourceURL:'https://raw.githubusercontent.com/cbeta-org/xml-p5/'+firstBatchCommit+'/'+path,
    rightsRevision:'cbeta-taisho-nc-intact:'+r.headerSha256,
    license:'CC BY-NC-SA 4.0; CBETA Taisho A; noncommercial digital original with complete header, attribution, publisher notice and version',
    actions:{download:true,display:false,search:false,embedding:false,rag:false,training:false}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [directory,purpose]=process.argv.slice(2);
  if(!directory||!purpose)throw Error('Specify the local XML directory and purpose');
  console.log(JSON.stringify(await Promise.all(firstBatch.map(r=>originalIntakePin(r.id,directory,purpose))),null,2));
}
