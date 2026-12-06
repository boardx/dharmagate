// Locate insertion points without serializing the retained homepage or changing its scripts.
export function landingMarkup(html) {
  const tags = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<(\/?)([a-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  const raw = new Set(['script','style','title','textarea','noscript','iframe','noembed','noframes','xmp']);
  const marks = {headEnd:null, mainStart:null, branded:false, restricted:false};
  let templateDepth = 0, tag;
  while ((tag = tags.exec(html))) {
    if (!tag[2]) continue;
    const name = tag[2].toLowerCase(), closing = tag[1] === '/';
    if (!closing && raw.has(name)) {
      const end = new RegExp('</'+name+'\\s*>','ig');
      end.lastIndex = tags.lastIndex;
      if (!end.exec(html)) break;
      tags.lastIndex = end.lastIndex;
      continue;
    }
    if (name === 'template') {
      templateDepth = Math.max(0,templateDepth+(closing?-1:1));
      continue;
    }
    if (templateDepth) continue;
    if (closing) {
      if (name==='head' && marks.headEnd===null) marks.headEnd=tag.index;
      continue;
    }
    if (name==='main' && marks.mainStart===null) marks.mainStart=tags.lastIndex;
    if (name==='base') marks.restricted=true;
    // Match real attribute names, skipping complete quoted and unquoted values.
    for (const attr of tag[3].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const key=attr[1].toLowerCase();
      if (key==='data-dg-brand-entry') marks.branded=true;
      if (name==='meta' && key==='http-equiv' && (attr[2]??attr[3]??attr[4]??'').trim().toLowerCase()==='content-security-policy') marks.restricted=true;
    }
  }
  return marks;
}
