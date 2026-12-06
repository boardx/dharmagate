// The pin is presentation metadata; leave the stored citation and its stable address intact.
export function canonReaderLink(citation){
  const path=citation.readURL;
  if(typeof path!=='string'||!path.startsWith('/canon/zh?'))return path;
  const url=new URL(path,'https://dharmagate.us');
  if(url.searchParams.get('unit')!==citation.editionId||!url.hash||
      !/^[a-f0-9]{40}$/.test(citation.sourceCommit)||!/^[a-f0-9]{64}$/.test(citation.sourceSha256)||
      !/^[a-f0-9]{64}$/.test(citation.segmentSha256))return path;
  url.searchParams.set('sourceCommit',citation.sourceCommit);
  url.searchParams.set('sourceSha',citation.sourceSha256);
  url.searchParams.set('lineSha',citation.segmentSha256);
  return url.pathname+url.search+url.hash;
}
