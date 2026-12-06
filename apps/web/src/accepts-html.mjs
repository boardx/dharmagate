export function acceptsHtml(request){
 const accept=request.headers.get('accept');
 if(!accept)return true;
 const ranges=accept.toLowerCase().split(',').map(item=>item.trim().split(/\s*;\s*/));
 for(const type of ['text/html','text/*','*/*']){
  const matches=ranges.filter(([range])=>range===type);
  if(matches.length)return matches.some(([, ...params])=>{
   const q=params.find(p=>p.startsWith('q='));
   return q===undefined||Number(q.slice(2))>0;
  });
 }
 return false;
}

// Compare the MIME essence only; type names are case-insensitive and parameters are separate.
export function hasMediaType(response,expected){
 return response?.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()===expected;
}
