import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {createFullCanonLibrary} from '../../apps/web/src/full-canon-library.mjs';
import {convertPublisherXml,readingModel,sha256} from '../../apps/web/src/tei-browser-reader.mjs';

// Compose the verified-original-XML reader with only the explicitly supplied development edition.
export function localNativeReader(f){
  const {commit,gitBlob,sourcePath,title,authors,sourceDate,extent}=f.doc;
  const sha=x=>createHash('sha256').update(x).digest('hex');
  const row={id:f.id,collection:'T',volume:f.id.split('n')[0],gitBlob,sourcePath,title,authors,sourceDate,extent,pages:f.pages??1,juan:f.juan??['1'],
    rightsEligible:true,publicationEligible:true,license:'CC BY-NC-SA 4.0',qualityWarnings:[],sourceBytes:Buffer.byteLength(f.raw),
    rawSha256:f.edition.sourceSha256,readingSha256:f.edition.readingSha256};
  const data=Buffer.from(JSON.stringify({commit,sourceUnits:1,items:[row]})),gz=gzipSync(data);
  const key='canon/'+commit+'/catalogue.gz',catalogue={key,bytes:gz.length,sha256:sha(gz),encoding:'gzip',decodedBytes:data.length,decodedSha256:sha(data)};
  f.objects.set(key,gz);f.objects.set('canon/'+commit+'/original-xml/'+f.id+'.xml',f.raw);
  const browserReaderScript='globalThis.DharmaGateTEI={convertPublisherXml:'+convertPublisherXml+',readingModel:'+readingModel+',sha256:'+sha256+'};';
  const native=createFullCanonLibrary({bootstrap:{commit,catalogue,sourceReader:true,counts:{T:1},sourceUnits:1,sourceBytesTotal:row.sourceBytes},
    browserReaderScript,readObject:key=>f.bucket.get(key),fetchSource(){throw Error('External fetch denied in local development');}});
  return native;
}
