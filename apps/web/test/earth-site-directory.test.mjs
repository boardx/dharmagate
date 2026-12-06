import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';
import {sites, emeiPlaces} from '../src/earth/site-directory-data.mjs';
import {rankedGuideZh} from '../src/earth/ranked-guide-copy.mjs';
import {observationText} from '../src/earth/observation-stops.mjs';
import {featuredGuidesEn} from '../src/earth/featured-guides-en.mjs';

const directory = '/monastery/earth';
const app = createMonasteryEntry({fetch: () => new Response(null, {status: 404})}, {enabled:true});
const get = (path, init) => app.fetch(new Request('https://local.invalid' + path, init));
const links = html => [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
const siteIds = html => [...html.matchAll(/<li id="(DG-\d{2})">/g)].map(m => m[1]);

test('all 81 catalog identifiers resolve in both languages, including Putuo and all ten guide archives', async () => {
  const ids = Array.from({length:81}, (_, i) => 'DG-' + String(i + 1).padStart(2, '0'));
  assert.deepEqual(sites.map(item => item.id), ids);
  assert.equal(Object.keys(featuredGuidesEn).length, 10);
  assert.equal(emeiPlaces.length, 26);
  for (const lang of ['zh', 'en']) {
    const listing = await (await get(directory + '?lang=' + lang)).text();
    assert.deepEqual(siteIds(listing), ids);
    for (const record of sites) {
      const url = links(listing).find(href => href.startsWith(directory + '/sites/' + record.id + '?'));
      const response = await get(url);
      assert.equal(response.status, 200);
      const detail = await response.text();
      assert.ok(detail.includes(record.name));
      assert.ok(detail.includes(record.english));
      assert.ok(links(detail).includes(directory + '?lang=' + lang + '#' + record.id));
      const guide = featuredGuidesEn[record.id];
      if (guide) {
        assert.ok(detail.includes(lang==='en'?guide.summary:rankedGuideZh[record.id][0]));
        for(const [id,area] of Object.entries(guide.areas)){
          assert.ok(detail.includes(lang==='en'?area.note:rankedGuideZh[record.id][1][id]));
          area.stops.forEach((_,i)=>{for(const text of observationText(area,i,lang))assert.ok(detail.includes(text));});
        }
      }
      if (record.id === 'DG-01') for (const place of emeiPlaces) assert.ok(detail.includes('id="' + place.id + '"'));
    }
  }
  assert.equal((await get(directory + '/sites/DG-82')).status, 404);
});

test('directory search intersects region and type, normalizes IDs and accents, and preserves a filtered return', async () => {
  const listing = async query => (await get(directory + '?' + query)).text();
  for (const [q, expected] of [['ＤＧ－０２','DG-02'],['普济寺','DG-02'],['koya','DG-52'],['Tu Hieu','DG-47'],['EMEI-C16','DG-01']]) {
    assert.deepEqual(siteIds(await listing(new URLSearchParams({q}))), [expected]);
  }
  assert.deepEqual(siteIds(await listing('content=guide&region=europe')), ['DG-61','DG-62','DG-63','DG-64','DG-65','DG-66','DG-67','DG-68']);
  assert.equal(siteIds(await listing('region=invalid&content=invalid')).length, 81);
  assert.equal(siteIds(await listing('q=koya&q=emei')).length, 81);
  const empty = await listing('q=%3Cscript%3E&lang=en&view=text');
  assert.ok(empty.includes('0 of 81 sites.'));
  assert.ok(empty.includes('value="&lt;script&gt;"'));
  assert.ok(links(empty).includes(directory + '?lang=en&view=text#q'));
  const page = await listing('q=baoguo&region=asia&content=guide&lang=en&view=text');
  const selected = links(page).find(href => href.includes('/sites/DG-01?'));
  const detail = await (await get(selected)).text();
  const guideLink = links(detail).find(href => href.includes('/guide/baoguo?'));
  const guide = await (await get(guideLink)).text();
  const back = links(guide).find(href => href.startsWith(directory + '/sites/DG-01?'));
  assert.equal(back, selected.split('#')[0]);
  const restored = links(await (await get(back)).text()).find(href => href.startsWith(directory + '?'));
  assert.deepEqual(siteIds(await (await get(restored)).text()), ['DG-01']);
  assert.match(restored, /#DG-01$/);
  assert.equal((await get(selected, {method:'HEAD'})).body, null);
});

test('search variants resolve the same site for both interface languages', async () => {
  for (const lang of ['zh', 'en']) {
    for (const [expected, variants] of [
      ['DG-02', ['普济寺', 'Puji Temple', 'DG-02', 'ＤＧ－０２', 'ＤＧ０２', 'dg 2', 'DG‑02']],
      ['DG-34', ["Tiger's Nest", 'Tiger’s Nest']],
      ['DG-47', ['Từ Hiếu', 'Tu Hieu', 'Từ Hiếu'.normalize('NFD')]],
      ['DG-52', ['和歌山', 'Kōya', 'Koya', 'ＫＯＹＡ']],
      ['DG-75', ['São Paulo', 'sao paulo']],
    ]) {
      for (const q of variants) {
        const page = await (await get(directory + '?' + new URLSearchParams({q,lang}))).text();
        assert.deepEqual(siteIds(page), [expected], lang + ' ' + q);
      }
    }
  }
});

test('both catalogs expose exactly one named card and detail per ID in its recorded region', async () => {
  const regions = [
    ['asia', '亚洲', 'Asia', 1, 60], ['europe', '欧洲', 'Europe', 61, 68],
    ['north-america', '北美洲', 'North America', 69, 74], ['south-america', '南美洲', 'South America', 75, 76],
    ['oceania', '大洋洲', 'Oceania', 77, 79], ['africa', '非洲', 'Africa', 80, 81],
  ];
  for (const lang of ['zh', 'en']) {
    const visited = new Set();
    for (const [region, zh, english, first, last] of regions) {
      const regionLabel = lang === 'zh' ? zh : english;
      const page = await (await get(directory + '?' + new URLSearchParams({lang,region}))).text();
      const cards = [...page.matchAll(/<li id="(DG-\d+)"><a data-site-primary href="([^"]+)">([^<]+) · <strong>[^<]+<\/strong><\/a> <span class="region">([^<]+)<\/span>(.*?)<\/li>/g)];
      assert.equal(cards.length, last - first + 1);
      for (const [index, [,id,href,label,shownRegion,secondary]] of cards.entries()) {
        const record = sites[first - 1 + index];
        const name = lang === 'zh' ? record.name : record.english;
        assert.equal(id, 'DG-' + String(first + index).padStart(2,'0'));
        assert.equal(visited.has(id), false);
        visited.add(id);
        assert.equal(shownRegion, regionLabel);
        assert.equal(label, id + ' · ' + name);
        const target = new URL(href.replaceAll('&amp;', '&'), 'https://local.invalid');
        assert.equal(target.pathname, directory + '/sites/' + id + (id==='DG-28'?'/campus':''));
        assert.equal(target.searchParams.get('region'), region);
        const archive=id==='DG-28'?links(secondary)[0]:target.pathname+target.search;
        const detail = await (await get(archive)).text();
        assert.ok(detail.includes('data-site-id="' + id + '">' + name + '</h1>'));
        assert.ok(detail.includes('<p>' + id + ' · ' + regionLabel + ' · <span data-marker-kind='));
      }
    }
    assert.equal(visited.size, 81);
  }
});

test('ranking, usable walks, text content and region intersect without treating archival notes as a runnable walk', async () => {
  async function query(filters) {
    return (await get(directory + '?' + new URLSearchParams({lang:'en', ...filters}))).text();
  }
  assert.deepEqual(siteIds(await query({rank:'top10'})), [
    'DG-01','DG-23','DG-24','DG-25','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71',
  ]);
  assert.deepEqual(siteIds(await query({rank:'top10', region:'europe', content:'guide', walk:'available'})), ['DG-61']);
  assert.deepEqual(siteIds(await query({rank:'top10', content:'directory'})), []);
  assert.deepEqual(siteIds(await query({walk:'available'})), ['DG-01','DG-23','DG-24','DG-25','DG-28','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71']);
  assert.equal(siteIds(await query({walk:'other', rank:'other'})).length, 81);
  const filteredSite = await (await get(directory + '/sites/DG-52?lang=en&rank=top10&region=europe')).text();
  assert.ok(filteredSite.includes('This site is outside the current filters.'));
  assert.ok(links(filteredSite).includes(directory + '?lang=en&region=europe&rank=top10#DG-52'));
});

test('named observation links resolve in both languages and omit unrelated sender state', async () => {
  let stops = 0;
  for (const [id, guide] of Object.entries(featuredGuidesEn)) {
    for (const [area, notes] of Object.entries(guide.areas)) {
      for (const [index, english] of notes.stops.entries()) {
        stops++;
        for (const lang of ['zh', 'en']) {
          const params = new URLSearchParams({lang, area, stop: String(index + 1), view:'text'});
          const canonical = directory + '/sites/' + id + '?' + params;
          const page = await (await get(canonical + '&room=test&account=sender&walk=unsupported')).text();
          const title = page.match(/id="observation-title" tabindex="-1">([^<]+)<\/h2>/)?.[1];
          if (lang === 'en') assert.equal(title, english);
          else assert.match(title, /\p{Script=Han}/u);
          assert.ok(page.includes('id="observation-note"'));
          const href = page.match(/data-observation-url href="([^"]+)"/)?.[1].replaceAll('&amp;', '&');
          const permalink = new URL(href, 'https://local.invalid');
          assert.equal(permalink.pathname, directory + '/sites/' + id);
          assert.deepEqual(Object.fromEntries(permalink.searchParams), Object.fromEntries(params));
          assert.equal(permalink.hash, '');
        }
      }
    }
  }
  assert.equal(stops, 24);
  for (const query of ['area=unknown&stop=1','area=intro-walk&stop=0','area=intro-walk&stop=3',
                       'area=intro-walk&stop=1&stop=2','area=intro-walk&area=intro-walk&stop=1',
                       'area=constructor&stop=1']) {
    const detail = await (await get(directory + '/sites/DG-23?' + query)).text();
    assert.ok(!detail.includes('data-observation-url'));
    assert.ok(detail.includes('id="site-title"'));
  }
});

test('cold walk assets negotiate compressed and identity representations, retaining the full map module', async () => {
  const path=directory+'/directory-interaction.js?surface=directory';
  const identity=await (await get(path)).text();
  assert.doesNotMatch(identity,/export const mapWalkStops/);
  assert.match(await (await get(directory+'/directory-interaction.js')).text(),/export const mapWalkStops/);
  const compressed=await get(path,{headers:{'accept-encoding':'gzip, deflate, br'}});
  assert.equal(compressed.headers.get('vary'),'Accept-Encoding');
  assert.equal(compressed.headers.get('content-encoding'),'gzip');
  const bytes=await compressed.arrayBuffer();
  assert.ok(bytes.byteLength<Buffer.byteLength(identity));
  const decoded=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  assert.equal(await new Response(decoded).text(),identity);
  const head=await get(path,{method:'HEAD',headers:{'accept-encoding':'gzip'}});
  assert.equal(head.headers.get('content-encoding'),'gzip');
  assert.equal(head.body,null);
  for(const accept of ['gzip;q=0','identity;q=1, gzip;q=0.4','br']){
    assert.equal((await get(path,{headers:{'accept-encoding':accept}})).headers.get('content-encoding'),null);
  }
});

test('site archive loads its sharing and map controls without the list filter client', async () => {
  const page=await (await get(directory+'/sites/DG-23?lang=en')).text();
  const src=page.match(/<script type="module" src="([^"]*directory-interaction[^"]*)"/)[1];
  const archive=await (await get(src)).text();
  assert.match(archive,/mountObservationCopy/);
  assert.match(archive,/mountSiteArchive/);
  assert.doesNotMatch(archive,/function mountDirectory/);
  const list=await (await get(directory+'/directory-interaction.js?surface=directory')).text();
  assert.match(list,/function mountDirectory/);
  assert.ok(Buffer.byteLength(archive)<Buffer.byteLength(list));
});

test('public directory and static archive gzip expand to their complete original document',async()=>{
 for(const path of [directory+'?lang=en',directory+'?lang=zh&q=寺',directory+'/sites/DG-23?lang=en']){
  const raw=await (await get(path)).text();
  const coded=await get(path,{headers:{'accept-encoding':'gzip'}});
  assert.equal(coded.headers.get('content-encoding'),'gzip');
  const bytes=await coded.arrayBuffer();
  assert.ok(bytes.byteLength<Buffer.byteLength(raw));
  const decoded=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  assert.equal(await new Response(decoded).text(),raw);
  assert.equal((await get(path,{headers:{'accept-encoding':'gzip;q=0'}})).headers.get('content-encoding'),null);
 }
});
