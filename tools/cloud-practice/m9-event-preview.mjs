import {createM9QuestionAnchors} from '../../apps/web/src/earth/m9-question-anchor.mjs';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createMonasteryEntry} from '../../apps/web/src/earth/monastery-entry.mjs';
import {createM9EventRooms} from '../../apps/web/src/earth/m9-event-room.mjs';
import {createOperationsWorkbench} from '../../apps/web/src/operations-workbench/application.mjs';
import {createMemoryOperationsStore} from '../../apps/web/src/operations-workbench/store.mjs';
import {createRouter} from '../../apps/web/src/create-router.mjs';
import {sendPreviewResponse} from './send-preview-response.mjs';

const {WebSocketServer}=await import(pathToFileURL(process.argv[2]).href);
const tokens=Object.fromEntries(['host','guest','outsider'].map(role=>[role,randomUUID()]));
const now=Date.UTC(2027,0,1,10);
const ws=new WebSocketServer({noServer:true,maxPayload:4096});
const earth=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
const server=createServer(async(req,res)=>{
  try{
    const parts=[];
    for await(const chunk of req)parts.push(chunk);
    const request=new Request(origin+req.url,{method:req.method,headers:req.headers,
      ...(parts.length?{body:Buffer.concat(parts)}:{})});
    await sendPreviewResponse(await router.fetch(request,{}),req.method,res);
  }catch{
    res.writeHead(500);res.end();
  }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const workbench=createOperationsWorkbench({
  enabled:true,allowLoopbackPreview:true,allowSyntheticStore:true,origin,
  m9PilotEnabled:true,m9RoomAvailable:true,clock:()=>now,store:createMemoryOperationsStore(),
  authorize(request,{action}){
    const subject=Object.keys(tokens).find(role=>request.headers.get('cookie')==='m9-session='+tokens[role]);
    if(!subject||action==='events.host'&&subject!=='host')return null;
    return {allowed:true,subject,sessionRevision:'fixture',expiresAt:now+3600000,scope:subject==='host'?'all':'own'};
  },
});
const router=createRouter(earth,'',{operationsWorkbench:workbench});
const questionAnchors=createM9QuestionAnchors({
  admission:workbench.m9EventAdmission,
  authorizeCard({event,card}){
    if(card==='m9-preview-observation')return {
      event,card,kind:'observation',stop:'m9-court',sourceSha256:'a'.repeat(64),allowQuestionSharing:true
    };
  },
});
const rooms=createM9EventRooms({admission:workbench.m9EventAdmission,questionAnchors,
  cardsForEvent:()=>['m9-preview-map','m9-preview-observation'],clock:()=>now});
server.on('upgrade',(request,socket,head)=>{
  const match=/^\/world\/m9-room-socket\/(event-\d{10})$/.exec(request.url);
  if(!match||request.headers.origin!==origin){socket.destroy();return;}
  ws.handleUpgrade(request,socket,head,peer=>{
    const entry=rooms.connect({id:match[1],request:new Request(origin+request.url,{headers:request.headers}),
      send:frame=>{if(peer.readyState===1)peer.send(JSON.stringify(frame));},disconnect:reason=>peer.close(1008,reason)});
    entry.catch(()=>peer.close(1008));
    let queue=Promise.resolve();
    peer.on('message',bytes=>{
      queue=queue.then(async()=>{await (await entry).command(JSON.parse(bytes));}).catch(()=>peer.close(1008));
    });
    peer.on('close',()=>entry.then(member=>member.leave(),()=>{}));
    peer.on('error',()=>peer.terminate());
  });
});
console.log(JSON.stringify({origin,tokens}));
