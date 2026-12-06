import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export async function sendPreviewResponse(response,method,output){
  output.writeHead(response.status,Object.fromEntries(response.headers));
  if(method==='HEAD'||!response.body){output.end();return;}
  if(/^(audio|video)\//i.test(response.headers.get('content-type')??'')){
    await pipeline(Readable.fromWeb(response.body),output);
    return;
  }
  output.end(Buffer.from(await response.arrayBuffer()));
}
