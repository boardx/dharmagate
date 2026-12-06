import {fail} from './model.mjs';

export async function operationsForm(request,allowed,maxBytes){
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))fail(415,'FORM_REQUIRED');
  const reader=request.body?.getReader();
  if(!reader)fail(400,'INVALID_FORM');
  const decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
  try{
    for(;;){
      const {value,done}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>maxBytes){await reader.cancel();fail(413,'FORM_TOO_LARGE');}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
  }finally{reader.releaseLock();}
  const params=new URLSearchParams(text);
  for(const key of params.keys()){
    if(!allowed.includes(key)||params.getAll(key).length!==1)fail(400,'INVALID_FORM');
  }
  return Object.fromEntries(params);
}
