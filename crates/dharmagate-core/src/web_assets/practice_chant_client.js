import {mountChantCommunity} from '/practice/chant/community-client.js';
import {CHANT_RULE,createChantSession,createChantStore,recitations,summarize,localDate} from '/practice/chant/model.js';
import {createPracticeCoordinator} from '/practice/coordinator.js';
const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1}).format(n);
let storage;try{storage=localStorage}catch{}
const store=createChantStore({storage,locks:navigator.locks}),coord=createPracticeCoordinator({storage,locks:navigator.locks}),session=createChantSession();
let communityUI=null,sessionRecordable=true;
let view='practice',period=7,selectedDate=localDate(Date.now()),pendingDraft=store.read().state.draft,pendingRecord=null,busy=false,lastCheckpoint=0,writeQueue=Promise.resolve();
const ids=['practice','records','community','insights','me'];
function say(text){$('chant-status').textContent=text}
function fail(error){say(error?.message==='HISTORY_LIMIT'?'本机记录已达5000条，请先导出并保留备份。':'本次操作未完成，请保留本页并导出记录，或稍后重试。')}
function safe(fn){return (...args)=>Promise.resolve().then(()=>fn(...args)).catch(fail)}
function make(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function recordDeleteControls(row,recordId){
 const remove=make('button','删除本机记录'),cancel=make('button','取消删除');remove.type=cancel.type='button';cancel.hidden=true;remove.setAttribute('aria-expanded','false');let confirmed=false,deleting=false;
 cancel.onclick=()=>{if(deleting)return;confirmed=false;cancel.hidden=true;remove.textContent='删除本机记录';remove.setAttribute('aria-expanded','false');remove.focus?.();say('已取消删除；本机记录未改变。')};
 remove.onclick=safe(async()=>{if(deleting)return;if(!confirmed){confirmed=true;remove.textContent='确认删除这条本机记录';remove.setAttribute('aria-expanded','true');cancel.hidden=false;cancel.focus?.();say('仅删除这条本机记录，不影响云端副本；也可以取消。');return}deleting=true;remove.disabled=cancel.disabled=true;try{await store.deleteRecord(recordId);say(store.read().warning||'已删除这条本机记录；不影响云端副本。');refreshRecords();render()}finally{deleting=false;remove.disabled=cancel.disabled=false}});row.append(remove,cancel);
}
function visible(name,push=true){view=ids.includes(name)?name:'practice';for(const id of ids)$('chant-'+id).hidden=id!==view;for(const a of document.querySelectorAll('[data-chant-view]')){if(a.dataset.chantView===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}if(push){const url=new URL(location.href);if(view==='practice')url.searchParams.delete('view');else url.searchParams.set('view',view);history.pushState({view},'',url.pathname+url.search+url.hash)}render();window.scrollTo({top:0,behavior:'instant'});if(communityUI)communityUI.setActive(view==='community')}
function draftWrite(){const draft=sessionRecordable?session.draft():null;writeQueue=writeQueue.catch(()=>{}).then(()=>store.setDraft(draft));return writeQueue}
function refreshRecords(){const {state,warning,durable}=store.read(),s=summarize(state.records,{days:period});$('chant-record-history').checked=state.recordHistory!==false;$('chant-storage-state').textContent=warning||(durable?(document.body.hasAttribute('data-chant-local-only')?'当前浏览器本机保存，可导出。':'当前浏览器本机保存，可导出；登录并上传后，可在其他设备读取云端记录。'):'仅当前页面内存。');$('chant-goal').value=String(state.goalVoices);$('chant-goal-text').textContent=state.goalVoices?`今日安排 ${fmt(state.goalVoices)} 声，对应 ${fmt(state.goalVoices/10)} 次记录。`:'今日不设数量目标，按自己的节奏。';$('chant-contribution').textContent=`累计记录 ${fmt(s.totalGroups)} 次，折算 ${fmt(s.totalGroups*10)} 声。${document.body.hasAttribute('data-chant-local-only')?'保存在当前浏览器。':'同步状态请读取本人云端记录核对。'}`;
 $('chant-record-summary').textContent=`近${period}日：记录 ${fmt(s.rawGroups)} 次，折算 ${fmt(s.voices)} 声；有记录 ${s.observedDays} 天，其余日期暂无记录。`;
 if(!s.dates.includes(selectedDate))selectedDate=s.today;const select=$('chant-date');select.replaceChildren();for(const date of [...s.dates].reverse()){const option=make('option',date);option.value=date;option.selected=date===selectedDate;select.append(option)}
 const days=$('chant-day-list');days.replaceChildren();for(const d of s.daily){const b=make('button',undefined,'day-row');b.type='button';b.setAttribute('aria-pressed',String(selectedDate===d.date));b.setAttribute('aria-label',d.date+' '+(d.observed?`${d.rawGroups}次记录，${d.voices}声佛号`:'暂无记录'));b.append(make('span',d.date.slice(5)),make('span',d.observed?`${fmt(d.rawGroups)}次 / ${fmt(d.voices)}声`:'暂无记录'));b.onclick=()=>{selectedDate=d.date;refreshRecords()};days.append(b)}
 const list=$('chant-history');list.replaceChildren();const rows=state.records.filter(r=>localDate(r.startedAt)===selectedDate).sort((a,b)=>b.startedAt-a.startedAt);if(!rows.length)list.append(make('p','这一天暂无记录；不代表没有念佛。','muted'));for(const r of rows){const row=make('article',undefined,'list-row'),info=make('div');info.append(make('strong',`${fmt(r.rawGroups)}次记录 · ${fmt(recitations(r.rawGroups))}声佛号`),make('p',`${new Date(r.startedAt).toLocaleTimeString('zh-CN')} · ${r.timerEnabled?`Timer ${Math.floor(r.elapsedSeconds/60)}分${r.elapsedSeconds%60}秒`:'未启用Timer'} · ${r.outcome==='completed'?'计时完成':'主动结束'}`));row.append(info,make('span',durable?'已保存在本机':'仅本页内存'));recordDeleteControls(row,r.id);list.append(row)}
 const a=summarize(state.records,{days:7});$('chant-insight-summary').textContent=`近7日已记录 ${fmt(a.rawGroups)} 次，折算 ${fmt(a.voices)} 声；有记录 ${a.observedDays} 天。`;
 $('chant-advice-title').textContent=a.observedDays<3?'先积累记录，慢慢找到自己的节奏':a.observedDays<7?'先看记录是否完整':'保留适合自己的安排';$('chant-advice').textContent=a.observedDays<3?'目前有记录的日期较少，不作趋势判断。可以按方便的时间继续，数量不必增加。':a.observedDays<7?'部分日期暂无记录，可能未使用此工具。请先核对记录，不据此判断念佛减少。':'近7日每天都有本机记录；如果安排舒适，可以保留。不据此判断修学层次，也不要求增长。';$('chant-basis').textContent=`窗口 ${a.dates[0]} 至 ${a.today}；有记录日均 ${a.mean===null?'样本不足':fmt(a.mean)+'声'}。统计依据：完整组数×10，按本机时区 ${Intl.DateTimeFormat().resolvedOptions().timeZone} 的开始日期归档。只含本功能记录。`;
}
function render(){const s=session.snapshot(),state=store.read().state,total=summarize(state.records,{days:7});$('chant-count-label').textContent=s.state==='idle'?'今日折算佛号':'本次折算佛号';$('chant-voices').textContent=fmt(s.state==='idle'?total.todayGroups*10:s.voices);$('chant-groups').textContent=`记录 ${fmt(s.state==='idle'?total.todayGroups:s.rawGroups)} 次 × 10`;
 $('chant-start').hidden=s.state!=='idle';$('chant-start').disabled=busy||!!pendingDraft||!!pendingRecord;$('chant-controls').hidden=s.state==='idle';$('chant-add').disabled=busy||!s.canCount;$('chant-undo').disabled=busy||!['running','paused'].includes(s.state)||s.rawGroups===0;$('chant-pause').hidden=s.state!=='running';$('chant-resume').hidden=s.state!=='paused';$('chant-finish').disabled=busy;$('chant-timer-settings').querySelectorAll('input,select').forEach(e=>e.disabled=s.state!=='idle'||busy||!!pendingDraft);
 const seconds=s.timer?Math.ceil(s.timer.phaseRemainingMs/1000):Number($('chant-minutes').value||20)*60;$('chant-clock').textContent=s.session&&!s.session.timerEnabled?'未启用':String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');$('chant-phase').textContent=s.state==='idle'?'准备好时，开始念佛与计时。':s.state==='paused'?'念佛与Timer已暂停；确认后手动继续。':s.state==='finished'?'Timer已完成，正在保存本次记录。':s.timer?.phase==='preparation'?'准备时间中；正式开始后可记录十声组。':s.session?.timerEnabled?'念佛与Timer进行中；次数只由你的记录增加。':'本次仅计数，不运行Timer。';$('chant-active').hidden=view==='practice'||s.state==='idle';$('chant-active-text').textContent=`本次${s.state==='paused'?'已暂停':'念佛进行中'}：${fmt(s.rawGroups)}次记录，${fmt(s.voices)}声。`;
 $('chant-recovery').hidden=!pendingDraft;if(pendingDraft)$('chant-recovery-text').textContent=`上次记录 ${fmt(pendingDraft.rawGroups)} 次、折算 ${fmt(pendingDraft.rawGroups*10)} 声。${pendingDraft.timerEnabled?'最后确认计时 '+pendingDraft.elapsedSeconds+' 秒。':'当时未启用Timer。'}`;
 $('chant-retry').hidden=!pendingRecord;
}
async function acquire(){if(!await coord.acquireActive()){say('另一个修学页面正在使用Timer或练习；请先结束，再开始念佛。');return false}await coord.refresh();if(coord.read().activeSession){coord.releaseActive();say('现有Timer还有未处理进度，请先到完整Timer恢复或结束该次练习。');return false}return true}
$('chant-start').onclick=safe(async()=>{if(busy||pendingDraft||pendingRecord)return;const minutes=Number($('chant-minutes').value),preparationSeconds=Number($('chant-preparation').value),timerEnabled=$('chant-timer-enabled').checked;if(!Number.isInteger(minutes)||minutes<1||minutes>180){say('请设置1至180分钟的整数时长。');return}busy=true;render();try{if(!await acquire())return;await store.refresh();pendingDraft=store.read().state.draft;if(pendingDraft){coord.releaseActive();say('本机有待恢复的念佛进度，请先恢复或处理。');return}sessionRecordable=store.read().state.recordHistory!==false;session.start({id:crypto.randomUUID(),minutes,preparationSeconds,timerEnabled});await draftWrite();say(timerEnabled?'念佛与现有Timer引擎已同时开始；念满10声再记录1次。':'已开始念佛计数；本次未启用Timer。')}catch(e){if(session.snapshot().state!=='idle'){session.pause()}else coord.releaseActive();throw e}finally{busy=false;refreshRecords();render()}});
$('chant-add').onclick=safe(async()=>{if(busy)return;session.increment();render();await draftWrite();if(store.read().warning)say(store.read().warning)});
$('chant-undo').onclick=safe(async()=>{if(busy)return;session.undo();render();await draftWrite();say('已撤销1次记录，同时回退10声。')});
async function pause(){if(session.snapshot().state!=='running')return;session.pause();render();await draftWrite();say('念佛与Timer已一起暂停。')}
$('chant-pause').onclick=safe(pause);$('chant-resume').onclick=safe(async()=>{if(busy)return;session.resume();await draftWrite();say('念佛与Timer已继续。');render()});
async function finish(){if(busy)return;busy=true;try{if(!pendingRecord)pendingRecord=session.finish();await writeQueue.catch(()=>{});const savedRecordable=sessionRecordable&&store.read().state.recordHistory!==false;if(savedRecordable)await store.save(pendingRecord);else await store.setDraft(null);const saved=pendingRecord;pendingRecord=null;pendingDraft=null;say(!savedRecordable?'本次念佛已结束；你已关闭保存，本次次数和时长未加入本机记录。':`本次结束：${fmt(saved.rawGroups)} 次记录，折算 ${fmt(saved.rawGroups*10)} 声。${store.read().durable?'已保存在本机。':'仅保留在本页内存。'}${store.read().warning||''}`)}finally{busy=false;coord.releaseActive();refreshRecords();render()}}
$('chant-finish').onclick=safe(finish);$('chant-retry').onclick=safe(finish);
async function currentPendingDraft(){const expectedId=pendingDraft?.id;try{await store.refresh();const latest=store.read().state.draft;if(!latest||latest.id!==expectedId){pendingDraft=latest;coord.releaseActive();say('上次进度已在其他页面更新或清除，请重新核对。');return false}pendingDraft=latest;return true}catch(error){coord.releaseActive();throw error}}
$('chant-restore').onclick=safe(async()=>{if(!pendingDraft||busy)return;busy=true;try{if(!await acquire())return;if(!await currentPendingDraft())return;sessionRecordable=store.read().state.recordHistory!==false;session.restore(pendingDraft);pendingDraft=null;await draftWrite();say('已恢复为暂停；点击继续后念佛与Timer一起继续。')}finally{busy=false;render()}});
$('chant-save-draft').onclick=safe(async()=>{if(!pendingDraft||busy)return;busy=true;try{if(!await acquire())return;if(!await currentPendingDraft())return;sessionRecordable=store.read().state.recordHistory!==false;session.restore(pendingDraft);pendingDraft=null;busy=false;await finish()}finally{busy=false;render()}});
$('chant-save-goal').onclick=safe(async()=>{const n=Number($('chant-goal').value);if(!Number.isSafeInteger(n)||n<0||n>1000000000||n%10!==0){say('目标请用10声的整数倍，或填0不设目标。');return}await store.setGoal(n);refreshRecords();say(n?`已设置 ${fmt(n)} 声目标，对应 ${fmt(n/10)} 次记录。`:'已取消数量目标。')});
$('chant-record-history').onchange=safe(async()=>{await store.setHistoryEnabled($('chant-record-history').checked);if(!store.read().state.recordHistory){pendingDraft=null;if(session.snapshot().state!=='idle'||pendingRecord)sessionRecordable=false}refreshRecords();render();say(store.read().warning||(store.read().state.recordHistory?'已开启本机保存；从下一次开始的练习记录。':'已关闭本机保存，新次数、时长和恢复草稿不会留存；既有记录未删除。'))});
$('chant-clear-history').onclick=()=>{$('chant-clear-confirm').hidden=false};$('chant-cancel-clear').onclick=()=>{$('chant-clear-confirm').hidden=true};$('chant-confirm-clear').onclick=safe(async()=>{await store.clearHistory();$('chant-clear-confirm').hidden=true;refreshRecords();render();say(store.read().warning||'已清除本机念佛记录；不影响云端副本。')});
function navigateView(name,push=true){
 visible(name,push);
 document.querySelector('.chant-more')?.removeAttribute('open');
 const panel=$('chant-'+view);
 const heading=$(panel.getAttribute('aria-labelledby'));
 if(heading){heading.tabIndex=-1;heading.focus();}
}
$('chant-return').onclick=()=>navigateView('practice');
for(const a of document.querySelectorAll('[data-chant-view]'))a.onclick=e=>{e.preventDefault();navigateView(a.dataset.chantView)};
window.addEventListener('popstate',()=>navigateView(new URL(location.href).searchParams.get('view'),false));
for(const b of document.querySelectorAll('[data-window]'))b.onclick=()=>{period=Number(b.dataset.window);for(const x of document.querySelectorAll('[data-window]'))x.setAttribute('aria-pressed',String(x===b));refreshRecords()};$('chant-date').onchange=()=>{selectedDate=$('chant-date').value;refreshRecords()};
$('chant-minutes').onchange=render;$('chant-timer-enabled').onchange=render;
$('chant-export').onclick=()=>{const data={format:'dharmagate-chant-ten-v1',exportedAt:new Date().toISOString(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,records:store.read().state.records.map(r=>({...r,recitations:recitations(r.rawGroups)})),pendingRecord:sessionRecordable&&store.read().state.recordHistory!==false?pendingRecord:null,activeDraft:sessionRecordable&&store.read().state.recordHistory!==false?(session.draft()||pendingDraft):null,scope:'本人本机记录；云端同步状态需另行核对；10声记1次'};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=make('a');a.href=url;a.download='dharmagate-chant-ten-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('已导出本人本机念佛记录。')};
document.addEventListener('visibilitychange',()=>{if(document.hidden)void pause().catch(fail)});window.addEventListener('pagehide',()=>{if(session.snapshot().state==='running')session.pause();if(session.snapshot().state==='paused')void draftWrite().catch(()=>{});coord.releaseActive()});
setInterval(()=>{render();const s=session.snapshot();if(s.state==='finished'){void finish().catch(fail);return}if(['running','paused'].includes(s.state)&&Date.now()-lastCheckpoint>5000){lastCheckpoint=Date.now();void draftWrite().catch(fail)}},500);
const pref=coord.read().preferences;if(pref?.minutes)$('chant-minutes').value=String(pref.minutes);if(store.read().warning)say(store.read().warning);refreshRecords();visible(new URL(location.href).searchParams.get('view'),false);

if(!document.body.hasAttribute('data-chant-local-only')){
 communityUI=mountChantCommunity({getRecords:()=>store.read().state.records,onView:name=>visible(name,false)});
 communityUI.setActive(view==='community');
}

// Full-viewport layout is immediate; browser fullscreen remains an explicit gesture.
const chantSettings=$('chant-settings'),chantSettingsOpener=$('chant-open-settings');
function closeChantSettings(){chantSettings.hidden=true;chantSettingsOpener.setAttribute('aria-expanded','false');chantSettingsOpener.focus()}
chantSettingsOpener.onclick=()=>{visible('practice');document.querySelector('.chant-more')?.removeAttribute('open');chantSettings.hidden=false;chantSettingsOpener.setAttribute('aria-expanded','true');$('chant-close-settings').focus()};
$('chant-close-settings').onclick=closeChantSettings;
const stillChoice=$('chant-reduce-motion');
try{stillChoice.checked=localStorage.getItem('dg-chant-still')==='1'}catch{}
document.body.toggleAttribute('data-chant-still',stillChoice.checked);
stillChoice.onchange=()=>{document.body.toggleAttribute('data-chant-still',stillChoice.checked);try{localStorage.setItem('dg-chant-still',stillChoice.checked?'1':'0')}catch{}};
const portrait=document.querySelector('.chant-buddha img');
if(portrait){const hideFailed=()=>{portrait.closest('figure').hidden=true};portrait.addEventListener('error',hideFailed);if(portrait.complete&&!portrait.naturalWidth)hideFailed();}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!chantSettings.hidden)closeChantSettings()});
$('chant-fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else say('当前浏览器不支持隐藏地址栏；已使用铺满页面的念佛界面。')}catch{say('未进入浏览器全屏，仍可在当前页面念佛。')}};

document.addEventListener('keydown',e=>{if(e.key!=='Tab'||chantSettings.hidden)return;const fields=[...chantSettings.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled)')].filter(el=>el.getClientRects().length);const first=fields[0],last=fields.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}});
