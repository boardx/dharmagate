import {renderM9Event} from '../earth/m9-event-browser.mjs';
import {m9PilotProgram,eventDuration,eventGuestLimit} from './event-programs.mjs';
import {validSessionNeed, sessionNeedField, sessionNeedCounts, sessionNeedReport, validExperiment, experimentControls} from './event-session-feedback.mjs';
import {heldEventEnd,followUpWindow,followUpControls,followUpCalendar} from './event-follow-up.mjs';
import {eventProgram,collectionHtml,archived,eventMeasurement,reportHtml,returnReasonForm,returnReasonCounts,validReturnReason} from './event-collection.mjs';
import {calendar,eventAdmin,eventLoginReturn} from './event-paths.mjs';
import {operationsForm} from './form-body.mjs';
import {fail,safeId,OperationsFault} from './model.mjs';
import {fixedPracticeRoom} from '../earth/fixed-practice-room.mjs';

const category='hosted-event',hour=3600000;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validTitle=s=>typeof s==='string'&&s.trim()&&s.length<=100&&!/[\x00-\x1f\x7f]/.test(s);
function rehearsalHandbook(t,eventPage){
  const steps=[
    t('把本场活动详情链接交给访客。请访客登录自己的账户并预约一席。','Share this event’s participant page. Ask each guest to sign in and reserve a seat.'),
    t('在预定时段点击开始活动，然后打开访客页，从本场链接进入同游房间。','At the scheduled time, start the event, open the participant page, and use its link to enter the shared room.'),
    t('主持取得主持席位。确认同场访客已到齐，再核对时长，演练共同开始、暂停及继续。','Claim the host seat. Check that your guests are present, agree on the duration, then rehearse starting, pausing, and resuming together.'),
    t('断线后从同一场详情页重新入房。可在新标签查阅资料，同时保留房间。','Rejoin through the same event page after a disconnect. Open sources in another tab to keep the room active.'),
    t('先结束共修计时并离房。回到本场活动详情，选择“返回本场主持页”，再结束活动。访客可从原详情页打开会后合集。','End the shared timer and leave the room. On the event details, choose “Return to this event’s host page” and finish the event. Guests can return to the original event page to open its collection.')
  ];
  return '<details data-event-handbook><summary>'+t('本场主持彩排手册','Event rehearsal handbook')+'</summary><ol>'+
    steps.map(step=>'<li>'+step+'</li>').join('')+'</ol><a data-event-permalink href="'+eventPage+'">'+
    t('本场活动详情链接','Participant link for this event')+'</a></details>';
}
const statuses={scheduled:['可预约','Taking reservations'],live:['进行中','Live'],ended:['已完结','Finished'],cancelled:['已取消','Cancelled']};
const live=(row,now)=>row.status==='live'&&row.start<=now&&now<row.start+eventDuration(row);
const displayState=(row,now)=>['live','scheduled'].includes(row.status)&&now>=row.start+eventDuration(row)?'ended':row.status;
// Original records predate reservation revisions and retain their seats until explicitly cancelled.
const reservationRevision=(event,subject)=>event.reservationVersions?.find(seat=>seat.subject===subject)?.revision??0;
// Supported original time zones have fixed offsets throughout the scheduling window.
const eventZoneHours=new Map([['UTC',0],['Asia/Shanghai',8],['Asia/Tokyo',9]]);
function eventTime(row,lang){
  const zone=row.timeZone||'UTC';
  const utc=new Date(row.start).toISOString();
  if(zone==='UTC')return utc+' UTC';
  return new Intl.DateTimeFormat(lang,{timeZone:zone,dateStyle:'medium',timeStyle:'short'}).format(row.start)+' ('+zone+') · '+utc;
}
const canReserve=(row,subject)=>row.program!==m9PilotProgram||row.invitedSubjects?.includes(subject);
const canReadM9Archive=(row,actor)=>actor&&(actor.subject===row.owner||
  row.guests.includes(actor.subject)&&canReserve(row,actor.subject));
const m9ReplyLimit=350;
const m9CampusLink=lang=>'/monastery/earth/sites/DG-28/campus?destination=m9&amp;lang='+lang+'#stop-m9-court';
function releaseReservation(row,subject){
  if(row.reservationVersions)row.reservationVersions=row.reservationVersions.filter(seat=>seat.subject!==subject);
  row.guests=row.guests.filter(guest=>guest!==subject);
}
const idFor=start=>'event-'+String(start/1000);
function eventSignInLink(path,lang,label){
  const target=eventLoginReturn(path+'?lang='+lang,lang);
  return target?'<a href="/'+lang+'/login?returnTo='+encodeURIComponent(target)+'">'+label+'</a>':null;
}

