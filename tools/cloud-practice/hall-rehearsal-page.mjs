import {programPath} from '../../apps/web/src/earth/quiet-hall-program.mjs';

export const rehearsalPath='/development/quiet-hall/rehearsal';
export function rehearsalPage(request){
 const en=new URL(request.url).searchParams.get('lang')==='en',lang=en?'en':'zh',t=(zh,english)=>en?english:zh;
 const entry='/preview/globe?site=DG-01&amp;point=huazang&amp;scene=gate&amp;stop=outside&amp;room=huazang-preview&amp;lang='+lang;
 const title=t('金顶静殿 · 主持彩排手册','Golden Summit quiet hall · rehearsal handbook');
 const steps=[
  [t('开场前','Before opening'),t('主持与参与者分别在独立浏览器会话打开活动链接。先查阅活动稿与出处卡。材料无法读取时，跳过相应活动；主持稿不可用时停止带领。','Open the activity link in separate host and participant browser sessions. Read the activity scripts and source cards. Skip unavailable activities and stop leading if the host script is unavailable.')],
  [t('山门集合','Meet at the gate'),t('在山门选择远看或靠近，再主动进入。想安静停留的访客可选择静态模式。穿门后各自决定是否加入共修房间。','View or approach the gate, then enter by choice. Static mode is available. After crossing, each visitor decides whether to join the room.')],
  [t('确认席位','Confirm roles'),t('主持使用已获本地开发授权的会话加入房间，点击取得主持席位。请参与者查看自己的身份和静音状态。满房时可留在单人步道。','Join from the authorized local host session and claim the host seat. Ask participants to check their role and muted state. Anyone arriving at a full room may stay on the solo walk.')],
  [t('静殿活动','In the quiet hall'),t('从前庭进入静殿，邀访客自选观礼、合掌或个人静坐。主持核对共同计时时长后开始，演练一次暂停与继续。参与者可随时返回前庭。','Go from the forecourt to the quiet hall. Invite guests to observe, join their palms, or sit privately. Confirm the group duration, start, and rehearse one pause and resume. Participants may leave for the forecourt at any time.')],
  [t('中断与收场','Interruptions and close'),t('掉线的参与者可重新加入，核对当前计时。主持离开时共同计时暂停。收场先结束共同计时，再请访客各自离房、退回山门和地图。','Participants who disconnect may rejoin and check the current timer. When the host leaves, the shared timer pauses. End the timer before inviting guests to leave the room and return through the gate to the map.')]
 ];
 const nonce=crypto.randomUUID().replaceAll('-','');
 const html='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style nonce="'+nonce+'">body{max-width:42rem;margin:2rem auto;padding:0 1rem;font:1rem/1.65 system-ui;color:#253a31;background:#f5f2ea}a{color:#27533e}li{margin:1.2rem 0}h2{font-size:1.2rem}nav{display:flex;gap:1rem;flex-wrap:wrap}</style><main><h1>'+title+'</h1><p>'+t('本机双端开发彩排。金顶固定房共四席，参与者链接本身不授予主持权限。','Local two-client development rehearsal. The fixed room has four seats. The activity link carries no host grant.')+'</p><nav><a id="rehearsal-entry" href="'+entry+'">'+t('打开活动入口','Open activity link')+'</a><a href="'+programPath+'/host?lang='+lang+'">'+t('查阅主持稿与出处','Read the host script and source card')+'</a><a href="?lang='+(en?'zh':'en')+'">'+(en?'中文':'English')+'</a></nav><ol>'+steps.map(([head,body])=>'<li><h2>'+head+'</h2><p>'+body+'</p></li>').join('')+'</ol></main></html>';
 return new Response(request.method==='HEAD'?null:html,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'nonce-"+nonce+"'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
}
