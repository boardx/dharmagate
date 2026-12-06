export function mountWalkPairPanel(root,send,t){
 const el=tag=>document.createElement(tag),panel=el('section'),title=el('h4'),summary=el('p'),status=el('p');
 const target=el('select'),invite=el('button'),actions={},label=el('label');
 panel.dataset.walkPair='';panel.hidden=true;status.setAttribute('role','status');status.tabIndex=-1;
 title.textContent=t('自愿同行','Walk together');summary.textContent=t('同行须双方同意。邀请一分钟后过期，等候或拒绝时都可继续独走。','Both visitors choose to pair. An invitation expires after one minute. Either may keep walking alone while waiting or after declining.');
 label.append(document.createTextNode(t('同房访客 ','Room visitor ')),target);invite.type='button';
 panel.append(title,summary,label,invite,status);
 let own,current,options='';
 invite.onclick=()=>{if(target.value)send({type:'walk_invite',target:target.value,previous:current?.id??null,previousState:current?.state??null})};
 for(const [action,zh,en] of [['accept','接受邀请','Accept invitation'],['decline','拒绝邀请','Decline invitation'],['cancel','撤销邀请','Cancel invitation'],['end','结束同行','End pairing']]){
   const b=el('button');b.type='button';b.textContent=t(zh,en);b.onclick=()=>{if(current)send({type:'walk_reply',request:current.id,action})};
   panel.append(b);actions[action]=b;
 }
 const block=el('button');block.type='button';
 block.textContent=t('暂停与此人的同行、聊天及语音十分钟','Block pairing, chat and voice with this visitor for 10 minutes');
 const quiet=el('button'),guide=el('details'),guideTitle=el('summary'),guideBody=el('p');
 quiet.type='button';quiet.textContent=t('静默模式','Quiet mode');quiet.hidden=guide.hidden=true;
 guideTitle.textContent=t('会友说明','Meeting other visitors');
 guideBody.textContent=t('同行由双方自愿确认，可随时结束。静默模式结束同行并停用麦克风、收听和发言；可独走、阅读区域文字，或在消息旁屏蔽及举报。同一会话重入时保留静默设置。','Pairing takes both visitors’ consent and either may end it. Quiet mode ends pairing, microphone capture, listening and posting. You can still walk, read zone chat, block a visitor or report a message. Quiet mode carries over when you rejoin with the same session.');
 guide.append(guideTitle,guideBody);panel.append(block,quiet,guide);root.append(panel);
 return function update(state,member){
   panel.hidden=state.walkInvites!=='walk-pair-v1';if(panel.hidden)return;
   const focused=document.activeElement;
   own=member;current=state.walkPair;
   const quietOn=state.peers.some(p=>p.id===own&&p.quietSelf);
   quiet.hidden=guide.hidden=state.socialQuiet!=='session-quiet-v1';
   quiet.setAttribute('aria-pressed',String(quietOn));quiet.onclick=()=>send({type:'social_quiet',active:!quietOn});
   summary.textContent=state.walkMeetup==='public-zone-v1'?t('双方同意后，可互见当前示意步道区域一分钟。可更新区域或结束同行，始终可以独走。','After both agree, partners can see each other’s schematic zone for one minute. Refresh your area or end pairing at any time. Walking alone stays available.'):t('邀请一分钟后过期。双方同意后才开始同行。','Invitations expire after one minute. Pairing starts only after both agree.');
   const peers=state.peers.filter(p=>p.id!==own&&p.canInteract!==false),key=JSON.stringify(peers.map(p=>[p.id,p.name]));
   if(key!==options){
     const old=target.value;options=key;
     const prompt=el('option');prompt.value='';prompt.textContent=t('请选择','Choose a visitor');target.replaceChildren(prompt);
     for(const p of peers){
       const opt=el('option'),same=state.peers.filter(peer=>peer.name===p.name).map(peer=>peer.id).sort();
       opt.value=p.id;opt.textContent=p.name+(same.length>1?' #'+(same.indexOf(p.id)+1):'');target.append(opt);
     }
     if(peers.some(p=>p.id===old))target.value=old;
   }
   const pending=current?.state==='pending',accepted=current?.state==='accepted',incoming=current?.to===own;
   const messages={pending:incoming?t('邀请你同行','invited you to pair'):t('等待对方答复','awaiting their reply'),accepted:t('已同意同行','pairing accepted'),declined:t('邀请已拒绝','invitation declined'),cancelled:t('邀请已撤销','invitation cancelled'),expired:t('邀请已过期','invitation expired'),ended:t('同行已结束','pairing ended'),departed:t('一方已离房，同行请求已关闭','member left the room; pairing closed')};
   const text=current?current.otherName+' · '+messages[current.state]:t('目前独行。','Currently walking alone.');
   if(status.textContent!==text)status.textContent=text;
   label.hidden=invite.hidden=pending||accepted;target.disabled=!peers.length;
   const chosen=()=>(pending||accepted)?(incoming?current.from:current.to):target.value;
   const ready=()=>{block.hidden=state.walkBlock!=='ten-minute-v1';block.disabled=!peers.some(p=>p.id===chosen());
     block.onclick=()=>{const id=chosen();if(id)send({type:'walk_block',target:id})};
     const repeat=current?.from===own&&current.to===target.value&&['declined','expired','departed'].includes(current.state);
     invite.disabled=!target.value;
     invite.textContent=repeat?t('再次邀请','Invite again'):t('发出同行邀请','Invite to pair');
   };target.onchange=ready;ready();
   actions.cancel.hidden=!pending||incoming;actions.accept.hidden=actions.decline.hidden=!pending||!incoming;actions.end.hidden=!accepted;
   if(panel.contains(focused)&&(focused.disabled||focused.closest('[hidden]'))){
     // Preserve the reader's place when a server update replaces the focused control.
     // An incoming invitation puts focus on its message so consent remains explicit.
     const next=accepted?actions.end:pending?(incoming?status:actions.cancel):target.disabled?status:target;
     next.focus();
   }
 };
}
