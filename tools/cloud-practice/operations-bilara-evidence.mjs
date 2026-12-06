// Only the included, checksum-pinned public source and its own license are registered.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const revision='c336b29972190d39ebbf758c6044b260b6b7d2dc';
const documents=[
  {workId:'mn10',versionId:'bilara-mn10-en-sujato-'+revision,locator:'mn10:6.1',
    file:'mn10_translation-en-sujato.json',hash:'42978efcb72b20be12180a9f76d22431016f19fdcc3c5962f9db27de0684f50e',label:'《念处经》英译'},
  {workId:'bilara-license',versionId:'bilara-license-'+revision,locator:'LICENSE.md',
    file:'Bilara-LICENSE.md',hash:'fb244eaafc121b9f5b14dbecb20ac407b3acf6eec8c5028fc1e3bd0afb1a6f3f',label:'Bilara 译本 CC0 声明'}
];
export function openOperationsEvidence(base=new URL('baselines/development-r105/DG-024/',import.meta.url)){
  function read({versionId,locator}){
    const doc=documents.find(item=>item.versionId===versionId&&item.locator===locator);
    if(!doc)return null;
    try{
      const bytes=readFileSync(new URL(doc.file,base));
      if(createHash('sha256').update(bytes).digest('hex')!==doc.hash)return null;
      if(doc.workId==='mn10'&&(!JSON.parse(bytes)[locator]||!read(documents[1])))return null;
      return {workId:doc.workId,versionId,locator,contentSha256:doc.hash,current:true,published:true,actions:{read:true}};
    }catch{return null;}
  }
  return {read,publicReferences:()=>documents.filter(read).map(({label,versionId,locator})=>({label,versionId,locator}))};
}
