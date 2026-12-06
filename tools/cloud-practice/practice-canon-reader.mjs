import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {localNativeReader} from '../evidence-search/local-native-reader.mjs';

// CBETA's noncommercial intact-header notice and copyright §2A cover Taishō vol. 19.
// The original XML stays with the operator. The browser checks the independent
// reading-model digest before opening any page or resolving an old line link.
export async function practiceCanonReader(path){
  const raw=await readFile(path);
  const sourceSha256='ae261d68ba2457fcf3d556ac1ffa251594e3ca1479b74407cab2ffee3e7764e9';
  if(createHash('sha256').update(raw).digest('hex')!==sourceSha256)throw Error('Practice canon XML does not match the pinned CBETA edition');
  const objects=new Map();
  return localNativeReader({
    id:'T19n0945',raw,objects,pages:40,juan:Array.from({length:10},(_,index)=>String(index+1)),
    doc:{commit:'8ebac86d00719479db5777dc6cd77ba111c3067a',gitBlob:'f7e1841d5203c4e7e5f5c50524b6bc66b743b048',
      sourcePath:'T/T19/T19n0945.xml',title:'大佛頂如來密因修證了義諸菩薩萬行首楞嚴經',authors:['唐 般剌蜜帝譯'],
      sourceDate:'2026-07-15 07:59:25 +0800',extent:'10卷'},
    edition:{sourceSha256,readingSha256:'3552336d33784ca44a3b3ddcfb443db01fa6c8c97e772fe1ef42b3dcd2e0ab40'},
    bucket:{async get(key){
      const bytes=objects.get(key);
      if(!bytes)return null;
      const blob=new Blob([bytes]);
      return {size:blob.size,body:blob.stream()};
    }}
  });
}
