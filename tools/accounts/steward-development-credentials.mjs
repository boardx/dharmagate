// Verifier for host-provisioned, random 256-bit development credentials.
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const required=['local-demo','local-reviewer'];
const secondApplicant='local-second';
const hash=value=>createHash('sha256').update(value).digest();
const hex=/^[0-9a-f]{64}$/;
export async function provisionDevelopmentAccounts(directory,{withSecondApplicant=false}={}){
  await mkdir(directory,{mode:0o700}); // Refuse an existing directory, including a prior credential set.
  const bindings={};
  for(const subject of withSecondApplicant?[...required,secondApplicant]:required){
    const credential=randomBytes(32).toString('hex');
    await writeFile(join(directory,subject+'.key'),credential+'\n',{flag:'wx',mode:0o600});
    bindings[subject]=hash(credential).toString('hex');
  }
  await writeFile(join(directory,'bindings.json'),JSON.stringify(bindings)+'\n',{flag:'wx',mode:0o600});
}
export const changedLoginSession=Symbol('changed login session');
export async function readDevelopmentVerifier(file){
  const data=JSON.parse(await readFile(file,'utf8'));
  const subjects=Object.keys(data||{});
  if(!required.every(subject=>subjects.includes(subject)) ||
    !subjects.every(subject=>(required.includes(subject)||subject===secondApplicant) && typeof data[subject]==='string' && hex.test(data[subject])) ||
    new Set(Object.values(data)).size!==subjects.length)throw Error('INVALID_DEVELOPMENT_CREDENTIAL_BINDINGS');
  const records=subjects.map(subject=>[subject,Buffer.from(data[subject],'hex')]);
  return async function authenticate(request,currentFormState){
    if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))return null;
    const reader=request.body?.getReader();
    if(!reader)return null;
    const chunks=[];let size=0;
    try{
      for(;;){
        const {done,value}=await reader.read();if(done)break;
        size+=value.length;
        if(size>(currentFormState?192:128)){await reader.cancel();return null;}
        chunks.push(value);
      }
    }finally{reader.releaseLock();}
    const form=new URLSearchParams(Buffer.concat(chunks).toString('utf8')),secret=form.get('credential');
    if(currentFormState&&(form.has('state')||request.headers.get('sec-fetch-mode')==='navigate')){
      const state=form.get('state');
      if(!state||form.getAll('state').length!==1||state!==currentFormState())return changedLoginSession;
      form.delete('state');
    }
    if(form.size!==1||!hex.test(secret||''))return null;
    const supplied=hash(secret);
    return records.find(([,digest])=>timingSafeEqual(supplied,digest))?.[0]??null;
  };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const withSecondApplicant=process.argv.length===4&&process.argv[3]==='--second-applicant';
  if(process.argv.length!==3&&!withSecondApplicant)throw Error('Expected a new private directory and optionally --second-applicant');
  await provisionDevelopmentAccounts(process.argv[2],{withSecondApplicant});
}
