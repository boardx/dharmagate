import {eventDuration} from './event-programs.mjs';
// The host chooses the final session of their pilot. Scope the calendar item to that session.
const day=86400000;
export function heldEventEnd(event,now){
  if(!Number.isSafeInteger(event.start)||!Number.isSafeInteger(event.openedAt)||!['live','ended'].includes(event.status))return null;
  if(event.status==='ended'&&!Number.isSafeInteger(event.closedAt))return null;
  const end=Math.min(event.closedAt??event.start+eventDuration(event),event.start+eventDuration(event));
  if(end>now||end<event.openedAt)return null;
  return end;
}
export function followUpWindow(event,now){
  const end=heldEventEnd(event,now);
  if(end===null)return null;
  const due=end+7*day,date=new Date(due).toISOString().slice(0,10);
  return {date,defaultTime:new Date(due).toISOString().slice(11,16)};
}

export async function followUpControls(row,now,lang,link,form){
  const window=followUpWindow(row,now);
  if(!window)return '';
  const en=lang==='en',t=(zh,english)=>en?english:zh;
  const saved=row.pilotFollowUp;
  const slot=saved?new Date(saved.at).toISOString():null;
  let body='<h3>'+t('试点七日跟进','Seven-day pilot follow-up')+'</h3><p>'+
    t('若这是试点最后一场，可安排主持跟进。日期按活动结束后第七个 UTC 日计算。',
      'If this was the last pilot session, schedule the host follow-up on the seventh UTC date after it ended.')+'</p>';
  if(saved?.cancelled)body+='<p>'+t('已取消本场跟进。','The follow-up for this session was cancelled.')+
    ' <a href="'+link+'&amp;view=follow-up">'+t('下载日历取消记录','Download the calendar cancellation')+'</a></p>';
  else if(saved)body+='<p><time datetime="'+slot+'">'+slot.slice(0,16).replace('T',' ')+' UTC</time> · <a href="'+link+
    '&amp;view=follow-up">'+t('下载主持日历项','Download host calendar item')+'</a></p>';
  if(saved&&!saved.cancelled)body+=await form('cancel-follow-up','',t('取消本场跟进','Cancel this follow-up'));
  if(new Date(now).toISOString().slice(0,10)>window.date)return body+'<p>'+t('跟进日期已过。','The follow-up date has passed.')+'</p>';
  // The POST accepts whole UTC minutes. Never offer a default it will reject as past.
  const firstMinute=new Date(Math.ceil(now/60000)*60000).toISOString();
  if(firstMinute.slice(0,10)>window.date)return body+'<p>'+t('第七日已没有可用的跟进时段。','There is no remaining time on the seventh day.')+'</p>';
  const min=firstMinute.slice(0,10)===window.date?firstMinute.slice(11,16):'00:00';
  const preferred=slot?.slice(11,16)??window.defaultTime;
  body+=await form('follow-up','<label>'+window.date+' UTC · '+t('跟进时间','Follow-up time')+
    ' <input type="time" name="followTime" required min="'+min+'" value="'+(preferred<min?min:preferred)+'"></label>',
    saved&&!saved.cancelled?t('更改跟进时间','Change follow-up time'):t('安排主持跟进','Schedule host follow-up'));
  return body;
}

export function followUpCalendar(row,origin,lang){
  const stamp=time=>new Date(time).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const f=row.pilotFollowUp;
  const uid='UID:'+row.id+'-followup@'+new URL(origin).hostname;
  // ID and hostname are ASCII. Continuation space counts toward the 75-octet limit.
  const foldedUid=[uid.slice(0,75),...(uid.slice(75).match(/.{1,74}/g)??[]).map(part=>' '+part)].join('\r\n');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DharmaGate//Pilot follow-up//EN','BEGIN:VEVENT',
    foldedUid,
    'DTSTAMP:'+stamp(f.changedAt),'DTSTART:'+stamp(f.at),'SEQUENCE:'+f.revision,'STATUS:'+(f.cancelled?'CANCELLED':'CONFIRMED'),
    'SUMMARY:'+(lang==='en'?'Seven-day pilot follow-up':'试点七日跟进'),
    'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
