export function mediaByteRange(value,length){
 if(!value||!/^bytes\s*=/i.test(value)||value.includes(','))return null;
 const match=value.trim().match(/^bytes=(\d*)-(\d*)$/i);if(!match||!match[1]&&!match[2])return false;
 if(!Number.isSafeInteger(length)||length<=0)return false;
 if(!match[1]){
  const suffix=Math.min(Number(match[2]),length);
  return suffix>0?{start:length-suffix,end:length-1}:false;
 }
 // Digits beyond the object's last byte can be clamped before using the
 // endpoint as an offset, including decimals larger than Number.MAX_SAFE_INTEGER.
 const start=Number(match[1]);
 const end=match[2]?Math.min(Number(match[2]),length-1):length-1;
 return start<length&&end>=start?{start,end}:false;
}
function backgroundUnavailable(request,code,message){return new Response(request.method==='HEAD'?null:JSON.stringify({error:code,message}),{status:503,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','retry-after':'60'}})}
// Full-file SHA verification is an upload/readback gate; reads verify fixed key/size and any supplied SHA metadata.
function storedChecksum(object){const checksum=object?.checksums?.sha256;if(checksum!==undefined&&checksum!==null){let bytes;if(checksum instanceof ArrayBuffer)bytes=new Uint8Array(checksum);else if(ArrayBuffer.isView(checksum))bytes=new Uint8Array(checksum.buffer,checksum.byteOffset,checksum.byteLength);else return null;if(bytes.length!==32)return null;return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')}const custom=object?.customMetadata;if(custom&&Object.hasOwn(custom,'sha256'))return typeof custom.sha256==='string'&&/^[a-f0-9]{64}$/.test(custom.sha256)?custom.sha256:null;return undefined}
function validStoredObject(object,recording,privateMedia){return !!object&&object.key===recording.storageKey&&object.size===recording.bytes&&((!privateMedia&&storedChecksum(object)===undefined)||storedChecksum(object)===recording.sha256)&&typeof object.etag==='string'&&object.etag.length>0&&object.etag.length<=512&&!/[\x00-\x20\x7f"]/.test(object.etag)&&object.httpEtag==='"'+object.etag+'"'}
function matchesEntityTag(value,etag,weak){
 if(value.trim()==='*')return true;
 // Commas can belong to an opaque tag. Interpret them as separators only outside quotes.
 const member=/[ \t]*(?:((?:W\/)?"[\x21\x23-\x7e\x80-\xff]*")[ \t]*)?(?:,|$)/y;
 let found=false;
 while(member.lastIndex<value.length){
  const match=member.exec(value);
  if(!match)return false;
  const candidate=match[1];
  if(candidate&&(weak?candidate.replace(/^W\//,''):candidate)===etag)found=true;
 }
 return found;
}
// Convert all three HTTP-date forms to UTC; reject permissive Date.parse inputs
// such as numeric timestamps, local-zone dates and overflowing calendar days.
function httpDate(value){
 if(!value)return NaN;
 let canonical=value;
 const old=/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (\d{2})-([A-Z][a-z]{2})-(\d{2}) (\d{2}:\d{2}:\d{2}) GMT$/.exec(value);
 const ascii=/^([A-Z][a-z]{2}) ([A-Z][a-z]{2}) ( [1-9]|0[1-9]|[12]\d|3[01]) (\d{2}:\d{2}:\d{2}) (\d{4})$/.exec(value);
 if(old){
  const now=new Date().getUTCFullYear();
  let year=now-now%100+Number(old[4]);
  if(year<now-50)year+=100;
  if(year>now+50)year-=100;
  canonical=old[1].slice(0,3)+', '+old[2]+' '+old[3]+' '+year+' '+old[5]+' GMT';
 }else if(ascii){
  canonical=ascii[1]+', '+ascii[3].trim().padStart(2,'0')+' '+ascii[2]+' '+ascii[5]+' '+ascii[4]+' GMT';
 }
 const millis=Date.parse(canonical);
 return Number.isFinite(millis)&&new Date(millis).toUTCString()===canonical?millis:NaN;
}
export function mediaPrecondition(request,etag,headers){
 const modified=Date.parse(headers['last-modified']);
 const required=request.headers.get('if-match');
 if(required!==null?!matchesEntityTag(required,etag,false):modified>httpDate(request.headers.get('if-unmodified-since'))){
  return new Response(null,{status:412,headers:{...headers,'content-length':'0'}});
 }
 const excluded=request.headers.get('if-none-match');
 if(excluded!==null?matchesEntityTag(excluded,etag,true):modified<=httpDate(request.headers.get('if-modified-since'))){
  const responseHeaders=new Headers(headers);
  responseHeaders.delete('content-length');
  return new Response(null,{status:304,headers:responseHeaders});
 }
 return null;
}
function lastModified(object){return object.uploaded instanceof Date&&Number.isFinite(object.uploaded.getTime())?object.uploaded.toUTCString():null}
function ifRangeMatches(value,etag,modified){
 if(!value)return true;
 if(value.startsWith('"'))return value===etag;
 return httpDate(value)===Date.parse(modified);
}
async function closeUnusedBody(object){try{await object?.body?.cancel?.()}catch{/* Never replace the useful error with stream cleanup failure. */}}
export async function r2MediaResponse(request, recording, bucket, headers, {mime='audio/mpeg', privateMedia=false}={}){
 if(!bucket||typeof bucket.head!=='function'||typeof bucket.get!=='function')return backgroundUnavailable(request,'AUDIO_STORAGE_UNAVAILABLE','录音尚未接入专用存储，请稍后再试。');
 let head;try{head=await bucket.head(recording.storageKey)}catch{return backgroundUnavailable(request,'AUDIO_STORAGE_READ_FAILED','录音暂时无法读取，请稍后重试。')}
 if(!head)return backgroundUnavailable(request,'BACKGROUND_OBJECT_UNAVAILABLE','该录音尚未准备好，请稍后再试。');
 if(!validStoredObject(head,recording,privateMedia))return backgroundUnavailable(request,'BACKGROUND_OBJECT_METADATA_MISMATCH','录音文件校验未通过，暂不播放。');
 const mediaHeaders={...headers,'content-type':mime,'content-length':String(recording.bytes),'accept-ranges':'bytes','cache-control':privateMedia?'private, no-store':'public, max-age=31536000, immutable, no-transform',etag:head.httpEtag},modified=lastModified(head);if(modified)mediaHeaders['last-modified']=modified;
 const precondition=mediaPrecondition(request,head.httpEtag,mediaHeaders);
 if(precondition)return precondition;
 const range=request.method==='GET'&&ifRangeMatches(request.headers.get('if-range'),head.httpEtag,modified)?mediaByteRange(request.headers.get('range'),recording.bytes):null;
 if(range===false)return new Response(null,{status:416,headers:{...mediaHeaders,'content-range':'bytes */'+recording.bytes,'content-length':'0'}});
 if(request.method==='HEAD')return new Response(null,{headers:mediaHeaders});
 const options={onlyIf:{etagMatches:head.etag}};if(range)options.range={offset:range.start,length:range.end-range.start+1};
 let object;try{object=await bucket.get(recording.storageKey,options)}catch{return backgroundUnavailable(request,'AUDIO_STORAGE_READ_FAILED','录音暂时无法读取，请稍后重试。')}
 // Conditional R2 get returns metadata without a body on a failed precondition. This is a race, not a client304.
 if(!object?.body||typeof object.body.getReader!=='function'){await closeUnusedBody(object);return backgroundUnavailable(request,'BACKGROUND_OBJECT_CHANGED','录音正在更新，请重新尝试。')}
 if(!validStoredObject(object,recording,privateMedia)||object.etag!==head.etag||(head.version&&object.version!==head.version)||(!range&&object.range&&(object.range.offset!==0||object.range.length!==recording.bytes))||(range&&(object.range?.offset!==range.start||object.range?.length!==range.end-range.start+1))){await closeUnusedBody(object);return backgroundUnavailable(request,'BACKGROUND_OBJECT_CHANGED','录音文件状态已变化，请重新尝试。')}
 if(range)return new Response(object.body,{status:206,headers:{...mediaHeaders,'content-range':`bytes ${range.start}-${range.end}/${recording.bytes}`,'content-length':String(range.end-range.start+1)}});
 return new Response(object.body,{headers:mediaHeaders});
}
