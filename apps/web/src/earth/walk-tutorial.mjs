export function walkTutorial(tr,cue=''){
  return `<div id="walk-tutorial" hidden>${cue?'<p id="walk-landmark">'+cue+'</p>':''}
<p id="walk-step" aria-live="polite"></p><button id="walk-skip" type="button">${tr('跳过提示','Skip tips')}</button></div>
<button id="walk-help" type="button" aria-controls="walk-tutorial" aria-expanded="false">${tr('移动帮助','Movement help')}</button>
<label>${tr('鼠标拖动灵敏度','Mouse drag sensitivity')}
<select id="walk-sensitivity"><option value=".003">${tr('低','Low')}</option><option value=".006" selected>${tr('标准','Standard')}</option><option value=".009">${tr('高','High')}</option></select></label>
<label><input id="walk-camera-motion" type="checkbox"> ${tr('步行时轻微镜头起伏','Gentle camera movement while walking')}</label>
<span id="walk-motion-preference" hidden>${tr('系统已启用减少动态效果。','Reduced motion is on in your system settings.')}</span>`;
}

export function walkTouchPads(tr){
  return `<div id="walk-touch"><div id="touch-walk">${tr('拖动行走','Drag to move')}</div><div id="touch-look">${tr('拖动转头或抬头','Drag to look around')}</div></div>`;
}
export const walkTouchStyle=`#walk-touch{display:none}
@media(any-pointer:coarse){
#campus-canvas:not([hidden])+#walk-touch,.walk-stage:has(>#campus-canvas:not([hidden]))+#walk-touch{display:flex;justify-content:space-between;gap:1rem;margin:.3rem 0}
#walk-touch>div{display:grid;place-items:center;text-align:center;width:min(44%,11rem);min-height:clamp(3.5rem,13vh,4.5rem);padding:.3rem;border:1px solid #829882;border-radius:.6rem;touch-action:none;user-select:none;background:#e5ebdf;color:#243c30}
#walk-touch>div[data-held]{background:#cfdec7;border-color:#49694d}
}`;
