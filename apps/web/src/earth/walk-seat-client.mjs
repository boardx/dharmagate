export function mountWalkSeats(points,site,controls,lang,pose,change){
  if(!points||!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return null;
  const group=document.createElement('fieldset'),heading=document.createElement('legend');
  const pick=document.createElement('select'),act=document.createElement('button'),hint=document.createElement('span');
  const t=(zh,en)=>lang?en:zh;
  heading.textContent=t('步道静坐','Sit along the walk');pick.setAttribute('aria-label',t('静坐点','Sitting point'));
  act.type='button';act.id='walk-seat-action';hint.role='status';
  group.append(heading,pick,act,hint);controls.append(group);
  for(const p of points)pick.add(new Option(p.name[lang],p.id));
  const endpoint='/monastery/earth/walk-seats/'+site;
  let owner,occupied=[],mine='',pending='',timer=0,version=0,online=false,poll=null;
  function render(){
    const p=points.find(p=>p.id===pick.value),{x,z}=pose(),distance=Math.hypot(x,z-p.z);
    const busy=occupied.includes(p.id),alternate=points.find(q=>!occupied.includes(q.id));
    act.textContent=mine?t('起身','Stand up'):t('坐下','Sit down');
    pick.disabled=Boolean(mine||pending);
    act.disabled=Boolean(pending)||(!mine&&(!online||distance>.85||busy));
    const message=mine?t('正在静坐','Seated'):!online?t('共坐状态暂不可用','Seat status unavailable'):busy?
      (alternate?t('此处已有人，可选择 ','Occupied. Try ')+alternate.name[lang]:t('两处均有人，可沿路步行或稍候。','Both cushions are occupied. Continue walking or wait.')):
      distance>.85?t('沿入口步道前往，距离 ','Follow the entrance path. Distance ')+distance.toFixed(1)+' m':t('已到静坐点','At the cushion');
    if(hint.textContent!==message)hint.textContent=message;
    group.dataset.posture=mine?'seated':'standing';
  }
  async function request(action,id,keepalive=false,token=owner,signal){
    const {x,z}=pose();
    const init=action?{method:'POST',keepalive,headers:{'x-walk-action':action,'x-walk-seat':id,'x-walk-owner':token,'x-walk-x':String(x),'x-walk-z':String(z)}}:{};
    const response=await fetch(endpoint,{...init,signal,cache:'no-store',credentials:'omit',redirect:'error'});
    const result=await response.json();
    if(!Array.isArray(result.occupied))throw Error('seat room unavailable');
    return {ok:response.ok,occupied:result.occupied};
  }
  function update(list){
    const changed=occupied.join()!==list.join();
    occupied=list;render();if(changed)change(false);
  }
  async function refresh(){
    if(poll||pending||controls.hidden||document.hidden)return;
    const rev=version,controller=new AbortController();poll=controller;
    try{
      const result=await request(mine?'renew':null,mine,false,owner,controller.signal);
      if(rev!==version)return;
      online=true;
      if(mine&&!result.ok){mine='';change(true);}
      update(result.occupied);
    }catch{
      if(rev!==version)return;
      online=false;
      if(mine){mine='';change(true);}
      update([]);
    }
    finally{if(poll===controller)poll=null;}
  }
  function close(){
    const id=mine||pending;
    ++version;poll?.abort();poll=null;clearInterval(timer);timer=0;occupied=[];mine='';pending='';online=false;
    if(id)request('stand',id,true).catch(()=>{});
    render();
  }
  act.addEventListener('click',async()=>{
    if(act.disabled)return;
    const id=mine||pick.value,action=mine?'stand':'sit',rev=++version,token=owner;
    pending=id;render();change(true);
    try{
      const result=await request(action,id,false,token);
      if(rev!==version){if(action==='sit'&&result.ok)request('stand',id,true,token).catch(()=>{});return;}
      mine=result.ok&&action==='sit'?id:'';online=true;update(result.occupied);
    }catch{if(rev===version)online=false;}
    finally{if(rev===version){pending='';render();change(true);}}
  });
  pick.addEventListener('change',render);
  return {mine:()=>mine,busy:()=>Boolean(mine||pending),occupied:()=>occupied,close,
    frame(){
      if(!timer&&!controls.hidden){owner=crypto.randomUUID();timer=setInterval(refresh,2200);refresh();}
      render();
    }};
}
