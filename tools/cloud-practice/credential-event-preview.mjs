// Local M9 preview. The host subject is appointed by the operator, never by the login form.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createM9EventRooms} from '../../apps/web/src/earth/m9-event-room.mjs';
import {startStewardPreview} from './steward-preview.mjs';

export function credentialEventPreview({WebSocketServer,credentialFile,hostSubject,database,port=0,clock=Date.now}){
  return startStewardPreview({credentialFile,database,port,m9Development:{hostSubject,clock,
    mount({server,origin,admission}){
      const ws=new WebSocketServer({noServer:true,maxPayload:4096});
      // No content is assigned by this identity preview.
      const rooms=createM9EventRooms({admission,clock,cardsForEvent:()=>[]});
      function upgrade(req,socket,head){
        const match=/^\/world\/m9-room-socket\/(event-\d{10})$/.exec(req.url);
        if(!match||req.headers.origin!==origin||req.headers.host!==new URL(origin).host){socket.destroy();return;}
        ws.handleUpgrade(req,socket,head,peer=>{
          let delivery=Promise.resolve();
          const send=frame=>{
            // A recipient can lose its session between polling ticks while a different member is speaking.
            delivery=delivery.then(async()=>{
              if(peer.readyState!==1)return;
              const member=await entry;
              if(await member.checkAccess()&&peer.readyState===1)peer.send(JSON.stringify(frame));
            }).catch(()=>peer.close(1008));
          };
          const entry=rooms.connect({id:match[1],request:new Request(origin+req.url,{headers:req.headers}),
            send,disconnect:reason=>peer.close(1008,reason)});
          let queue=entry.then(()=>{});
          queue.catch(()=>peer.close(1008));
          peer.on('message',bytes=>{
            queue=queue.then(async()=>{const member=await entry;await member.command(JSON.parse(bytes.toString()));})
              .catch(()=>peer.close(1008));
          });
          peer.on('close',()=>entry.then(member=>member.leave(),()=>{}));
          peer.on('error',()=>peer.terminate());
        });
      }
      server.on('upgrade',upgrade);
      return ()=>{server.off('upgrade',upgrade);for(const peer of ws.clients)peer.terminate();ws.close();};
    }
  }});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [wsModule,credentialFile,hostSubject,database]=process.argv.slice(2);
  if(!wsModule||!credentialFile||!hostSubject||!database)throw Error('Expected ws module, credential bindings, appointed host subject and development SQLite path');
  const {WebSocketServer}=await import(pathToFileURL(resolve(wsModule)).href);
  const preview=await credentialEventPreview({WebSocketServer,credentialFile,hostSubject,database});
  console.log(preview.origin+'/admin/events?lang=en');
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>preview.close());
}
