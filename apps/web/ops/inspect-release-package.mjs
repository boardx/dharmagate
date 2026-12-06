// Offline only. The reviewed inventory ({version,files:{relativePath:sha256}}) lives outside the candidate.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {open,readdir,lstat} from 'node:fs/promises';
import {join} from 'node:path';

export async function inspectReleasePackage(directory,inventory,version){
  const failures=[];
  const files=inventory?.files;
  if(!version||inventory?.version!==version||!files||Array.isArray(files)||typeof files!=='object'||
      !Object.keys(files).length||Object.values(files).some(v=>typeof v!=='string'||!/^[0-9a-f]{64}$/.test(v))){
    return {ok:false,checkedFiles:0,failures:['Reviewed inventory missing or invalid for this candidate']};
  }
  const seen=new Set();
  const fail=(path,reason)=>failures.push(path+': '+reason);
  async function scan(folder,prefix){
    const entries=await readdir(folder,{withFileTypes:true});
    for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))){
      const path=prefix+entry.name,full=join(folder,entry.name);
      if(/(?:^|\/)(?:migrations?|\.wrangler|\.git)(?:\/|$)/i.test(path)||
         /(?:^|\/)(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|secrets?(?:\..*)?)$/i.test(path)||
         /\.(?:sqlite3?|db)(?:-(?:shm|wal|journal))?$|\.(?:sql|pem|key|p12|pfx)$/i.test(path)){
        fail(path,'local state, migration or credential material');continue;
      }
      if(entry.isDirectory()){await scan(full,path+'/');continue;}
      if(!entry.isFile()){fail(path,'non-regular entry');continue;}
      if(!Object.hasOwn(files,path)){fail(path,'not in the reviewed inventory');continue;}
      const handle=await open(full,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
      try{
        if(!(await handle.stat()).isFile()){fail(path,'non-regular entry');continue;}
        const hash=createHash('sha256');let tail='',sqlite=false,credential=false,first=true;
        for await(const chunk of handle.createReadStream({autoClose:false})){
          hash.update(chunk);
          if(first){sqlite=chunk.subarray(0,16).equals(Buffer.from('SQLite format 3\0'));first=false;}
          const text=tail+chunk.toString('latin1');
          if(/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|["'](?:api[_-]?token|client[_-]?secret|private[_-]?key)["']\s*:\s*["'][^"'\s]/i.test(text))credential=true;
          tail=text.slice(-128);
        }
        seen.add(path);
        if(sqlite||credential)fail(path,'database or credential content');
        if(hash.digest('hex')!==files[path])fail(path,'reviewed digest mismatch');
      }finally{await handle.close();}
    }
  }
  try{
    if(!(await lstat(directory)).isDirectory())throw Error();
    await scan(directory,'');
  }catch{failures.push('Candidate directory could not be inspected completely');}
  for(const path of Object.keys(files))if(!seen.has(path))fail(path,'reviewed file missing or ineligible');
  return {ok:failures.length===0,checkedFiles:seen.size,failures};
}
