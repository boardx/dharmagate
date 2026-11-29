const escapeHref=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;');
/** Preserve an explicit text-only choice on exactly the links the guide just generated. */
export function withGuideTextView(html,url,knownHrefs){
  if(!isGuideTextView(url))return html;
  for(const href of new Set(knownHrefs)){
    const target=new URL(href,url.origin);
    if(target.origin!==url.origin)continue;
    if(target.pathname!=='/preview/globe'&&!/^\/monastery\/earth(?:\/|$)/.test(target.pathname))continue;
    target.searchParams.set('view','text');
    const replacement=target.pathname+target.search+target.hash;
    html=html.replaceAll('href="'+escapeHref(href)+'"','href="'+escapeHref(replacement)+'"');
  }
  return html;
}

export function isGuideTextView(url){
  const views=url.searchParams.getAll('view');
  return views.length===1&&views[0]==='text';
}
