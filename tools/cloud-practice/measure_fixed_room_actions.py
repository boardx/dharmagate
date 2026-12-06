"""Measure native control activation to a frame after the receiver SVG changes in the development room."""
import argparse
from contextlib import ExitStack
import json
import math
import os
from pathlib import Path
import shutil
import subprocess

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
# Instrument native WebSocket submission and receipt. All room messages still
# traverse the normal application service, main-site identity and FIFO link.
CLOCK="""(() => {
 const Original=WebSocket;
 window.WebSocket=class extends Original{
   constructor(...args){
     super(...args);
     this.addEventListener('message',event=>{
       if(typeof event.data!=='string')return;
       const at=performance.timeOrigin+performance.now();
       const message=JSON.parse(event.data);
       if(message.type==='state')window.fixedRoomLastRoster=message.peers;
       if(message.type==='pose'&&window.fixedRoomLastRoster)window.fixedRoomLastRoster=window.fixedRoomLastRoster.map(p=>p.id===message.id?{...p,position:message.position,facing:message.facing}:p);
       window.recordRoomMessage?.(message,at,new TextEncoder().encode(event.data).length);
     });
   }
   send(data){
     if(window.recordRoomCommand&&typeof data==='string'){
       const at=performance.timeOrigin+performance.now();
       window.recordRoomCommand(JSON.parse(data),at);
     }
     return super.send(data);
   }
 };
})();"""
# Count actual canvas repaints synchronously requested by the incoming action.
MESSAGE_COST="""(() => {
 const proto=WebSocket.prototype,desc=Object.getOwnPropertyDescriptor(proto,'onmessage');
 let active=null;
 Object.defineProperty(proto,'onmessage',{...desc,set(callback){
   if(typeof callback!=='function')return desc.set.call(this,callback);
   desc.set.call(this,function(event){
     if(!window.fixedRoomSamplePacket)return callback.call(this,event);
     window.fixedRoomSamplePacket=false;
     const stats={gateRepaints:0,courtyardRepaints:0},start=performance.now();active=stats;
     const roster=document.getElementById('room-peers'),previous=Array.from(roster.children);
     const avatars=Array.from(document.querySelectorAll('#room-space [data-member]'));
     const panel=document.querySelector('[data-quiet-seats]')?.parentElement;
     const observer=new MutationObserver(()=>{});
     if(panel)observer.observe(panel,{childList:true,attributes:true,characterData:true,subtree:true});
     try{return callback.call(this,event)}
     finally{
       stats.handlerMs=performance.now()-start;
       stats.practicePanelMutations=panel?observer.takeRecords().length:null;
       observer.disconnect();
       stats.removedAvatarNodes=avatars.filter(el=>!el.isConnected).length;
       stats.replacedRosterRows=previous.filter(row=>row.parentNode!==roster).length;
       window.fixedRoomCost=stats;active=null;
     }
   });
 }});
 for(const [name,selector,key] of [['createLinearGradient','[data-particle-gate]','gateRepaints'],
                                   ['fillRect','[data-courtyards]','courtyardRepaints']]){
   const p=CanvasRenderingContext2D.prototype,original=p[name];
   p[name]=function(...args){
     if(active&&this.canvas.parentElement?.matches(selector))active[key]++;
     return original.apply(this,args);
   };
 }
})();"""
WATCH="""({id,action})=>{
 const svg=document.querySelector('#room-space'),label=()=>svg.querySelector('text[data-member="'+id+'"]'),
   marker=()=>svg.querySelector('path[data-member="'+id+'"]');
 const state=()=>action==='move'?label().getAttribute('x'):action==='turn'?marker().dataset.facing:label().textContent.includes('waving');
 const old=state(),clock=()=>performance.timeOrigin+performance.now();
 const initial=window.fixedRoomLastRoster.find(peer=>peer.id===id);
 let received=0,wireBytes=0,wireType=null;window.fixedRoomCost=null;window.fixedRoomSamplePacket=false;
 window.recordRoomMessage=(msg,at,bytes)=>{
   if(received)return;
   if(action==='wave'){if(msg.type==='wave'&&msg.id===id){received=at;wireBytes=bytes;wireType=msg.type;window.fixedRoomSamplePacket=true}return;}
   if(msg.type!=='state'&&msg.type!=='pose')return;
   const peer=msg.type==='pose'?(msg.id===id?msg:null):msg.peers.find(p=>p.id===id);
   if(peer&&(action==='turn'?peer.facing!==initial.facing:
     peer.position.x!==initial.position.x||peer.position.z!==initial.position.z)){received=at;wireBytes=bytes;wireType=msg.type;window.fixedRoomSamplePacket=true}
 };

 if(action==='wave'&&old)throw Error('Previous wave is still visible');
 window.fixedRoomSample=null;
 const frame=()=>{
   if(state()===old){requestAnimationFrame(frame);return;}
   const value=state(),rect=label().getBoundingClientRect();
   if(document.hidden||rect.width<=0||rect.height<=0||rect.bottom<=0||rect.top>=innerHeight)throw Error('Remote pose not visible');
   // A second rAF gives the changed SVG one paint opportunity. This does not time physical display scan-out.
   const observed=clock();
   requestAnimationFrame(()=>{window.recordRoomMessage=null;window.fixedRoomSample={old,value,observed,received,wireBytes,wireType,presented:clock(),cost:window.fixedRoomCost};});
 };
 requestAnimationFrame(frame);
}"""