export function createHostedEvents({store,principal,digest,clock,origin,headers,sameActor,eventLoginReturnEnabled,m9PilotEnabled,m9RoomAvailable}){
  async function admit(request,id,env,ctx,m9,requireOrigin=true){
    if(new URL(request.url).origin!==origin||(requireOrigin&&request.headers.get('origin')!==origin)||!/^event-\d{10}$/.test(id))fail(400,'INVALID_EVENT');
    const actor=await principal(request,'events.attend',id,env,ctx),row=await store.get(id);
    if(row?.category!==category||!live(row,clock())||(row.program===m9PilotProgram)!==m9)fail(403,'NO_EVENT_SEAT');
    if(m9&&!m9PilotEnabled)fail(403,'NO_EVENT_SEAT');
    const mayHost=row.owner===actor.subject;
    if(!mayHost&&(!row.guests.includes(actor.subject)||!canReserve(row,actor.subject)))fail(403,'NO_EVENT_SEAT');
    if(mayHost){
      const host=await principal(request,'events.host',id,env,ctx);
      if(host.scope!=='all'||actor.subject!==host.subject||actor.sessionRevision!==host.sessionRevision)fail(403,'HOST_GRANT_REQUIRED');
    }
    return {subject:actor.subject,sessionRevision:actor.sessionRevision,reservationRevision:reservationRevision(row,actor.subject),mayHost,...(m9?{capacity:eventGuestLimit(row)+1,expiresAt:row.start+eventDuration(row)}:{})};
  }
  async function handle(request,env,ctx){
    const u=new URL(request.url),admin=u.pathname===eventAdmin,id=admin?u.searchParams.get('id'):u.pathname===calendar?null:u.pathname.slice(calendar.length+1);
    const lang=u.searchParams.get('lang')||'zh',page=u.searchParams.get('page')||'0',en=lang==='en',t=(zh,english)=>en?english:zh;
    if(u.origin!==origin||!['zh','en'].includes(lang)||id!==null&&!/^event-\d{10}$/.test(id)||!/^\d{1,5}$/.test(page)||
      [...u.searchParams.keys()].some(k=>!['lang',...(admin?['id',...(id?['view','before']:[])]:id?['view','mode']:[]),...(!id?['page']:[])].includes(k)||u.searchParams.getAll(k).length!==1))fail(400,'INVALID_QUERY');
    const archive=u.searchParams.get('view')==='archive';
    const room=!admin&&id&&u.searchParams.get('view')==='room';
    const mode=u.searchParams.get('mode');
    if(u.searchParams.has('mode')&&(!room||!['3d','light'].includes(mode)))fail(400,'INVALID_QUERY');
    const post=request.method==='POST';
    const measurements=admin&&id&&u.searchParams.get('view')==='measurements';
    const followDownload=admin&&id&&u.searchParams.get('view')==='follow-up';
    const before=u.searchParams.get('before');
    if(u.searchParams.has('view')&&!(followDownload||measurements||archive&&!admin||room)||
      before!==null&&(!measurements||!/^([1-9]\d{0,9})$/.test(before)))fail(400,'INVALID_QUERY');
    if((measurements||followDownload)&&post)fail(405,'METHOD_NOT_ALLOWED');
    if(!['GET','HEAD','POST'].includes(request.method)||post&&!admin&&!id)fail(405,'METHOD_NOT_ALLOWED');
    let taskId=id;
    const action=admin?'events.host':'events.attend';
    async function who(){
      const actor=await principal(request,action,taskId,env,ctx);
      if(admin&&actor.scope!=='all')fail(403,'HOST_GRANT_REQUIRED');
      return actor;
    }
    let actor;
    try{actor=await who();}catch(e){if(admin||post||e.status!==401)throw e;}
    const revalidate=async()=>{if(actor&&!sameActor(actor,await who()))fail(403,'AUTH_CHANGED');};
    const row=id?await store.get(id):null;
    if(id&&(!row||row.category!==category||admin&&row.owner!==actor.subject))fail(404,'EVENT_NOT_FOUND');
    const m9Archive=row?.program===m9PilotProgram&&m9PilotEnabled&&heldEventEnd(row,clock())!==null;
    if(room){
      if(!m9RoomAvailable||!m9PilotEnabled||row.program!==m9PilotProgram||!live(row,clock()))fail(404,'EVENT_NOT_FOUND');
      if(post)fail(405,'METHOD_NOT_ALLOWED');
      await admit(request,id,env,ctx,true,false);
      return new Response(request.method==='HEAD'?null:renderM9Event(id,lang,mode??'light'),{headers:{
        ...headers,'content-type':'text/html;charset=utf-8',
        'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      }});
    }
    if(followDownload){
      if(!row.pilotFollowUp||!followUpWindow(row,clock()))fail(404,'FOLLOW_UP_UNAVAILABLE');
      await revalidate();
      return new Response(request.method==='HEAD'?null:followUpCalendar(row,origin,lang),{headers:{...headers,
        'cache-control':'private, no-store','content-type':'text/calendar; charset=utf-8',
        'content-disposition':'attachment; filename="pilot-follow-up.ics"'}});
    }
    if(measurements){
      const history=await store.eventMeasurements(id,Math.min(row.revision+1,before===null?row.revision+1:Number(before)));
      const page=history.slice(0,20).map(({revision,at,action,measurement})=>({revision,at,action,measurement}));
      const next=history.length>20?eventAdmin+'?id='+id+'&lang='+lang+'&view=measurements&before='+page.at(-1).revision:null;
      const asOf=clock();
      await revalidate();
      return new Response(request.method==='HEAD'?null:JSON.stringify({event:id,asOf,currentRevision:row.revision,
        currentSessionNeeds:heldEventEnd(row,asOf)!==null?sessionNeedCounts(row):null,
        currentExperiment:row.experiment??null,current:eventMeasurement(row,asOf),currentReturnReasons:archived(row,asOf)?returnReasonCounts(row):null,historyCoverage:'recorded-snapshots-only',history:page,next}),{headers:{...headers,'content-type':'application/json; charset=utf-8'}});
    }
    if(archive){
      if(row.program===m9PilotProgram){
        if(!m9Archive||!row.m9PublishedReply||!canReadM9Archive(row,actor))fail(404,'ARCHIVE_UNAVAILABLE');
        if(post)fail(405,'METHOD_NOT_ALLOWED');
      }else if(row.program!==eventProgram||!archived(row,clock())){
        fail(404,'ARCHIVE_UNAVAILABLE');
      }
    }
    const link=(target,id=null,l=lang)=>target+(target===calendar&&id?'/'+id:'')+'?lang='+l+(target===eventAdmin&&id?'&amp;id='+id:'');
    const target=admin?eventAdmin:calendar;
    const stamp=key=>digest([action,id,key,actor.subject,actor.sessionRevision]);
    async function form(op,body,label){
      const key=crypto.randomUUID(),values={op,key,revision:row?.revision||0,actorStamp:await stamp(key)};
      return '<form method="post">'+Object.entries(values).map(([k,v])=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">').join('')+body+'<button>'+label+'</button></form>';
    }
    if(!post){
      let body='<nav><a href="'+link(target,id,en?'zh':'en')+(archive?'&amp;view=archive':'')+'">'+t('English','中文')+'</a> · <a href="'+link(calendar)+'">'+t('活动日历','Event calendar')+'</a></nav>';
      if(!id){
        if(!admin)body+='<p><a data-world-chapters href="/monastery/earth/chapters?lang='+lang+'&amp;calendarPage='+Number(page)+'">'+t('世界章节地图','World chapter map')+'</a></p>';
        if(admin)body+=await form('create','<label>中文标题 <input required maxlength="100" name="zh"></label><label>English title <input required maxlength="100" name="en"></label><label>'+t('当地开始时间（整点）','Local start (on the hour)')+' <input type="datetime-local" step="3600" required name="start"></label><label>'+t('活动时区','Event time zone')+' <select name="timeZone">'+[...eventZoneHours.keys()].map(zone=>'<option>'+zone+'</option>').join('')+'</select></label>'+
          (m9PilotEnabled?'<label>'+t('活动方案','Program')+' <select name="program"><option value="">'+t('华藏寺 · 一小时','Huazang · 60 minutes')+'</option><option value="'+m9PilotProgram+'">'+t('那烂陀 M9 · 30 分钟','Nalanda M9 · 30 minutes')+'</option></select></label><label>'+t('M9 学员席','M9 guest seats')+' <input name="guestLimit" type="number" min="4" max="8" step="1" value="4" required></label>':''),t('创建带场活动','Schedule event'));
        const rows=await store.eventCalendar(Number(page)*20,clock(),admin?actor.subject:null);
        const list=rows.slice(0,20);
        body+='<ul>'+list.map(r=>'<li><a href="'+link(admin&&r.owner===actor.subject?eventAdmin:calendar,r.id)+'">'+esc(en?r.en:r.zh)+'</a> · '+esc(eventTime(r,lang))+' · '+statuses[displayState(r,clock())][+en]+'</li>').join('')+'</ul>';
        if(!list.length)body+='<p>'+t('当前没有已安排活动。','No events scheduled.')+'</p>';
        if(Number(page))body+='<a href="'+link(target)+'&amp;page='+(Number(page)-1)+'">'+t('上一页','Previous page')+'</a>';
        if(rows.length>20)body+='<a href="'+link(target)+'&amp;page='+(Number(page)+1)+'">'+t('下一页','Next page')+'</a>';
      }else if(archive&&row.program===m9PilotProgram){
        body+='<h2>'+esc(en?row.en:row.zh)+' · '+t('会后页','After the event')+'</h2>'+
          '<section><h3>'+t('主持人发布的短答复','Reply published by the host')+'</h3><p>'+
          esc(row.m9PublishedReply).replaceAll('\n','<br>')+'</p></section>'+
          '<p><a href="'+m9CampusLink(lang)+'">'+t('查看 M9 院庭','View the M9 courtyard')+'</a> · <a href="'+
          link(calendar,id)+'">'+t('返回活动详情','Back to event details')+'</a></p>';
      }else if(archive){
        body+='<h2>'+esc(en?row.en:row.zh)+' · '+t('会后合集','Event collection')+'</h2>'+collectionHtml(lang);
        if(actor&&row.guests.includes(actor.subject)){
          if(heldEventEnd(row,clock())!==null)body+=await form('session-need',sessionNeedField(row,actor.subject,lang),
            t('保存本场意见','Save session preference'));
          body+=row.confirmedReturns?.includes(actor.subject)?'<p>'+t('已确认本次回访。','Your return is confirmed.')+'</p>'+
            await form('reason',returnReasonForm(row,actor.subject,lang),t('保存我的选择','Save my choice')):
            await form('return','<p>'+t('可自愿将本次回访计入活动汇总，每个预约账户最多一次。','You may include this return in the event total, once per reserved account.')+'</p>',t('确认我的回访','Confirm my return'));
        }
      }else{
        const state=displayState(row,clock()),registered=actor&&(actor.subject===row.owner||row.guests.includes(actor.subject));
        body+='<h2>'+esc(en?row.en:row.zh)+'</h2><p>'+statuses[state][+en]+' · '+esc(eventTime(row,lang))+'</p><p>'+(row.program===m9PilotProgram?t('那烂陀 M9 · 30 分钟 · 主持席单独保留。学员已预约 ','Nalanda M9 · 30 minutes · host seat reserved. Guest reservations '):t('华藏寺固定房，含主持共四席。访客已预约 ','Four seats in the Huazang room including the host. Guest reservations ')) + row.guests.length+'/'+eventGuestLimit(row)+'</p>';
        if(row.program===eventProgram){
          if(archived(row,clock()))body+='<p><a href="'+link(calendar,id)+'&amp;view=archive">'+t('打开会后合集','Open the event collection')+'</a></p>';
          else if(state!=='cancelled')body+=collectionHtml(lang);
        }
        if(m9Archive&&row.m9PublishedReply&&canReadM9Archive(row,actor)){
          body+='<p><a href="'+link(calendar,id)+'&amp;view=archive">'+t('打开会后页','Open the follow-up page')+'</a></p>';
        }
        if(admin){
          if(row.program===m9PilotProgram)body+='<p><a data-event-permalink href="'+link(calendar,id)+'">'+t('本场活动详情链接','Participant link for this event')+'</a></p>';
          else body+=rehearsalHandbook(t,link(calendar,id));
          if(m9Archive){
            body+='<section><h3>'+t('会后短答复','Follow-up reply')+'</h3><p>'+
              t('发布后，仍保有本场邀请和预约的账户可在会后页查看。','Accounts with an invitation and a reservation for this event can read the published reply.')+'</p>'+
              await form('publish-m9-reply','<label>'+t('短答复','Short reply')+
                ' <textarea name="reply" required maxlength="'+m9ReplyLimit+'">'+esc(row.m9PublishedReply??'')+
                '</textarea></label>',row.m9PublishedReply?t('更新已发布答复','Update published reply'):t('发布答复','Publish reply'));
            if(row.m9PublishedReply)body+=await form('withdraw-m9-reply','',t('撤回答复','Withdraw reply'));
            body+='</section>';
          }
          if(row.program===m9PilotProgram&&['scheduled','live'].includes(state)){
            body+='<section><h3>'+t('受邀账户','Invited accounts')+'</h3>'+
              await form('invite','<label>'+t('账户标识','Account ID')+
                ' <input name="guestSubject" required maxlength="100"></label>',t('添加受邀账户','Add invited account'))+'<ul>';
            for(const subject of row.invitedSubjects??[]){
              body+='<li>'+esc(subject)+await form('revoke','<input type="hidden" name="guestSubject" value="'+
                esc(subject)+'">',t('撤回邀请','Revoke invitation'))+'</li>';
            }
            body+='</ul></section>';
          }
          if(heldEventEnd(row,clock())!==null){
            body+=sessionNeedReport(row,lang)+await experimentControls(row,lang,form);
            const savedMinutes=eventMeasurement(row,clock()).hostReportedSupportMinutes;
            body+='<section><h3>'+t('本场实际支持工时','Support time worked for this session')+'</h3><p>'+
              t('由主持按实际投入登记，含准备和会后支持。','The host records time worked, including preparation and follow-up.')+'</p><p>'+
              (savedMinutes===null?t('尚未登记。','No time recorded.'):(savedMinutes+' '+t('分钟','minutes')))+'</p>'+
              await form('support','<label>'+t('累计支持分钟','Total support minutes')+
                ' <input type="number" name="minutes" min="0" step="1" required value="'+(savedMinutes??'')+'"></label>',t('保存累计工时','Save total time'));
            if(savedMinutes!==null)body+=await form('clear-support','',t('撤销当前工时记录','Clear current time record'));
            body+='</section>';
          }
          body+=await followUpControls(row,clock(),lang,link(eventAdmin,id),form);
          const currencies=['USD','CNY'].map(currency=>'<option'+(row.rate?.currency===currency?' selected':'')+'>'+currency+'</option>').join('');
          const savedPrice=Number.isSafeInteger(row.rate?.minorPerMinute)?(row.rate.minorPerMinute/100).toFixed(2):'';
          body+=reportHtml(row,clock(),lang)+'<p><a data-event-measurements href="'+link(eventAdmin,id)+'&amp;view=measurements">'+t('查看历次成本与回访记录（JSON）','View cost and return history (JSON)')+'</a></p>'+await form('rate','<label>'+t('估算币种','Estimate currency')+' <select name="currency">'+currencies+'</select></label><label>'+t('每分钟单价','Price per open room minute')+' <input name="price" type="number" min="0" step="0.01" max="9999.99" required value="'+savedPrice+'"></label>',t('保存估算单价','Save estimate rate'));
          if(row.rate)body+=await form('clear-rate','',t('撤销估算单价','Clear estimate rate'));
          if(state==='scheduled')body+=await form('start','',t('开始活动','Start event'));
          if(state==='live')body+=await form('finish','',t('结束活动','Finish event'));
          if(['scheduled','live'].includes(state))body+=await form('cancel','',t('取消活动并关闭活动入口','Cancel event and close entry'));
          body+='<p><a href="'+link(calendar,id)+'">'+t('打开访客页','Open participant page')+'</a></p>';
        }else{
          if(row.program===eventProgram&&actor?.subject===row.owner){
            try{
              const host=await principal(request,'events.host',id,env,ctx);
              if(host.scope==='all'&&host.subject===actor.subject&&host.sessionRevision===actor.sessionRevision)
                body+='<p><a data-event-host-return href="'+link(eventAdmin,id)+'">'+t('返回本场主持页','Return to this event’s host page')+'</a></p>';
            }catch(error){if(![401,403].includes(error.status))throw error;}
          }
          if(!actor&&['scheduled','live'].includes(state)&&eventLoginReturnEnabled){
            body+='<p>'+eventSignInLink(u.pathname,lang,t('登录以预约','Sign in to reserve'))+'</p>';
          }else if(!actor&&['scheduled','live'].includes(state))body+='<p><a href="/'+lang+'/login" target="_blank" rel="noopener">'+
            t('登录以预约（新标签页）','Sign in to reserve (new tab)')+'</a> · <a href="'+link(calendar,id)+'">'+
            t('登录后重新打开本场','Reload this event after sign-in')+'</a></p>';
          if(actor&&actor.subject!==row.owner&&['scheduled','live'].includes(state)){
            if(registered)body+=await form('leave','',t('取消我的预约','Cancel my reservation'));
            else if(!canReserve(row,actor.subject))body+='<p>'+t('此账户需要主持人邀请。','This account needs an invitation from the host.')+'</p>'+
              (eventLoginReturnEnabled?'<p>'+eventSignInLink(u.pathname,lang,t('切换登录账户','Switch account'))+'</p>':'');
            else if(row.guests.length<eventGuestLimit(row))body+=await form('reserve','',t('预约一席','Reserve a seat'));
            else body+='<p>'+t('本场已满。','Event full.')+'</p>';
          }
          if(m9RoomAvailable&&m9PilotEnabled&&row.program===m9PilotProgram&&registered&&live(row,clock())&&
            (actor.subject===row.owner||canReserve(row,actor.subject))){
            const base=link(calendar,id)+'&amp;view=room&amp;mode=';
            body+='<p><a href="'+base+'3d#stop-m9-court">'+t('加入 3D 房间','Join in 3D')+'</a> · <a href="'+base+'light">'+t('加入轻量房间','Join in lightweight view')+'</a></p>';
          }
          if(row.program!==m9PilotProgram&&registered&&live(row,clock()))body+='<a href="/preview/globe?site=DG-01&amp;point=huazang&amp;scene=gate&amp;stop=inside&amp;room='+fixedPracticeRoom+'&amp;event='+id+'&amp;lang='+lang+'">'+t('进入同游房间','Enter the shared room')+'</a>';
          body+='<p><a href="/resources/search" target="_blank" rel="noopener">'+t('查阅经典与出处（新标签页）','Search texts and sources (new tab)')+'</a> · <a href="/monastery/earth/sites/'+(row.program===m9PilotProgram?'DG-28/campus?destination=m9&amp;lang='+lang+'#stop-m9-court':'DG-01?lang='+lang)+'">'+(row.program===m9PilotProgram?t('查看 M9 院庭','View the M9 courtyard'):t('会后回访峨眉档案','Revisit the Mount Emei archive'))+'</a></p>';
        }
      }
      await revalidate();
      const title=admin?t('主持活动','Host events'):t('活动日历','Event calendar');
      return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main><h1>'+title+'</h1>'+body+'</main></html>',
        {headers:{...headers,'content-type':'text/html; charset=utf-8','referrer-policy':'same-origin','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
    }
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')fail(403,'CSRF_REJECTED');
    const f=await operationsForm(request,['op','key','revision','actorStamp','zh','en','start','timeZone','program','guestLimit','guestSubject','currency','price','reason','need','followTime','minutes','basis','reply'],4096);
    const create=admin&&!id;
    const hasProgram=Object.hasOwn(f,'program')||Object.hasOwn(f,'guestLimit');
    if(hasProgram&&(!create||!m9PilotEnabled||!['',m9PilotProgram].includes(f.program)||!/^[4-8]$/.test(f.guestLimit)))fail(400,'INVALID_EVENT_FORM');
    const isM9=create&&f.program===m9PilotProgram;
    const managesInvite=['invite','revoke'].includes(f.op);
    const managesReply=['publish-m9-reply','withdraw-m9-reply'].includes(f.op);
    if(managesInvite&&(!admin||row?.program!==m9PilotProgram||!safeId(f.guestSubject)||f.guestSubject===row.owner))fail(400,'INVALID_EVENT_FORM');
    if(!(create?['create']:admin?['start','finish','cancel','rate','clear-rate','follow-up','cancel-follow-up','support','clear-support','choose-experiment','clear-experiment','invite','revoke','publish-m9-reply','withdraw-m9-reply']:archive?['return','reason','session-need']:['reserve','leave']).includes(f.op)||!safeId(f.key)||!/^\d{1,10}$/.test(f.revision)||
       Object.keys(f).length!==(create?(7+Number(Object.hasOwn(f,'timeZone'))+(hasProgram?2:0)):['rate','choose-experiment'].includes(f.op)?6:['reason','session-need','follow-up','support','invite','revoke','publish-m9-reply'].includes(f.op)?5:4)||f.actorStamp!==await stamp(f.key))fail(400,'INVALID_EVENT_FORM');
    if(managesReply&&!m9Archive)fail(409,'M9_REPLY_UNAVAILABLE');
    const reply=f.reply?.replaceAll('\r\n','\n').trim();
    if(f.op==='publish-m9-reply'&&(!reply||reply.length>m9ReplyLimit||/[\x00-\x09\x0b-\x1f\x7f]/.test(reply)))fail(400,'INVALID_M9_REPLY');
    if(f.op==='choose-experiment'&&(!validExperiment(f.need)||f.basis!=='reviewed'))fail(400,'INVALID_EVENT_FORM');
    if(f.op==='session-need'&&!validSessionNeed(f.need))fail(400,'INVALID_EVENT_FORM');
    if(f.op==='reason'&&!validReturnReason(f.reason))fail(400,'INVALID_EVENT_FORM');
    if(f.op==='rate'&&(!['USD','CNY'].includes(f.currency)||!/^\d{1,4}(?:\.\d{1,2})?$/.test(f.price)))fail(400,'INVALID_RATE');
    if(Object.hasOwn(f,'timeZone')&&(!create||!eventZoneHours.has(f.timeZone)))fail(400,'INVALID_EVENT_SLOT');
    const zone=f.timeZone??'UTC';
    const localTime=create?Date.parse(f.start+'Z'):null;
    const now=clock(),start=create?localTime-eventZoneHours.get(zone)*hour:row.start;
    if(create&&(!validTitle(f.zh)||!validTitle(f.en)||!/^\d{4}-\d\d-\d\dT\d\d:00$/.test(f.start)||!Number.isSafeInteger(start)||
      new Date(localTime).toISOString().slice(0,16)!==f.start||start<hour*Math.floor(now/hour)||start>now+366*24*hour||!/^event-\d{10}$/.test(idFor(start))))fail(400,'INVALID_EVENT_SLOT');
    taskId=idFor(start);
    if(f.op==='reserve'&&!canReserve(row,actor.subject))fail(403,'INVITE_REQUIRED');
    const fingerprint=await digest([taskId,f.op,f.revision,...(create?[f.zh,f.en,...(zone==='UTC'?[]:[zone]),...(isM9?[f.program,f.guestLimit]:[])]:managesInvite?[f.guestSubject]:f.op==='rate'?[f.currency,f.price]:f.op==='choose-experiment'?[f.need,f.basis]:f.op==='reason'?[f.reason]:f.op==='session-need'?[f.need]:f.op==='follow-up'?[f.followTime]:f.op==='support'?[f.minutes]:f.op==='publish-m9-reply'?[reply]:[])]);
    const redirect=()=>new Response(null,{status:303,headers:{...headers,location:link(target,taskId).replaceAll('&amp;','&')+(archive?'&view=archive':'')}});
    const receipt=await store.receipt(actor.subject,f.key);
    if(receipt){if(receipt.digest!==fingerprint)fail(409,'IDEMPOTENCY_CONFLICT');await revalidate();return redirect();}
    const currentRevision=row?.revision||0;
    if(Number(f.revision)>currentRevision||Number(f.revision)!==currentRevision&&!['leave','start','return'].includes(f.op))fail(409,'STALE_REVISION');
    const event=create?{id:taskId,category,program:isM9?m9PilotProgram:eventProgram,...(isM9?{guestLimit:Number(f.guestLimit),invitedSubjects:[]}:{}),owner:actor.subject,zh:f.zh.trim(),en:f.en.trim(),start,timeZone:zone,status:'scheduled',guests:[],createdAt:now}:structuredClone(row);
    const state=displayState(event,now);
    if(managesReply){
      if(f.op==='publish-m9-reply')event.m9PublishedReply=reply;
      else{
        if(!event.m9PublishedReply)fail(409,'M9_REPLY_UNAVAILABLE');
        delete event.m9PublishedReply;
      }
    }else if(f.op==='choose-experiment'||f.op==='clear-experiment'){
      if(heldEventEnd(event,now)===null)fail(409,'EXPERIMENT_UNAVAILABLE');
      if(f.op==='choose-experiment')event.experiment={option:f.need,reviewedRevision:currentRevision,at:now};
      else delete event.experiment;
    }else if(f.op==='support'||f.op==='clear-support'){
      if(heldEventEnd(event,now)===null)fail(409,'SUPPORT_TIME_UNAVAILABLE');
      if(f.op==='support'){
        if(!/^(0|[1-9]\d*)$/.test(f.minutes)||!Number.isSafeInteger(Number(f.minutes)))fail(400,'INVALID_SUPPORT_TIME');
        event.supportMinutes=Number(f.minutes);
      }else delete event.supportMinutes;
    }else if(f.op==='cancel-follow-up'){
      if(!event.pilotFollowUp||event.pilotFollowUp.cancelled||!followUpWindow(event,now))fail(409,'FOLLOW_UP_UNAVAILABLE');
      event.pilotFollowUp={...event.pilotFollowUp,cancelled:true,changedAt:now,revision:currentRevision+1};
    }else if(f.op==='follow-up'){
      const window=followUpWindow(event,now);
      if(!window)fail(409,'FOLLOW_UP_UNAVAILABLE');
      if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.followTime))fail(400,'INVALID_EVENT_FORM');
      const at=Date.parse(window.date+'T'+f.followTime+':00Z');
      if(at<now)fail(409,'FOLLOW_UP_UNAVAILABLE');
      event.pilotFollowUp={at,changedAt:now,revision:currentRevision+1};
    }else if(f.op==='clear-rate'){
      if(!event.rate)fail(409,'RATE_UNAVAILABLE');
      delete event.rate;
    }else if(f.op==='rate'){
      const [whole,frac='']=f.price.split('.');
      event.rate={currency:f.currency,minorPerMinute:Number(whole)*100+Number(frac.padEnd(2,'0'))};
    }else if(f.op==='return'){
      if(!archived(event,now)||!event.guests.includes(actor.subject))fail(403,'NO_ARCHIVED_RESERVATION');
      event.confirmedReturns??=[];
      if(event.confirmedReturns.includes(actor.subject)){await revalidate();return redirect();}
      event.confirmedReturns.push(actor.subject);
    }else if(f.op==='session-need'){
      if(heldEventEnd(event,now)===null||!event.guests.includes(actor.subject))fail(403,'NO_ARCHIVED_RESERVATION');
      const others=(event.sessionNeeds??[]).filter(entry=>entry.subject!==actor.subject);
      if(f.need)others.push({subject:actor.subject,need:f.need});
      event.sessionNeeds=others;
    }else if(f.op==='reason'){
      if(!archived(event,now)||!event.guests.includes(actor.subject)||!event.confirmedReturns?.includes(actor.subject))fail(403,'NO_ARCHIVED_RESERVATION');
      const other=(event.returnReasons??[]).filter(entry=>entry.subject!==actor.subject);
      if(f.reason)other.push({subject:actor.subject,reason:f.reason});
      event.returnReasons=other;
    }else if(managesInvite){
      if(!['scheduled','live'].includes(state))fail(409,'INVALID_TRANSITION');
      const invited=event.invitedSubjects??=[];
      const index=invited.indexOf(f.guestSubject);
      if(f.op==='invite'){
        if(index!==-1)fail(409,'INVALID_TRANSITION');
        invited.push(f.guestSubject);
      }else{
        if(index===-1)fail(409,'INVALID_TRANSITION');
        invited.splice(index,1);
        releaseReservation(event,f.guestSubject);
      }
    }else if(f.op==='reserve'){
      if(!['scheduled','live'].includes(state)||event.guests.length>=eventGuestLimit(event)||event.owner===actor.subject||event.guests.includes(actor.subject))fail(409,'SEAT_UNAVAILABLE');
      event.guests.push(actor.subject);
      (event.reservationVersions??=[]).push({subject:actor.subject,revision:currentRevision+1});
    }else if(f.op==='leave'){
      if(!['scheduled','live'].includes(state)||!event.guests.includes(actor.subject))fail(409,'NO_RESERVATION');
      if(Number(f.revision)<reservationRevision(event,actor.subject))fail(409,'STALE_REVISION');
      releaseReservation(event,actor.subject);
    }else if(f.op==='start'){
      if(state!=='scheduled'||now<start)fail(409,'OUTSIDE_EVENT_WINDOW');event.status='live';event.openedAt=now;
    }else if(f.op==='finish'||f.op==='cancel'){
      if(f.op==='finish'?state!=='live':!['scheduled','live'].includes(state))fail(409,'INVALID_TRANSITION');
      event.status=f.op==='finish'?'ended':'cancelled';event.closedAt=now;
    }
    event.revision=currentRevision+1;event.updatedAt=now;
    await store.commit({task:event,expectedRevision:currentRevision,digest:fingerprint,requestId:f.key,result:{id:taskId,revision:event.revision},
      event:{action:f.op,actor:actor.subject,at:now,revision:event.revision,...(f.op==='rate'?{rate:event.rate}:{}),
        ...(['start','finish','cancel','rate','clear-rate','return','support','clear-support'].includes(f.op)?{measurement:eventMeasurement(event,now)}:{})}}, {request,env,ctx,action,actor,taskId,evidencePins:[],revalidate});
    await revalidate();return redirect();
  }
  return {
    admission:(request,id,env,ctx)=>admit(request,id,env,ctx,false),
    m9Admission:(request,id,env,ctx)=>admit(request,id,env,ctx,true),
    async handle(request,env,ctx){
    try{return await handle(request,env,ctx);}
    catch(error){
      if(!(error instanceof OperationsFault)||!['GET','POST','HEAD'].includes(request.method))throw error;
      const url=new URL(request.url),en=url.searchParams.get('lang')==='en';
      const detail={
        M9_REPLY_UNAVAILABLE:['本场举办并结束后可发布答复。','Publish a reply after the event has been held and ended.'],
        INVALID_M9_REPLY:['请输入最多 '+m9ReplyLimit+' 字符的简短答复。','Enter a short reply of up to '+m9ReplyLimit+' characters.'],
        EXPERIMENT_UNAVAILABLE:['本场举办并结束后可记录验证项。','Record an experiment after this session has been held and ended.'],
        INVALID_SUPPORT_TIME:['请输入非负整数分钟数。','Enter a whole number of minutes, zero or greater.'],
        SUPPORT_TIME_UNAVAILABLE:['活动举办并结束后可登记工时。','Record support time after the session has been held and ended.'],
        FOLLOW_UP_UNAVAILABLE:['请检查活动是否已结束，以及第七日跟进的时段是否仍可用。','Check whether the event has ended and the seven-day follow-up time is still available.'],
        INVITE_REQUIRED:['此账户需要主持人邀请。','This account needs an invitation from the host.'],
        INVALID_EVENT_SLOT:['请选择有效活动时区及未来一年内的整点。','Choose a valid event time zone and an hourly start within the coming year.'],
        SEAT_UNAVAILABLE:['本场已满或预约已变更，请重新查看余席。','The seat is unavailable. Check the current reservations.'],
        OUTSIDE_EVENT_WINDOW:['请在活动时段内开始。','Start during the scheduled hour.'],
        STALE_REVISION:['其他人刚更新了活动，请重新打开并重试。','The event changed. Reopen it and try again.'],
        CSRF_REJECTED:['请从本站活动表单重试。','Retry using the event form on this site.']
      }[error.code]||({401:['请先登录，再返回活动页。','Sign in, then return to the event.'],403:['当前账号无权执行此操作。','Your account cannot perform this action.'],
        404:['找不到此活动。','This event was not found.'],409:['活动状态已改变，请查看最新安排。','The event changed. Check the current schedule.']}[error.status])||['表单已失效，请重新打开活动页。','Reopen the event page and try again.'];
      const lang=en?'en':'zh';
      const label=error.status===401?(en?'Sign in':'登录'):(en?'Switch account':'切换登录账户');
      const signIn=(eventLoginReturnEnabled&&eventSignInLink(url.pathname,lang,label))||
        '<a href="/'+lang+'/login" target="_blank" rel="noopener">'+label+'</a>';
      const body='<main><h1>'+detail[+en]+'</h1>'+([401,403].includes(error.status)?signIn+' · ':'')+
        '<a href="'+esc(url.pathname+url.search)+'">'+(en?'Reopen this page':'重新打开此页')+'</a> · <a href="'+calendar+'?lang='+lang+'">'+(en?'Event calendar':'活动日历')+'</a></main>';
      return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+detail[+en]+'</title>'+body+'</html>',{status:error.status,headers:{...headers,'content-type':'text/html; charset=utf-8'}});
    }
  }};

}
