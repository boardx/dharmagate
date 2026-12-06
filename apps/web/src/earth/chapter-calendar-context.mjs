export function calendarPage(url){
  const values=url.searchParams.getAll('calendarPage');
  return values.length===1 && /^(?:0|[1-9]\d{0,4})$/.test(values[0]) ? values[0] : null;
}
export function calendarContext(url){
  const page=calendarPage(url);
  return page===null?'':'&amp;calendarPage='+page;
}
