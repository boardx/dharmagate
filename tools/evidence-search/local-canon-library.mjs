import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createFullCanonLibrary} from '../../apps/web/src/full-canon-library.mjs';

export function localCanonLibrary(f){
  const commit=f.edition.sourceCommit;
  const sha = x => createHash('sha256').update(x).digest('hex');
  function record(name, data) {
    const bytes = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data));
    const compressed = gzipSync(bytes),key = 'canon/'+commit+'/'+name+'.gz';
    f.objects.set(key,compressed);
    return {key,bytes:compressed.length,sha256:sha(compressed),encoding:'gzip',decodedBytes:bytes.length,decodedSha256:sha(bytes)};
  }
  const pages = [];
  for (const juan of new Set(f.doc.lines.map(line=>line.juan))) {
    const lines=f.doc.lines.filter(line=>line.juan===juan);
    for(let i=0;i<lines.length;i+=120) {
      const page=pages.length+1;
      pages.push({...record('page'+page,{page,unit:f.id,juan,lines:lines.slice(i,i+120),annotations:[],aiTranslated:false}),juan});
    }
  }
  const sourceObject=record('source',f.raw);
  const manifest=record('manifest',{id:f.id,commit,pages,sourceObject,title:f.doc.title,authors:f.doc.authors,extent:f.doc.extent,
    sourceHeaderXml:f.doc.sourceHeaderXml,licenseNotice:f.licenseNotice??'CC BY-NC-SA 4.0',publicationEligible:true,rightsEligible:true,qualityWarnings:[]});
  const catalogue=record('catalogue',{commit,sourceUnits:1,items:[{id:f.id,title:f.doc.title,authors:f.doc.authors,collection:'T',manifest}]});
  return createFullCanonLibrary({bootstrap:{commit,catalogue,sourceUnits:1},readObject:key=>f.bucket.get(key)});
}
