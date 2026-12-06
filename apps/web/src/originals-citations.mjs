import {validateCatalog} from './catalog-model.mjs';

const prefix = '/canon/originals/citation/';
const escape = value => String(value ?? '未知').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const keyed = rows => new Map(rows.map(row => [row.id, row]));
async function revision(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

// The two audited institutional sequences describe different works. A catalogue
// cross-reference alone does not establish translation identity.
export async function originalsCatalog(books) {
  const catalog = {sources:[], works:[], editions:[], assets:[], fragments:[]};
  for (const book of books) {
    const work = book.workIdentity ?? {id:'work-' + book.id, title:book.title, author:null, date:null};
    const workId = work.id;
    const sourceId = 'source-' + book.id;
    const contentVersion = await revision(book);
    catalog.sources.push({id:sourceId, sourceUrl:book.sourceUrl, institution:book.institution ?? null,
      attribution:book.attribution, licenseLabel:book.licenseLabel, licenseUrl:book.licenseUrl});
    const existing = catalog.works.find(row => row.id === workId);
    if (existing && ['title','author','date'].some(key => existing[key] !== work[key])) {
      throw new TypeError('Conflicting audited work identities');
    }
    if (!existing) catalog.works.push({id:workId,title:work.title,author:work.author,date:work.date});
    catalog.editions.push({id:book.id, workId, sourceId, contentVersion, language:book.language ?? 'lzh',
      translator:book.translator ?? null, label:book.versionLabel ?? null, catalogueReference:book.workReference ?? null,
      referenceNote:book.versionNote ?? null, previousEditionId:null,
      catalogueLinks:book.workReference?[{system:'Taisho', reference:book.workReference,
        relation:'same-title-reference'}]:[], volumes:book.volumes ?? []});
    for (const [index, frame] of book.frames.entries()) {
      const page = index + 1;
      const id = book.id + '-' + page;
      catalog.assets.push({id, editionId:book.id, sourceId, contentVersion, sha256:frame.sha256,
        kind:'archived-iiif-jpeg', sourceImageUrl:frame.sourceImageUrl ?? null,
        imageUrl:frame.imageUrl, processing:book.processing, institutionMasterSha256:null});
      catalog.fragments.push({id, editionId:book.id, assetId:id, contentVersion,
        volumeId:book.volumes?.find(v => v.startPage <= page && page <= v.endPage)?.id ?? null,
        assetSha256:frame.sha256, locator:{kind:'page', value:page}, frameId:frame.id,
        readerUrl:'/canon/originals/' + book.id + '?page=' + page});
    }
  }
  return catalog;
}

export async function indexCitations(catalog) {
  catalog = structuredClone(catalog);
  validateCatalog(catalog);
  const sources = keyed(catalog.sources), works = keyed(catalog.works);
  const editions = keyed(catalog.editions), assets = keyed(catalog.assets);
  const paths = new Map(), records = new Map();
  await Promise.all(catalog.fragments.map(async fragment => {
    const edition = editions.get(fragment.editionId);
    const record = {work:works.get(edition.workId), edition, source:sources.get(edition.sourceId),
      asset:assets.get(fragment.assetId), fragment};
    const path = prefix + [edition.id, edition.contentVersion, fragment.id, await revision(record)].join('/');
    paths.set(fragment.id, path);
    records.set(path, record);
  }));
  return {pathFor:id => paths.get(id), read:path => structuredClone(records.get(path))};
}

export function citationResponse(request, record, headers, archivedImageUrl=null) {
  const {work, edition, asset, source, fragment} = record;
  const json = new URL(request.url).searchParams.get('format') === 'json';
  const rows = [['作品',work.title], ['作者',work.author], ['作品年代',work.date], ['版本',edition.label],
    ['譯者',edition.translator], ['典藏機構',source.institution], ['機構頁序',fragment.locator.value],
    ['館藏卷冊分組',edition.volumes?.find(v => v.id === fragment.volumeId)?.label], ['館藏畫布',fragment.frameId], ['版本識別',edition.contentVersion], ['本頁典藏影像 SHA-256',asset.sha256],
    ['機構母件 SHA-256',asset.institutionMasterSha256], ['影像處理',asset.processing], ['使用與署名',source.attribution],
    ['使用條件',source.licenseLabel], ['關聯書目說明',edition.referenceNote]];
  const html = '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>本頁引用與來源</title><main><h1>本頁引用與來源</h1><dl>' +
    rows.map(([label,value]) => '<dt>'+escape(label)+'</dt><dd style="overflow-wrap:anywhere">'+escape(value)+'</dd>').join('') +
    '</dl><p><a href="'+escape(archivedImageUrl ?? fragment.readerUrl)+'">回到此頁</a> · <a href="'+escape(archivedImageUrl ?? asset.imageUrl)+'">固定影像</a> · <a href="'+escape(source.sourceUrl)+'">典藏記錄</a> · <a href="?format=json">讀取 JSON 引用</a></p></main></html>';
  return new Response(request.method === 'HEAD' ? null : json ? JSON.stringify(archivedImageUrl ? {...record,historicalAccess:{imageUrl:archivedImageUrl}} : record) : html,
    {headers:{...headers,'content-type':json?'application/json;charset=utf-8':'text/html;charset=utf-8',
      'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
}
