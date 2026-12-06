"""Replay short real keys between two sender draw frames with current and prior editor bundles."""
import argparse
import hashlib
import json
import unittest
from pathlib import Path

from playwright.sync_api import expect

from test_yard_rooms import YardRoomTest
from yard_room_fixture import PATH

PROBE=r"""
(()=>{
  const at=()=>performance.timeOrigin+performance.now();
  window.probe={inputs:[],sent:[],received:[],drawn:[]};
  for(const type of ['keydown','keyup'])document.addEventListener(type,event=>{
    if(event.target.tagName==='CANVAS')probe.inputs.push({type,code:event.code,at:at()});
  },true);
  const Original=WebSocket;
  window.WebSocket=class extends Original{
    constructor(...args){super(...args);this.addEventListener('message',event=>{
      const v=JSON.parse(event.data);
      if(v.type==='state'&&v.person.id==='alice')probe.received.push({at:at(),pose:v.person.pose});
    });}
    send(data){const v=JSON.parse(data);if(v.type==='move')probe.sent.push({at:at(),pose:v.pose});return super.send(data);}
  };
  const native=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
  const queue=new Map();let seq=0,holding=false;
  window.holdDraws=()=>{holding=true;};
  window.releaseDraws=()=>{holding=false;for(const cb of queue.values())native(cb);queue.clear();return at();};
  window.requestAnimationFrame=cb=>{if(!holding)return native(cb);queue.set(--seq,cb);return seq;};
  window.cancelAnimationFrame=id=>{if(!queue.delete(id))cancel(id);};
  window.watchPeer=id=>{
    const node=document.querySelector('.yard-avatar-label[data-member="'+id+'"]');
    new MutationObserver(()=>{
      if(node.hidden||!['walking','turning'].includes(node.dataset.activity))return;
      const pose=probe.received.at(-1);
      if(!pose)return;
      const changed=at(),activity=node.dataset.activity;
      native(()=>{if(!node.hidden)probe.drawn.push({pose:pose.pose,activity,changed,frame:at()});});
    }).observe(node,{attributes:true});
  };
})();
"""


class InputGap(YardRoomTest):
    baseline=None
    held_end='sender'
    output=None
    def test_webgl_input_gap(self):
        self.enable_movement=True
        self.invites['issued-first']='first'
        current=self.bundle
        report={'scope':'Two real Chromium clients on loopback; controlled trials hold draw callbacks on the named endpoint. Actual elapsed times and receiver frames use native clocks.','heldEndpoint':self.held_end,'builds':{}}
        self.output.parent.mkdir(parents=True,exist_ok=True)
        for variant,bundle in [('before',self.baseline.read_bytes()),('after',current)]:
            self.bundle=bundle
            result={'bundleSha256':hashlib.sha256(bundle).hexdigest(),'samples':[]}
            report['builds'][variant]=result
            pages=[]
            for identity in ['alice','bob']:
                self.members[identity]={'alternatives':False}
                ctx=self.browser.new_context(has_touch=identity=='bob',is_mobile=identity=='bob',viewport={'width':390,'height':700},reduced_motion='reduce')
                self.addCleanup(ctx.close)
                ctx.add_cookies([{'name':'yard_fixture_visitor','value':identity,'url':self.origin}])
                p=ctx.new_page()
                p.add_init_script(PROBE)
                p.goto(self.origin+PATH+'?site=DG-23#invite=issued-first')
                p.locator('#yard-low-detail').click()
                p.locator('#yard-name').fill(identity);p.locator('#yard-join').click()
                expect(p.locator('#yard-room')).to_be_visible()
                pages.append(p)
            actor,viewer=pages
            canvas=actor.locator('#view canvas')
            actor.bring_to_front()
            canvas.focus()
            actor.keyboard.down('w')
            try:actor.wait_for_function("parseFloat(document.querySelector('#coordinates').textContent.split('Z ')[1])<31",timeout=60000)
            finally:actor.keyboard.up('w')
            badge=viewer.locator('.yard-avatar-label[data-member=alice]')
            expect(badge).to_be_visible(timeout=15000)
            viewer.evaluate("watchPeer('alice')")
            for held in [True,False]:
                for key,kind in [('ArrowLeft','turning'),('ArrowRight','turning'),('w','walking'),('s','walking')]:
                    actor.bring_to_front()
                    canvas.focus()
                    actor.wait_for_timeout(850)
                    expect(badge).to_have_attribute('data-activity','standing',timeout=10000)
                    actor.evaluate("()=>{probe.inputs=[];probe.sent=[];}")
                    viewer.evaluate("()=>{probe.received=[];probe.drawn=[];}")
                    held_page=actor if self.held_end=='sender' else viewer
                    if held:held_page.evaluate('holdDraws()')
                    try:
                        actor.keyboard.down(key);actor.wait_for_timeout(160);actor.keyboard.up(key)
                    finally:
                        if held and self.held_end=='receiver':
                            # Allow all motion packets and the old 500 ms gait timeout to expire.
                            viewer.wait_for_timeout(1100)
                        released=held_page.evaluate('releaseDraws()')
                    actor.wait_for_timeout(900)
                    a=actor.evaluate('probe');v=viewer.evaluate('probe')
                    down=next(e['at'] for e in a['inputs'] if e['type']=='keydown')
                    up=next(e['at'] for e in a['inputs'] if e['type']=='keyup')
                    sent=next((e for e in a['sent'] if e['at']>=down),None)
                    delivered=next((e for e in v['received'] if sent and e['pose']==sent['pose']),None)
                    drawn=next((e for e in v['drawn'] if delivered and e['activity']==kind and e['changed']>=delivered['at']),None)
                    sample={'key':key,'heldDraws':held,'keyDown':down,'keyUp':up,'releasedDrawCallbacks':released,'sent':sent,'received':delivered,'visibleFrame':drawn}
                    if sent:sample['inputToFirstSendMs']=round(sent['at']-down,2)
                    if delivered:sample['sendToReceiveMs']=round(delivered['at']-sent['at'],2)
                    if drawn:
                        sample['receiveToVisibleFrameMs']=round(drawn['frame']-delivered['at'],2)
                        sample['inputToVisibleFrameMs']=round(drawn['frame']-down,2)
                    result['samples'].append(sample)
                    self.output.write_text(json.dumps(report,indent=2)+'\n')
                    print(variant,key,'held' if held else 'normal',{k:v for k,v in sample.items() if k.endswith('Ms')},flush=True)
                    if held:
                        if self.held_end=='sender' and variant=='before':
                            self.assertIsNone(sent)
                        else:
                            self.assertIsNotNone(delivered)
                            self.assertLess(sent['at'],released)
                            if self.held_end=='receiver' and variant=='before':self.assertIsNone(drawn)
                            if variant=='after':self.assertIsNotNone(drawn)
            for p in pages:
                p.locator('#yard-leave').click()
                p.context.close()
        self.bundle=current


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--hold',choices=['sender','receiver'],default='sender')
    args=parser.parse_args();InputGap.baseline=args.baseline;InputGap.output=args.output;InputGap.held_end=args.hold
    suite=unittest.TestSuite([InputGap('test_webgl_input_gap')])
    raise SystemExit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