def one_profile(pw,ws,mode,count,burst=False,prior=None,receiver_cpu=None):
    rows=[]
    with ExitStack() as stack:
        server=stack.enter_context(subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',str(ws),'-'],
            cwd=prior or ROOT,stdout=subprocess.PIPE,text=True,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'main-site','DG_FIXED_ROOM_LINK':mode}))
        stack.callback(server.terminate)
        origin=json.loads(server.stdout.readline())['origin']
        pages=[]
        for i,name in enumerate(['Lotus','Cedar']):
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            stack.callback(browser.close)
            ctx=browser.new_context(viewport={'width':390 if i else 1000,'height':844},is_mobile=bool(i),has_touch=bool(i))
            ctx.add_init_script((MESSAGE_COST if i and receiver_cpu else '')+CLOCK)
            page=ctx.new_page();pages.append(page)
            page.goto(origin+'/en/login')
            page.get_by_role('button',name='Sign in as '+('second applicant' if i else 'local test applicant'),exact=True).click()
            if i:
                page.goto(origin+'/preview/globe?site=DG-01&point=huazang&lang=en&scene=gate&stop=inside&view=text')
            else:
                page.goto(origin+'/?lang=en')
                for target in ['[data-world-entry]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]','[data-room-entry]']:
                    page.locator(target).click()
            page.locator('#room-name').fill(name);page.locator('#room-join').click()
            expect(page.locator('#room-peers li').first).to_be_visible()
        sender,receiver=pages
        if receiver_cpu:
            receiver.context.new_cdp_session(receiver).send('Emulation.setCPUThrottlingRate',{'rate':receiver_cpu})
        label=receiver.locator('#room-space text').filter(has_text='Lotus');expect(label).to_be_visible()
        member=label.get_attribute('data-member');receiver.locator('#room-space').scroll_into_view_if_needed()
        burst_result=None
        if burst:
            sender.locator('#room-space').focus()
            start=receiver.evaluate('id=>fixedRoomLastRoster.find(p=>p.id===id).position.x',member)
            sender.evaluate("()=>{window.sentSteps=[];window.recordRoomCommand=(p,at)=>{if(['position','step'].includes(p.type))sentSteps.push({p,at})}}")
            for _ in range(6):
                sender.keyboard.press('ArrowRight')
            sender.wait_for_timeout(2500)
            sent=sender.evaluate('sentSteps')
            self_position=sender.evaluate('id=>fixedRoomLastRoster.find(p=>p.id===id).position.x',member)
            observed=receiver.evaluate('id=>fixedRoomLastRoster.find(p=>p.id===id).position.x',member)
            projection=float(label.get_attribute('x'))
            assert len(sent)==6 and abs(self_position-observed)<.001 and abs(projection-(120+observed*2))<.01
            burst_result={'startX':start,'endX':observed,'displacement':round(observed-start,3),
                          'expectedDisplacement':4.8,'sent':sent,'observerLabelX':projection}
            if prior:assert observed-start<4.79,burst_result
            else:assert abs(observed-start-4.8)<.001,burst_result
        for ix in range(count):
            for action,selector in [('move','[data-move='+('east' if ix%2==0 else 'west')+']'),
                                    ('turn','[data-room-turn=left]'),('wave','#avatar-wave')]:
                if action=='wave':expect(label).not_to_contain_text('waving',timeout=8000)
                receiver.evaluate(WATCH,{'id':member,'action':action})
                button=sender.locator(selector)
                command={'move':'position','turn':'turn','wave':'wave'}[action]
                button.evaluate("""(e,command)=>{
                  window.recordRoomCommand=(payload,at)=>{if(payload.type===command||(command==='position'&&payload.type==='step')){window.fixedRoomSent=at;window.recordRoomCommand=null}};
                  e.addEventListener('click',()=>window.fixedRoomActivated=performance.timeOrigin+performance.now(),{capture:true,once:true});
                }""",command)
                button.press('Enter')
                receiver.wait_for_function('window.fixedRoomSample!==null',timeout=12000)
                sample=receiver.evaluate('window.fixedRoomSample');start=sender.evaluate('window.fixedRoomActivated')
                sent=sender.evaluate('window.fixedRoomSent')
                assert start<=sent<=sample['received']<=sample['observed']<=sample['presented'],sample
                rows.append({'action':action,'index':ix+1,'old':sample['old'],'value':sample['value'],
                             'wireType':sample['wireType'],'wireBytes':sample['wireBytes'],'controlToSendMs':round(sent-start,1),'sendToReceiveMs':round(sample['received']-sent,1),
                             'receiveToVisibleSvgMs':round(sample['observed']-sample['received'],1),
                             'observedMs':round(sample['observed']-start,1),'frameMs':round(sample['presented']-start,1)})
                if receiver_cpu:
                    assert sample['cost'] is not None,sample
                    rows[-1]['receiverWork']=sample['cost']
        return {'receiverCpuRate':receiver_cpu,'profile':mode,'chromium':browser.version,'burst':burst_result,'samples':rows,'p95Ms':{
            key:sorted(r['frameMs'] for r in rows if r['action']==key)[math.ceil(count*.95)-1] for key in ('move','turn','wave')}}


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('ws',type=Path);ap.add_argument('output',type=Path)
    ap.add_argument('--count',type=int,default=20);ap.add_argument('--profile',choices=['direct','constrained'])
    ap.add_argument('--burst',action='store_true',help='Check a six-step native key burst on the normal entry')
    ap.add_argument('--receiver-cpu',type=float,help='Emulate receiver CPU slowdown and record local message handler work')
    ap.add_argument('--prior',type=Path,help='Original host for the constrained-link lost-step comparison')
    args=ap.parse_args()
    if args.count<1:ap.error('--count must be positive')
    if args.receiver_cpu is not None and (not math.isfinite(args.receiver_cpu) or args.receiver_cpu<1):
        ap.error('--receiver-cpu must be a finite rate of at least 1')
    with sync_playwright() as pw:
        result=[]
        for mode in [args.profile] if args.profile else ['direct','constrained']:
            result.append(one_profile(pw,args.ws.resolve(),mode,args.count,args.burst,args.prior,args.receiver_cpu))
            args.output.write_text(json.dumps(result,indent=2)+'\n')
