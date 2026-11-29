const limit=40;

export function createBuilderHistory(initial){
  let items=initial;
  const past=[],future=[];
  return {
    get items(){return items;},
    get canUndo(){return past.length>0;},
    get canRedo(){return future.length>0;},
    replace(next){
      if(JSON.stringify(items)===JSON.stringify(next))return false;
      past.push(items);
      if(past.length>limit)past.shift();
      items=next;
      future.length=0;
      return true;
    },
    undo(){
      if(!past.length)return false;
      future.push(items);
      items=past.pop();
      return true;
    },
    redo(){
      if(!future.length)return false;
      past.push(items);
      items=future.pop();
      return true;
    },
  };
}

export const serializeBuilderLayout=(template,items)=>JSON.stringify({version:1,template,items});

export function hasUnsavedBuilderLayouts(histories,local,cloud){
  for(const [id,history] of histories){
    const layout=serializeBuilderLayout(id,history.items);
    if(layout===local?.data||layout===cloud?.data)continue;
    if(history.items.length||local?.template===id||cloud?.template===id)return true;
  }
  return false;
}
