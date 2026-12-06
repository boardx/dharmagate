import {access,readFile} from 'node:fs/promises';
import {brandFiles,brandRoot} from '../../apps/web/src/brand-entry.mjs';

export const localBrandAssets={
  async fetch(request){
    const name=new URL(request.url).pathname.slice(brandRoot.length);
    const type=brandFiles.get(name);
    if(!type)return new Response(null,{status:404});
    const file=new URL('../../apps/web/public/'+brandRoot.slice(1)+name,import.meta.url);
    if(request.method==='HEAD'){
      await access(file);
      return new Response(null,{headers:{'content-type':type}});
    }
    return new Response(await readFile(file),{headers:{'content-type':type}});
  }
};
