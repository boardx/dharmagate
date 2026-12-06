import {createBuilderHistory,hasUnsavedBuilderLayouts,serializeBuilderLayout} from './builder-history.mjs';
import {installBuilderRoom,signedRoomAlternatives} from './builder-room-client.mjs';
import {createBuilderScene} from './builder-scene.mjs';
import {firstPlacement,footprint,maxPieces,pathsFor,pieces,placementError,readLayout,templates} from './builder-layout.mjs';

const byId=id=>document.getElementById(id);
const templateInput=byId('template'),pieceInput=byId('piece'),xInput=byId('x'),zInput=byId('z'),turnInput=byId('turn');
const coordinates=byId('coordinates'),view=byId('view'),message=byId('message');
const walkButton=byId('walk-mode'),editButton=byId('edit-mode'),apply=byId('apply');
const remove=byId('remove'),cancel=byId('cancel'),inventory=byId('inventory');
const storageKey='dg-earth-yard-v1:'+document.body.dataset.site;
const histories=new Map();
const undo=byId('undo-edit'),redo=byId('redo-edit');
const fragment=new URLSearchParams(location.hash.slice(1));
// Opening an invite for the same site can be a fragment-only navigation.
window.addEventListener('hashchange',()=>{
  const next=new URLSearchParams(location.hash.slice(1));
  if(['invite','yard'].some(key=>JSON.stringify(next.getAll(key))!==JSON.stringify(fragment.getAll(key))))location.reload();
});
const invited=fragment.has('invite');
const isVisit=invited||fragment.has('yard');
let cloudRoom;
let loaded=null,loadNotice='',selected=-1,walking=false;
if(isVisit&&!invited){
  try {loaded=readLayout(atob(fragment.get('yard')));} catch { /* show the invalid-layout notice below */ }
  loadNotice=loaded?'你正在参观一份院落快照。':'此参观链接无效。当前展示默认院落。';
}else if(!isVisit){
  try {
    const raw=localStorage.getItem(storageKey);
    loaded=readLayout(raw);
    if(raw&&!loaded)loadNotice='本机保存的布局格式无法读取。';
  }catch {loadNotice='浏览器存储不可用。你仍可建造并生成参观链接。';}
}
let template=templates.get(loaded?.template)??templates.values().next().value;
let history=createBuilderHistory(loaded?.items??[]),items=history.items,paths=pathsFor(template);
let localCheckpoint=loaded&&!isVisit?{template:loaded.template,data:serializeBuilderLayout(loaded.template,items)}:null;
let cloudCheckpoint=null;
histories.set(template.id,history);

function notify(value){message.textContent=value;}
function option(id,label){return new Option(label,id);}
for(const [id,model] of templates)templateInput.add(option(id,model.title));
for(const [label,ids] of [
  ['建筑',['pavilion','study','meditation','bell']],
  ['家具',['bench','mat','screen','lamp']],
  ['庭院景观',['lotus','tree']],
]){
  const group=document.createElement('optgroup');
  group.label=label;
  for(const id of ids)group.append(option(id,pieces[id].label));
  pieceInput.append(group);
}
pieceInput.value='bench';

