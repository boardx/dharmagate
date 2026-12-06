// Chinese translations of the named observation stops in featured-guides-en.
// Keys are the source titles so a reordered route cannot acquire the wrong translation.
const chinese = new Map([
  ['Temple axis', ['寺院中轴线', '留意殿堂与开阔庭院之间的过渡。']],
  ['Pagoda forecourt', ['塔前庭院', '找一找那座红塔，观察它如何成为建筑群的视觉中心。']],
  ['Hillside path', ['山坡小径', '观察台阶、挡土墙和台地如何连接。']],
  ['Education campus', ['教育园区', '阅读园区介绍，了解它在教育方面的作用。']],
  ['Field pause', ['田间停步', '停留片刻，看看开阔的田地与田边的景象。']],
  ['Visitor information', ['来访须知', '打开梅村的访客指南，了解实际到访信息。']],
  ['Valley path', ['山谷小径', '观察小路如何从开阔地带通向较为幽静的地方。']],
  ['Walking meditation pause', ['经行歇脚处', '想一想，这段示意步道哪里适合停步，又能让其他访客通行。']],
  ['Mountain view from the forest edge', ['林缘望山', '从树林边缘向上看，观察山势如何升高。']],
  ['Foothill forecourt', ['山脚前庭', '比较开阔的前庭和身后的林间路线。']],
  ['Bend in the forest path', ['林道转弯处', '留意坡度和树木覆盖发生变化的地方。']],
  ['Temple approach', ['入寺小径', '观察景观中的开阔处如何提示访客正在接近寺院。']],
  ['Ridge overlook', ['山脊眺望处', '沿山脊望去，再向下观察周边地形。']],
  ['Golden Summit viewpoint', ['金顶观景处', '在此停步，打开遗产资料，了解峨眉山。']],
  ['Stream-side entrance', ['溪畔入口', '观察溪流和桥梁如何让进寺的路逐渐收窄。']],
  ['Monastic forecourt', ['寺院前庭', '在更开阔的前庭中，阅读有关这座寺院的介绍。']],
  ['Mountain temple gates', ['山寺门庭', '找出这条示意路线中连接各道山门的路径。']],
  ['Stupa outlook', ['佛塔眺望处', '阅读相关资料，了解殿堂与前庭的关系。']],
  ['Museum approach', ['入馆大道', '观察两侧重复出现的形态如何指引前进方向。']],
  ['Open outlook', ['开阔眺望处', '在大道远端停留，打开博物馆的网站。']],
  ['Wooded hillside path', ['山坡林径', '沿路观察坡度、树木与歇脚处的关系。']],
  ['Study and retreat area', ['研习与静修区', '打开中心的来访说明，了解其研习与静修安排。']],
  ['Garden approach', ['花园入口小径', '在走近时找一找塔的轮廓。']],
  ['Bodhi Tree outlook', ['菩提树眺望处', '阅读世界遗产资料，了解与佛陀觉悟相关的景观。']],
]);

export function observationText(area, index, lang) {
  const title = area.stops[index];
  return lang === 'en' ? [title, area.observations[index]] : chinese.get(title);
}

export function readObservation(url, guide) {
  const area = url.searchParams.getAll('area');
  const stop = url.searchParams.getAll('stop');
  if (!guide || area.length !== 1 || !Object.hasOwn(guide.areas, area[0]) ||
      stop.length !== 1 || !/^[1-9]\d{0,3}$/.test(stop[0])) return null;
  const index = Number(stop[0]) - 1;
  if (index >= guide.areas[area[0]].stops.length) return null;
  return {area: area[0], index};
}

// This archive supports text observation. Only copy view=text when explicitly selected.
export function observationPath(siteId, area, index, lang, textView) {
  const query = new URLSearchParams({area, stop: String(index + 1), lang});
  if (textView) query.set('view','text');
  return '/monastery/earth/sites/' + siteId + '?' + query;
}
