export function mountCourtyardChat({root,transport}){
  const el=tag=>document.createElement(tag),panel=el('section'),title=el('h4'),hint=el('p'),join=el('button');
  const content=el('div'),rows=el('ul'),form=el('form'),label=el('label'),input=el('input'),post=el('button'),queue=el('div'),status=el('p');
  panel.dataset.courtyardChat='';join.type='button';post.type='submit';input.maxLength=240;input.required=true;input.autocomplete='off';
  form.append(label,post);label.append(input);rows.setAttribute('aria-live','polite');status.setAttribute('role','status');
  content.append(rows,form);panel.append(title,hint,join,content,status,queue);root.append(panel);
  let zone=null,en=false,enabled=false,view=null,roomId=null,reports=[],reportKey='';
  const t=(zh,english)=>en?english:zh;
  function command(type,fields){return transport.send({type,...fields})}
  function button(text,callback){const b=el('button');b.type='button';b.textContent=text;b.onclick=callback;return b}
  function detach(){
    if(enabled&&transport.connected())command('zone_select',{zone:null});
    enabled=false;view=null;input.value='';rows.replaceChildren();status.textContent='';
  }
  function render(){
    const showReports=transport.isHost()&&reports.length>0;
    panel.hidden=!zone&&!showReports;
    for(const part of [hint,join,status])part.hidden=!zone;
    queue.hidden=!showReports;
    const nextKey=showReports?JSON.stringify([en,...reports.map(report=>report.id)]):'';
    if(nextKey!==reportKey){
      reportKey=nextKey;queue.replaceChildren();
      if(showReports)paintReports();
    }
    if(!zone){
      title.textContent=t('待处理的房间举报','Room reports awaiting review');content.hidden=true;return;
    }
    const connected=transport.connected(),supported=transport.supported();
    title.textContent=t(zone==='court'?'前庭文字':'茶庭文字',zone==='court'?'Forecourt chat':'Tea garden chat');
    hint.textContent=t('本人自愿加入后可发言。同区接收，限 240 字、每 3 秒一条。举报片段供主持处理，最长保留 10 分钟。','Opt in to send up to 240 characters every 3 seconds to this zone. Reported excerpts are available to the host for up to 10 minutes.');
    join.textContent=!connected?t('加入房间','Join room'):!supported?t('当前房间尚无区域文字','Zone chat unavailable here'):enabled?t('离开区域文字','Leave zone chat'):t('加入区域文字','Join zone chat');
    join.disabled=connected&&!supported;
    content.hidden=!enabled||!view;post.textContent=t('发送','Send');input.setAttribute('aria-label',t('本区文字','Zone message'));
    input.disabled=post.disabled=!!(view?.muted||view?.quietSelf);
    if(view?.muted)status.textContent=t('你在此房间已被禁言。','You are muted in this room.');
    else if(view?.quietSelf)status.textContent=t('静默模式下可以阅读、屏蔽和举报。','Quiet mode permits reading, blocking and reporting.');
    else if(status.dataset.quiet==='true')status.textContent='';
    status.dataset.quiet=String(!!view?.quietSelf);
  }
  function paintView(data){
    view=data;rows.replaceChildren();
    const blockLabel=data.interactionBlock==='ten-minute-v1'
      ?t('屏蔽十分钟（同行、聊天与语音）','Block for 10 minutes (pairing, chat and voice)')
      :t('屏蔽十分钟','Block for 10 minutes');
    for(const item of data.messages){
      const li=el('li');li.append(document.createTextNode(item.name+' · '+item.text));
      if(item.author!==data.self)li.append(button(blockLabel,()=>command('zone_block',{message:item.id})),button(t('举报此条','Report message'),()=>command('zone_report',{message:item.id})));
      rows.append(li);
    }
    render();
  }
  function paintReports(){
    for(const report of reports){
      const row=el('p');row.append(document.createTextNode(t('举报：','Report: ')+report.name+' · '+report.text));
      for(const [action,zh,eng] of [['dismiss','清理举报','Dismiss report'],['mute','禁言十分钟','Mute for 10 minutes'],['remove','移出十分钟','Remove for 10 minutes']]){
        row.append(button(t(zh,eng),()=>command('zone_resolve',{report:report.id,action})));
      }
      queue.append(row);
    }
  }
  transport.listen(msg=>{
    if(msg.type==='zone_view'&&transport.connected()&&msg.self===transport.identity()){
      reports=transport.isHost()&&msg.isHost?msg.reports:[];
      if(!enabled||msg.zone!==zone)render();
    }
    if(!enabled||!zone||!transport.connected())return;
    if(msg.type==='zone_view'&&msg.zone===zone&&msg.self===transport.identity())paintView(msg);
    if(msg.type==='zone_reported'&&msg.zone===zone)status.textContent=t('举报已交主持处理。','Report submitted to the host.');
    if(msg.type==='error'&&typeof msg.code==='string'&&msg.code.startsWith('zone_')){
      status.textContent=msg.code==='zone_rate'?t('请间隔 3 秒再发送。','Wait 3 seconds between messages.'):t('区域文字操作未完成。','Zone chat action did not complete.');
    }
    if(msg.type==='zone_sent'&&msg.zone===zone&&msg.text===input.value.trim()){input.value='';status.textContent=''}
  });
  join.onclick=()=>{
    if(!transport.connected()){transport.join();return}
    if(!transport.supported())return;
    if(enabled)detach();
    else if(command('zone_select',{zone}))enabled=true;
    render();
  };
  form.onsubmit=event=>{event.preventDefault();if(enabled&&view&&!view.muted&&!view.quietSelf&&input.value.trim())command('zone_write',{zone,text:input.value.trim()})};
  return function update(next,english){
    const id=transport.identity();
    if(id!==roomId||!transport.supported()||!transport.isHost())reports=[];
    if(next!==zone||id!==roomId||!transport.supported())detach();
    zone=next;en=english;roomId=id;render();
  };
}
