import {eventDuration} from './event-programs.mjs';
// Stable itinerary of existing site, chapter and rights-checked reader entry points.
export const eventProgram='emei-heart-sutra-v1';
const collection=(lang)=>[
  ['/monastery/earth/chapters/emei?lang='+lang,['峨眉山与金顶：地点与出处','Mount Emei and the Golden Summit: setting and sources']],
  ['/monastery/earth/sites/DG-01/guide/huazang?lang='+lang+'&amp;view=text&amp;chapter=emei',['华藏寺观察点：沿文字导览行走','Huazang Temple: follow the text walk']],
  ['/resources/search/original/'+lang,['在原文阅读器检索《心经》','Find the Heart Sutra in the source-line reader']]
];
export function collectionHtml(lang){
  const en=lang==='en';
  return '<section><h2>'+(en?'From Huazang Temple to a source line':'从华藏寺到一行原文')+'</h2><ol>'+collection(lang).map(([href,title])=>
    '<li><a href="'+href+'" target="_blank" rel="noopener">'+title[+en]+'</a></li>').join('')+'</ol><p>'+
    (en?'In the reader, search for <span lang="zh-Hant">色即是空空即是色</span> and open T08n0251, 0848c08. The source line is in Chinese.':
        '在阅读器查找“色即是空空即是色”，打开 T08n0251 · 0848c08。')+'</p></section>';
}
export function archived(row,now){
  return row.status==='ended'||row.status==='live'&&now>=row.start+eventDuration(row);
}
export function eventMeasurement(row,now){
  const end=Math.min(row.closedAt??now,row.start+eventDuration(row));
  const openMinutes=Number.isSafeInteger(row.openedAt)?Math.max(0,Math.ceil((end-row.openedAt)/60000)):null;
  const hasArchive=archived(row,now),rate=row.rate??null;
  return {program:row.program??null,openMinutes,rate,estimatedMinor:openMinutes!==null&&rate?openMinutes*rate.minorPerMinute:null,
    actualSupplierCharges:null,hostReportedSupportMinutes:Number.isSafeInteger(row.supportMinutes)&&row.supportMinutes>=0?row.supportMinutes:null,reservedAtClose:hasArchive?row.guests.length:null,
    confirmedReturns:hasArchive?(row.confirmedReturns?.length??0):null};
}
const reasons=new Map([
  ['walk',['再走一次导览','Revisit the guided walk']],
  ['source',['再读经典或出处','Reread a text or source']],
  ['collection',['找回会后合集','Find the event collection again']]
]);
export const validReturnReason=value=>value===''||reasons.has(value);
export function returnReasonForm(row,subject,lang){
  const en=lang==='en',i=Number(en);
  const current=row.returnReasons?.find(r=>r.subject===subject)?.reason;
  const options=[['', ['不提供或撤回原因','Skip or withdraw my reason']],...reasons];
  return '<p>'+(en?'Sharing a reason is optional. The host sees counts by reason for this small event. You can change or remove yours here.':
    '填写原因完全自愿。主持可查看这场小型活动各原因的人数。你可以在此修改或撤回。')+'</p><label>'+
    (en?'Main reason for returning':'本次回访的主要原因')+' <select name="reason">'+options.map(([key,labels])=>
    '<option value="'+key+'"'+(key===(current??'')?' selected':'')+'>'+labels[i]+'</option>').join('')+'</select></label>';
}
export function returnReasonCounts(row){
  const counts=Object.fromEntries([...reasons.keys()].map(key=>[key,0]));
  for(const entry of row.returnReasons??[]) if(reasons.has(entry.reason)) counts[entry.reason]++;
  return counts;
}
export function reportHtml(row,now,lang){
  const en=lang==='en',t=(zh,english)=>en?english:zh;
  const {openMinutes:minutes,rate,estimatedMinor,reservedAtClose:n,confirmedReturns:v}=eventMeasurement(row,now);
  const cost=estimatedMinor===null?t('缺少开场时间或单价。','Opening time or unit rate is unavailable.'):
    rate.currency+' '+(estimatedMinor/100).toFixed(2)+' · '+minutes+' × '+(rate.minorPerMinute/100).toFixed(2);
  const counts=returnReasonCounts(row);
  const reasonList=archived(row,now)?'<h3>'+t('当前自愿提供的回访原因','Currently shared reasons for returning')+'</h3><ul>'+
    [...reasons].map(([key,labels])=>'<li>'+labels[Number(en)]+' · '+counts[key]+'</li>').join('')+'</ul>':'';
  return '<section><h2>'+t('活动成本与回访','Event cost and return visits')+'</h2><p>'+
    t('房间开放分钟（向上取整）','Open room minutes (rounded up)')+' · '+(minutes??t('未知','Unknown'))+
    '</p><p>'+t('房间成本估算','Estimated room cost')+' · '+cost+'</p><p>'+
    t('实际供应商账单未接入。','Actual supplier charges are unavailable.')+'</p><p>'+
    t('自愿确认回访／结束时的预约访客','Voluntarily confirmed returns / guests reserved at close')+' · '+
    (n!==null?v+'/'+n+(n?' ('+Math.round(100*v/n)+'%)':''):t('活动完结后可用','Available after the event'))+
    '</p><p>'+t('匿名阅读与未确认的回访不计入。','Anonymous and unconfirmed visits are excluded.')+'</p>'+reasonList+'</section>';
}
