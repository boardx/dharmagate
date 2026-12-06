import {yardAvatarPresets} from '../../apps/web/src/earth/yard-avatar-presets.mjs';
import {huazangRoomLinks} from '../../apps/web/src/earth/huazang-room-entry.mjs';
// Markup for the fixed-room loopback host. The map client owns membership and movement.
import {campusCluesPath} from '../../apps/web/src/earth/campus-clues.mjs';

export function fixedRoomControls(en){
 const t=(zh,english)=>en?english:zh;
 const button=(id,label)=>'<button type="button" id="'+id+'">'+label+'</button>';
 return '<section id="sample" hidden><h2 id="sample-title"></h2><p id="sample-notice"></p><p id="sample-location"></p>'+
  '<p id="sample-state"></p><div id="sample-sources"></div><div class="actions">'+
  button('sample-enter',t('进入山门','Enter gate'))+button('sample-exit',t('回到门外','Exit gate'))+
  button('sample-return',t('返回地图','Return to map'))+'</div><a id="sample-practice" href="#">'+t('个人静坐','Personal practice')+'</a></section>'+
  '<section id="social" hidden><h2>'+t('共修房间','Practice room')+'</h2><label>'+t('显示名','Display name')+' <input id="room-name" maxlength="32"></label>'+
  huazangRoomLinks(en)+'<label data-fixed-avatar-choice>'+t('化身衣色','Avatar colour')+' <select id="avatar-preset">'+
    Object.entries(yardAvatarPresets).map(([id,p])=>'<option value="'+id+'" data-color="#'+p.color.toString(16).padStart(6,'0')+'">'+(en?p.en:p.zh)+'</option>').join('')+'</select></label><div class="actions">'+button('room-join',t('加入房间','Join room'))+
  button('room-leave',t('离开房间','Leave room'))+button('single-player',t('独行','Walk alone'))+'</div>'+
  '<p><a target="_blank" rel="noopener" data-room-board href="'+campusCluesPath+'/room-board?lang='+(en?'en':'zh')+'">'+t('打开同房线索整理台','Open shared room clues')+'</a></p>'+
  '<p id="room-status" role="status"></p><ul id="room-peers"></ul>'+
  '<svg id="room-space" role="group" aria-label="'+t('房间位置，用方向键移动','Room positions. Use the arrow keys to move')+'" tabindex="0" viewBox="0 0 240 240" width="240" height="240"></svg>'+
  '<div class="actions">'+[['north',t('向北','North')],['south',t('向南','South')],['east',t('向东','East')],['west',t('向西','West')]]
   .map(([dir,label])=>'<button type="button" data-move="'+dir+'">'+label+'</button>').join('')+
  button('avatar-wave',t('挥手','Wave'))+'</div><div id="room-voice"></div><div id="shared-practice"></div>'+
  button('room-host',t('取得主持席','Claim host seat'))+button('room-host-mute',t('全员静音','Mute participants'))+
  '</section><div hidden id="my-practice-dashboard"></div><button hidden id="my-practice-open"></button>';
}