let scene;
try {scene=createBuilderScene(view,coordinates,choosePoint);}
catch {view.textContent='此设备无法启动 WebGL。你仍可使用坐标编辑院落。';walkButton.disabled=true;}
const nearButton=byId('view-near'),farButton=byId('view-far'),lighting=byId('lighting');
lighting.disabled=!scene;
function draft() {
  const {valueAsNumber:x}=xInput,{valueAsNumber:z}=zInput;
  if(!Number.isInteger(x)||!Number.isInteger(z))return null;
  return {kind:pieceInput.value,x,z,turn:Number(turnInput.value)};
}
function setDraft(piece){
  pieceInput.value=piece.kind;
  xInput.value=piece.x;zInput.value=piece.z;turnInput.value=piece.turn;
}
function validate(piece){
  if(!piece)return '请输入整数坐标。';
  if(selected<0&&items.length>=maxPieces)return '这个院落已达到 '+maxPieces+' 个构件。';
  return placementError(template,paths,items,piece,selected);
}
function preview(){
  const piece=draft(),error=validate(piece);
  apply.disabled=Boolean(error);
  scene?.preview(piece&&Math.abs(piece.x)<=template.plot[0]&&Math.abs(piece.z)<=template.plot[1]?
    footprint(piece):null,!error);
  return error;
}
function choosePoint(x,z){
  if(isVisit)return;
  xInput.value=x;zInput.value=z;
  notify(preview()||'位置可用。点击'+(selected<0?'「放置」。':'「更新位置」。'));
}
function suggest(){
  const others=items.filter((_,index)=>index!==selected);
  const candidate=firstPlacement(template,paths,others,pieceInput.value);
  if(!candidate){notify('这个构件暂时没有足够的空位。');return;}
  setDraft(candidate);
  preview();
  notify('已选中一个可用位置。');
}
function updateInventory(){
  inventory.replaceChildren();
  if(!items.length){
    const row=document.createElement('li');row.textContent='还没有添加构件。';inventory.append(row);
  }
  items.forEach((item,index)=>{
    const row=document.createElement('li');
    const button=document.createElement('button');
    button.textContent=pieces[item.kind].label+' · X '+item.x+' / Z '+item.z;
    button.setAttribute('aria-pressed',String(selected===index));
    button.addEventListener('click',()=>{
      selected=index;
      setDraft(item);
      redraw();
      notify('可以调整此构件的位置或朝向。');
    });
    row.append(button);inventory.append(row);
  });
}
function redraw(){
  scene?.updateItems(items);
  updateInventory();
  apply.textContent=selected<0?'放置':'更新位置';
  remove.hidden=cancel.hidden=selected<0;
  undo.disabled=!history.canUndo;
  redo.disabled=!history.canRedo;
  preview();
}
function setMode(next){
  walking=next;
  editButton.setAttribute('aria-pressed',String(!walking));
  walkButton.setAttribute('aria-pressed',String(walking));
  byId('movement').hidden=!walking;
  nearButton.disabled=farButton.disabled=!scene||walking;
  byId('tools').hidden=walking||isVisit;
  templateInput.disabled=walking||isVisit;
  byId('hint').textContent=walking?'WASD 移动，方向键转向。拖动视图可环顾。':
    isVisit?'拖动旋转视角，或进入第一人称步行参观。':'点击定位，拖动旋转，或放大检查构件。';
  scene?.setView(walking);
  if(walking)scene.focus();
}
function openTemplate(){
  paths=pathsFor(template);
  templateInput.value=template.id;
  byId('case').textContent=template.era+' · '+template.plot.join(' × ')+' 米';
  setDraft(firstPlacement(template,paths,items,pieceInput.value)??{kind:pieceInput.value,x:0,z:0,turn:0});
  scene?.layout(template,paths);
  redraw();
}
function layoutChanged(){
  items=history.items;
  selected=-1;
  byId('share-row').hidden=true;
  cloudRoom?.syncCloud();
  redraw();
}
function switchTemplate(id,initial=[]){
  template=templates.get(id);
  if(!histories.has(id))histories.set(id,createBuilderHistory(initial));
  history=histories.get(id);
  items=history.items;
  selected=-1;
  byId('share-row').hidden=true;
}
function stepHistory(direction){
  if(walking||isVisit||!history[direction]())return;
  layoutChanged();
  notify(direction==='undo'?'已撤销上一步。':'已重做上一步。');
}
undo.addEventListener('click',()=>stepHistory('undo'));
redo.addEventListener('click',()=>stepHistory('redo'));
document.addEventListener('keydown',event=>{
  if(walking||isVisit||event.defaultPrevented||event.isComposing||event.altKey||(!event.metaKey&&!event.ctrlKey)
    ||event.target instanceof Element&&event.target.closest('input, textarea, select, [contenteditable]'))return;
  const key=event.key.toLowerCase();
  if(key!=='z'&&key!=='y')return;
  event.preventDefault();
  stepHistory(key==='y'||event.shiftKey?'redo':'undo');
});
templateInput.addEventListener('change',()=>{
  switchTemplate(templateInput.value);
  openTemplate();
  cloudRoom?.syncCloud();
  notify('已切换模板。保存到本机会保留当前院落。');
});
for(const input of [pieceInput,xInput,zInput,turnInput])input.addEventListener('input',()=>notify(preview()));
byId('suggest').addEventListener('click',suggest);
apply.addEventListener('click',()=>{
  const piece=draft(),error=validate(piece);
  if(error){notify(error);return;}
  const updating=selected>=0;
  const next=updating?items.with(selected,piece):[...items,piece];
  const changed=history.replace(next);
  layoutChanged();
  notify(!changed?'构件位置和朝向保持原样。':updating?'已更新。保存后可恢复。':'已放置。保存后可恢复。');
});
remove.addEventListener('click',()=>{
  if(selected<0)return;
  history.replace(items.toSpliced(selected,1));
  layoutChanged();
  notify('已删除构件。');
});
cancel.addEventListener('click',()=>{
  selected=-1;
  redraw();
  notify('已退出构件编辑。');
});
const serialize=()=>serializeBuilderLayout(template.id,items);
byId('save').addEventListener('click',()=>{
  try {
    const data=serialize();
    localStorage.setItem(storageKey,data);
    localCheckpoint={template:template.id,data};
    notify('当前院落已保存到这台设备。');
  }catch {notify('本机存储不可用。可以生成参观链接保存这份快照。');}
});
byId('share').addEventListener('click',()=>{
  const url=new URL(location.href);
  const languages=url.searchParams.getAll('lang');
  url.search='';
  const site=document.body.dataset.site;
  if(site)url.searchParams.set('site',site);
  if(languages.length===1&&['en','zh'].includes(languages[0]))url.searchParams.set('lang',languages[0]);
  url.hash=new URLSearchParams({yard:btoa(serialize())}).toString();
  const link=byId('share-link');
  link.value=url.href;
  byId('share-row').hidden=false;
  link.focus();link.select();
  notify('参观链接已选中。复制后即可分享当前院落快照。');
});
editButton.addEventListener('click',()=>setMode(false));
walkButton.addEventListener('click',()=>setMode(true));
byId('reset-view').addEventListener('click',()=>scene?.reset());
nearButton.addEventListener('click',()=>{
  const point=draft();
  scene?.zoomBy(.65,!isVisit&&point&&Math.abs(point.x)<template.plot[0]/2&&Math.abs(point.z)<template.plot[1]/2?footprint(point):null);
});
farButton.addEventListener('click',()=>scene?.zoomBy(1.37));
lighting.addEventListener('click',()=>{
  const evening=lighting.getAttribute('aria-pressed')!=='true';
  lighting.setAttribute('aria-pressed',String(evening));
  lighting.textContent=evening?'恢复日光':'傍晚光线';
  scene?.lighting(evening);
});
for(const button of document.querySelectorAll('[data-move]')){
  const code=button.dataset.move;
  button.addEventListener('pointerdown',event=>{
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    scene?.move(code,true);
  });
  for(const name of ['pointerup','lostpointercapture','pointercancel'])button.addEventListener(name,()=>scene?.move(code,false));
  button.addEventListener('keydown',event=>{
    if(event.code!=='Space'&&event.code!=='Enter')return;
    event.preventDefault();if(!event.repeat&&!event.isComposing)scene?.move(code,true);
  });
  button.addEventListener('keyup',event=>{
    if(event.code!=='Space'&&event.code!=='Enter')return;
    event.preventDefault();scene?.move(code,false);
  });
  button.addEventListener('blur',()=>scene?.move(code,false));
}
window.addEventListener('beforeunload',event=>{
  if(isVisit||!hasUnsavedBuilderLayouts(histories,localCheckpoint,cloudCheckpoint))return;
  event.preventDefault();
  event.returnValue=true;
});
openTemplate();
setMode(false);
if(loadNotice)notify(loadNotice);
if(invited)view.closest('.stage').hidden=true;
cloudRoom=installBuilderRoom({
  resolveRoomAlternatives:signedRoomAlternatives,
  fragment,site:document.body.dataset.site,siteName:document.body.dataset.siteName,siteEnglish:document.body.dataset.siteEnglish,serialize,scene,plot:()=>template.plot,
  meetingTemplate:()=>template,
  enterWalk:()=>{if(scene)setMode(true);},
  cloudSaved(layout){
    cloudCheckpoint={template:layout.template,data:serializeBuilderLayout(layout.template,layout.items)};
  },
  restore(layout){
    const parsed=readLayout(JSON.stringify(layout));
    if(!parsed)return false;
    switchTemplate(parsed.template,parsed.items);
    history.replace(parsed.items);
    items=history.items;
    if(!isVisit)cloudCheckpoint={template:parsed.template,data:serialize()};
    view.closest('.stage').hidden=false;
    openTemplate();
    setMode(false);
    return true;
  },
});
