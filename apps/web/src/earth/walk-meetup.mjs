// Use public schematic paths only; the directory supplies the names of available zones.
export function mountMeetup({root,actions,go,zones,redraw}){
  const element=tag=>document.createElement(tag),panel=element('section'),heading=element('h4'),status=element('p');
  const toward=element('button'),meet=element('button'),refresh=element('button');
  for(const button of [toward,meet,refresh])button.type='button';
  status.setAttribute('role','status');panel.dataset.walkMeetup='';panel.hidden=true;
  panel.append(heading,status,toward,meet,refresh);root.append(panel);
  let published='',here=null,last=null,remote=null,en=false,timer=null;
  const t=(zh,english)=>en?english:zh;
  const name=id=>zones.find(z=>z[0]===id)?.[en?2:1];
  const send=()=>{if(last&&here)actions.publishZone(last,here)};
  refresh.onclick=send;meet.onclick=()=>go('court');
  toward.onclick=()=>{if(remote&&remote!==here)go(here==='court'||remote==='court'?remote:'court')};
  function update(zone,english){
    en=english;
    const pair=actions.pair(),active=zone&&zone!=='gate'&&pair&&!document.hidden&&navigator.onLine!==false;
    if(!active){
      if(last&&pair?.id===last&&published)actions.publishZone(last,null);
      published='';last=remote=here=null;panel.hidden=true;delete panel.dataset.partnerZone;status.textContent='';clearTimeout(timer);timer=null;return null;
    }
    const key=pair.id+'|'+zone;
    last=pair.id;here=zone;
    if(published!==key){published=key;send()}
    panel.hidden=false;heading.textContent=t('同伴与公共会合点','Partner and public meeting point');
    const remaining=pair.remainingMs;
    remote=remaining>0&&['court','hall','tea'].includes(pair.otherZone)?pair.otherZone:null;
    clearTimeout(timer);timer=remote?setTimeout(redraw,Math.min(60001,remaining+1)):null;
    panel.dataset.partnerZone=remote??'';
    const message=remote?pair.otherName+' · '+name(remote):pair.otherName+' · '+t('当前区域未标示，可在前庭会合。','No current zone marker. Meet in the forecourt.');
    if(status.textContent!==message)status.textContent=message;
    const next=here==='court'||remote==='court'?remote:'court';
    toward.hidden=!remote||here===remote;toward.textContent=t('沿公共步道前往','Follow the public path to ')+(name(next)??'');
    meet.textContent=t('到公共会合点：前庭','Meet at the public forecourt');meet.disabled=here==='court';
    refresh.textContent=t('更新我的区域一分钟','Refresh my zone for one minute');
    return remote;
  }
  document.addEventListener('visibilitychange',redraw);window.addEventListener('offline',redraw);window.addEventListener('online',redraw);
  return update;
}
