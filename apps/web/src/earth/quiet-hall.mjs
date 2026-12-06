// Host activity choices for this original schematic, without depicting a site-specific rite.
export function mountQuietHall({anchor,roomState,joinedPalms,palmsConfirmed,sendPalms,openSit,endSit,leaveHall}){
  const el=tag=>document.createElement(tag),panel=el('section'),title=el('h4'),intro=el('p'),actions=el('div');
  const observe=el('button'),palms=el('button'),sit=el('button'),exit=el('button'),status=el('p');
  const program=el('a'),sources=el('details'),summary=el('summary'),credit=el('p'),guide=el('a'),peers=el('p');peers.setAttribute('aria-live','polite');peers.dataset.hallObservers='';
  for(const b of [observe,palms,sit,exit]){b.type='button';actions.append(b)}
  sources.append(summary,credit,guide);for(const link of [guide,program]){link.target='_blank';link.rel='noopener'}status.setAttribute('role','status');panel.dataset.quietHall='';
  panel.append(title,intro,actions,status,peers,sources,program);anchor.append(panel);
  let active=false,en=false,choice='observe',shared=false,lookup;
  program.hidden=true;
  function hideProgram(){
    lookup?.abort();lookup=null;
    if(document.activeElement===program)observe.focus();
    program.hidden=true;
  }
  function checkProgram(){
    hideProgram();
    if(!active||!navigator.onLine)return;
    const request=new AbortController();lookup=request;
    fetch(program.href,{method:'HEAD',credentials:'omit',cache:'no-store',signal:request.signal})
      .then(result=>{if(lookup===request)program.hidden=!result.ok||result.headers.get('x-dg-hall-materials')!=='v1'})
      .catch(()=>{});
  }
  const t=(zh,english)=>en?english:zh;
  function drop(){
    if(shared)sendPalms(false);
    shared=false;if(choice==='sit')endSit();choice='observe';
  }
  function paint(){
    panel.hidden=!active;if(!active)return;
    title.textContent=t('静殿 · 自愿参与','Quiet hall · optional activities');
    intro.textContent=t('可安静观礼、合掌或静坐，随时退出。加入支持手势的房间后，主动合掌才对同房访客可见。','Observe, join your palms, or sit. Leave at any time. In a gesture-enabled room, choosing joined palms shares the gesture with other members.');
    observe.textContent=t('安静观礼','Observe quietly');palms.textContent=t('合掌','Join palms');sit.textContent=t('个人静坐','Private sitting');exit.textContent=t('退出静殿到前庭','Leave for the forecourt');
    for(const [button,name] of [[observe,'observe'],[palms,'palms'],[sit,'sit']])button.setAttribute('aria-pressed',String(choice===name));
    let feedback;
    if(choice==='observe')feedback=t('正在安静观礼。','Observing quietly.');
    else if(choice==='sit')feedback=t('个人计时由你主动开始。','Start the personal timer when ready.');
    else if(shared&&palmsConfirmed?.())feedback=t('房间已确认合掌。允许与你互动的同房访客可见。','The room confirmed your joined palms. Visitors who can interact with you can see the gesture.');
    else if(shared)feedback=t('合掌已向当前房间提交。','Joined palms sent to this room.');
    else feedback=t('正在合掌，仅本机可见。','Palms joined on this browser.');
    if(status.textContent!==feedback)status.textContent=feedback;
    const names=joinedPalms();
    const message=names.length?t('当前房间合掌：','Palms joined in this room: ')+names.join('、'):'';
    if(peers.textContent!==message)peers.textContent=message;
    peers.hidden=!message;
    program.textContent=t('查阅活动稿与逐项出处（新窗口）','Read the activity scripts and source cards (new window)');
    program.href='/preview/globe/quiet-hall/program?lang='+(en?'en':'zh');
    summary.textContent=t('出处与场景说明','Sources and scene credits');
    credit.textContent=t('静殿与自愿活动是法门原创的数字示意。华藏寺地名背景见下列导览，场景未获现场仪轨审定。','The hall and optional activities are original digital illustrations. The guide gives background on the place name. Site-specific ritual review is pending.');
    guide.textContent=t('金顶华藏寺文字导览与来源（新窗口）','Huazang place guide and sources (new window)');guide.href='/monastery/earth/sites/DG-01/guide/huazang?lang='+(en?'en':'zh')+'&view=text#guide-sources';
  }
  observe.onclick=()=>{drop();paint()};
  palms.onclick=()=>{const repeat=choice==='palms';drop();if(!repeat){choice='palms';if(roomState())shared=sendPalms(true)}paint()};
  sit.onclick=()=>{if(choice!=='sit'){drop();choice='sit'}paint();openSit(sit)};
  exit.onclick=()=>{drop();leaveHall()};
  function update(show,english){
    if(!show&&active){drop();sources.open=false}
    if(shared&&!roomState())shared=false;
    const changed=show&&(!active||en!==english);
    if(show&&!active){
      window.addEventListener('offline',hideProgram);
      window.addEventListener('online',checkProgram);
    }else if(!show&&active){
      window.removeEventListener('offline',hideProgram);
      window.removeEventListener('online',checkProgram);
      hideProgram();
    }
    active=show;en=english;paint();
    if(changed)checkProgram();
  }
  return update;
}
