import {mapContext} from './entry-actions.mjs';
import {directoryFilters} from './directory-filters.mjs';

const escapeHref=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;');
/** Preserve an explicit text-only choice on exactly the links the guide just generated. */
export function withGuideTextView(html,url,knownHrefs){
  const textView = isGuideTextView(url);
  const filters = {...directoryFilters(url),...mapContext(url)};
  if (!textView && !Object.values(filters).some(Boolean)) return html;
  for(const href of new Set(knownHrefs)){
    const target=new URL(href,url.origin);
    if(target.origin!==url.origin)continue;
    if(target.pathname!=='/preview/globe'&&!/^\/monastery\/earth(?:\/|$)/.test(target.pathname))continue;
    if (textView) target.searchParams.set('view', 'text');
    if (target.pathname.startsWith('/monastery/earth')) {
      for (const [key, value] of Object.entries(filters)) if (value) target.searchParams.set(key, value);
    }
    const replacement=target.pathname+target.search+target.hash;
    html=html.replaceAll('href="'+escapeHref(href)+'"','href="'+escapeHref(replacement)+'"');
  }
  return html;
}

export function isGuideTextView(url){
  const views=url.searchParams.getAll('view');
  return views.length===1&&views[0]==='text';
}
