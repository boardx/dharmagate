// Far silhouettes and collision remain resident in the walking model. Fetch the
// detailed surface assignments only while approaching that part of the campus.
export function streamCampusDetails(canvas,repaint){
  const records=new Map(),failures=new Map(),nearRegions=new Set();
  const panel=document.getElementById('campus-stream-state');
  const status=panel.querySelector('[role="status"]'),retry=panel.querySelector('button');
  const en=document.documentElement.lang==='en';
  function update(){
    const broken=[...failures.keys()],pending=[...records.values()].some(r=>r.controller);
    panel.hidden=!broken.length&&!pending;
    retry.hidden=!broken.length;
    const names=broken.map(id=>id==='m9'?'M9':en?'Temple 3':'三号大塔').join(' · ');
    const message=broken.length?(en?'Detail unavailable: ':'片区细节暂不可用：')+names+
      (en?'. You can continue walking.':'。可继续步行。'):(pending?(en?'Loading nearby building detail…':'正在载入附近建物细节…'):'');
    if(status.textContent!==message)status.textContent=message;
  }
  function drop(id){
    const record=records.get(id);
    if(record?.controller)record.controller.abort();
    if(record?.timer)clearTimeout(record.timer);
    records.delete(id);failures.delete(id);
  }
  function failed(id,detail){
    drop(id);failures.set(id,detail);update();
  }
  function select(chunk,wanted){
    const id=chunk.id;
    if(wanted!=='near'){
      nearRegions.delete(id);
      if(records.has(id)||failures.get(id)==='near'){drop(id);update();}
      if(wanted==='off'&&failures.has(id)){drop(id);update();}
      return wanted;
    }
    nearRegions.add(id);
    if(failures.has(id))return 'far';
    let record=records.get(id);
    if(!record){
      const controller=new AbortController();
      record={controller};records.set(id,record);
      record.timer=setTimeout(()=>controller.abort(),12000);
      update();
      const url=new URL('detail/'+id+'.json',document.getElementById('walk-geometry').src);
      fetch(url,{signal:controller.signal,credentials:'same-origin'}).then(async response=>{
        if(!response.ok)throw Error('asset');
        const data=await response.json();
        if(data.id!==id||!Array.isArray(data.surfaces)||data.surfaces.length!==chunk.near.length)throw Error('asset');
        const parts=chunk.near.map((b,i)=>{
          const [color,material]=data.surfaces[i];
          if(!Array.isArray(color)||color.length!==3||!color.every(c=>Number.isFinite(c)&&c>=0&&c<=1)||
            ![null,'brick','wood','stone'].includes(material))throw Error('surface');
          return {...b,color,material};
        });
        if(records.get(id)!==record)return;
        clearTimeout(record.timer);record.timer=0;record.controller=null;record.parts=parts;
        update();repaint();
      }).catch(()=>{
        if(records.get(id)!==record)return;
        failed(id,'near');repaint();
      });
    }
    return record.parts?'near':'far';
  }
  retry.onclick=()=>{for(const id of [...failures.keys()])drop(id);update();repaint();canvas.focus({preventScroll:true});};
  // A pending request and its retry prompt both belong to the near region, even while the far mesh is drawn.
  function previous(id,rendered){
    return nearRegions.has(id)?'near':rendered;
  }
  return {select,previous,failed,blocked:(id,detail)=>failures.get(id)===detail,parts:id=>records.get(id)?.parts,
    reset(){for(const id of [...records.keys()])drop(id);failures.clear();nearRegions.clear();update();}};
}
