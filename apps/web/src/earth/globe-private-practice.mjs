import {createMeditationTimer,minutesValue} from '../practice/timer.mjs';

function practicePanel(timerFactory,validateMinutes){
 return function mountGlobePractice({root,onPhase=()=>{},onParticipation=()=>{}}){
 const en=new URL(location.href).searchParams.get('lang')==='en';
 const t=(zh,english)=>en?english:zh;
 const timer=timerFactory();
 const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
 const panel=make('section'),heading=make('h3',t('个人静坐','Private practice'));
 const minutes=make('input'),duration=make('label',t('时长（分钟） ','Duration (minutes) '));
 minutes.type='number';minutes.min='1';minutes.max='180';minutes.step='1';minutes.value='10';duration.append(minutes);
 const guide=make('input'),guideLabel=make('label');guide.type='checkbox';
 guideLabel.append(guide,document.createTextNode(t(' 显示文字引导',' Show written guidance')));
 const hint=make('p'),status=make('p'),output=make('output');
 status.setAttribute('role','status');output.setAttribute('aria-live','off');
 const controls=make('div'),start=make('button'),pause=make('button'),end=make('button',t('结束本次静坐','End practice'));
 for(const button of [start,pause,end]){button.type='button';controls.append(button)}
 const note=make('textarea'),noteLabel=make('label',t('仅此标签页的私人笔记 ','Private note for this tab '));
 note.autocomplete='off';note.maxLength=4000;note.spellcheck=false;note.rows=3;noteLabel.append(note);
 const clear=make('button',t('清除笔记','Clear note'));clear.type='button';clear.onclick=()=>{note.value='';note.focus()};
 panel.append(heading,duration,guideLabel,hint,status,output,controls,noteLabel,clear);
 root.replaceChildren(panel);root.hidden=false;
 let interval=null,joined=false,roomPhase='idle',reported=null,disposed=false;
 function state(){return timer.snapshot()}
 function report(local){
  const combined=['running','paused'].includes(local)?local:joined&&['running','paused'].includes(roomPhase)?roomPhase:local;
  if(reported!==combined){reported=combined;onPhase(combined)}
 }
 function render(){
  if(disposed)return;
  const s=state(),running=s.state==='running',paused=s.state==='paused',active=running||paused;
  output.value=Math.floor(Math.ceil(s.remainingMs/1000)/60)+':'+String(Math.ceil(s.remainingMs/1000)%60).padStart(2,'0');
  const phases={idle:t('准备静坐','Ready'),running:t('静坐中','In practice'),paused:s.clockUncertain?t('设备时钟已变化，请核对后继续。','Device clock changed. Check the timer before resuming.'):t('已暂停','Paused'),finished:t('本次静坐已完成','Practice complete')};
  if(status.textContent!==phases[s.state])status.textContent=phases[s.state];
  minutes.disabled=active;start.disabled=active;start.textContent=t('开始个人静坐','Start private practice');
  pause.disabled=!active;pause.textContent=paused?t('继续个人静坐','Resume private practice'):t('暂停个人静坐','Pause private practice');
  end.disabled=!active;hint.hidden=!guide.checked;
  hint.textContent=active?t('让呼吸保持自然，觉察此刻的身体。','Let your breath settle naturally and notice your body.'):t('选择舒适的姿势，自然呼吸即可。','Choose a comfortable posture and breathe naturally.');
  if(running&&!interval)interval=setInterval(render,250);
  if(!running&&interval){clearInterval(interval);interval=null}
  report(s.state);
 }
 function configure(){timer.configure({minutes:validateMinutes(minutes.value),preparationSeconds:0})}
 start.onclick=()=>{if(!minutes.reportValidity()||!minutes.value)return;configure();timer.start();onParticipation();render()};
 minutes.onchange=()=>{if(minutes.validity.valid&&minutes.value&&!minutes.disabled){configure();render()}};
 pause.onclick=()=>{if(state().state==='paused')timer.resume();else timer.pause();render()};
 end.onclick=()=>{timer.finish();render()};
 guide.onchange=render;
 function resetPrivate(){timer.finish();note.value='';guide.checked=false;minutes.value='10';configure();render()}
 window.addEventListener('dg:session-changed',resetPrivate);
 configure();render();
 return {
  snapshot(){return {...state(),personalPhase:state().state,state:reported}},
  resetPersonal:resetPrivate,
  setRoomContext(value){joined=Boolean(value?.joined);if(!joined)roomPhase='idle';report(state().state)},
  applyRoomState(value){roomPhase=value?.phase??'idle';report(state().state)},
  dispose(){disposed=true;clearInterval(interval);interval=null;note.value='';timer.finish();window.removeEventListener('dg:session-changed',resetPrivate);panel.remove()},
 };
}
}
export const mountGlobePractice=practicePanel(createMeditationTimer,minutesValue);
export const globePrivatePracticeSource="import {createMeditationTimer,minutesValue} from '/practice/timer-model.js';\nexport const mountGlobePractice=("+practicePanel.toString()+')(createMeditationTimer,minutesValue);';
