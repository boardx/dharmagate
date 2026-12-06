export const calendar='/world/events';
export const eventAdmin='/admin/events';
export const isEventPath=path=>path===calendar||path===eventAdmin||/^\/world\/events\/event-\d{10}$/.test(path);

export function eventLoginReturn(value,lang){
  if(lang!=='en'&&lang!=='zh')return null;
  const match=/^\/world\/events\/(event-\d{10})\?lang=(en|zh)$/.exec(value);
  return match?.[0]===value&&match?.[2]===lang?calendar+'/'+match[1]+'?lang='+lang:null;
}
