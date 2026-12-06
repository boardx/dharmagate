import test from 'node:test';
import assert from 'node:assert/strict';
import {auditDirectory} from '../tools/audit-earth-directory.mjs';
import {sites} from '../src/earth/site-directory-data.mjs';
import {siteSources} from '../src/earth/site-evidence.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

test('current site audit accounts for all IDs, location gaps and all ten ranked source receipts', () => {
  const audit = auditDirectory();
  assert.equal(audit.structuralErrors,false);
  assert.equal(audit.rows.length,81);
  assert.equal(new Set(audit.rows.map(row => row.id)).size,81);
  for (const row of audit.rows) {
    if (row.position === null) {
      assert.equal(row.locationStatus,'missing');
      assert.ok(row.issues.some(issue => issue.field === 'position.latitude' && issue.input.endsWith(row.id)));
    }
  }
  assert.equal(audit.ranked.length,10);
  for (const row of audit.ranked) {
    assert.match(row.checklist,/^EARTH-(25|26)\.0[2-6]$/);
    assert.ok(row.sourceIds.length && row.routeNotes.length && row.guideRecord);
    assert.equal(row.terrainDataset,null);
    assert.equal(row.measuredBuildingSource,null);
    assert.equal(row.digitalMapAssetSource,null);
    assert.equal(row.boundaries.reuse,'reference-links-only');
    assert.equal(row.boundaries.realWorldAccess,row.wayfindingEvidence && row.id!=='DG-01'?'published-visitor-guidance':'unverified');
    for (const sourceId of row.sourceIds) assert.ok(siteSources[row.id].some(source => source.id === sourceId));
  }
});

test('audit retains malformed, duplicate and missing ID evidence and rejects invalid coordinate components', () => {
  const records = sites.map(site => ({...site}));
  records[0].position = {latitude:90,longitude:-180};
  records[1].position = {latitude:91,longitude:181};
  records[2].position = {latitude:0};
  records[3].id = records[4].id;
  records[5].english = '';
  records[6].region = 'unknown';
  records[7].id = '__proto__';
  const malformedSources = {...siteSources,'DG-09':[{id:'unusable',href:'javascript:0'}]};
  const report = auditDirectory(records,malformedSources);
  assert.equal(report.structuralErrors,true);
  assert.deepEqual(report.missingIds,['DG-04','DG-08']);
  const has = (index, field, status) => report.rows[index].issues.some(i => i.field === field && i.status === status);
  assert.equal(report.rows[0].locationStatus,'in-range-unverified');
  assert.ok(has(1,'position.latitude','invalid') && has(1,'position.longitude','invalid'));
  assert.ok(has(2,'position.longitude','missing'));
  assert.ok(has(3,'id','duplicate') && has(4,'id','duplicate'));
  assert.ok(has(5,'english','missing') && has(6,'region','unrecognized') && has(7,'id','unrecognized'));
  assert.ok(has(8,'institutionalSources','invalid'));
});

test('public archives retain names, source scope, guide language and navigation despite gaps', async () => {
  const app = createMonasteryEntry({fetch: () => new Response(null,{status:404})}, {enabled:true});
  for (const lang of ['zh','en']) {
    const en = lang === 'en';
    for (const id of ['DG-02','DG-28','DG-52','DG-01']) {
      const page = await app.fetch(new Request('https://local.invalid/monastery/earth/sites/' + id + '?lang=' + lang));
      const html = await page.text();
      assert.equal(page.status,200);
      assert.ok(html.includes('/monastery/earth?lang=' + lang + '#' + id));
      if(id==='DG-28')assert.ok(html.includes(en?'Nalanda Mahavihara archaeological site':'那烂陀寺考古遗址'));
      else if(id==='DG-02')assert.ok(html.includes('29.987683, 122.382349') && html.includes('href="#source-puji-dila"'));
      else assert.ok(html.includes('data-site-reference-point'));
      if (id === 'DG-02') {
        assert.ok(html.includes(en ? 'Haiyin Pond' : '海印池'));
        for(const source of siteSources[id])assert.ok(html.includes(source.href.replaceAll('&','&amp;')));
      }
      if (id === 'DG-28') assert.ok(html.includes('Nalanda only'));
      if (id === 'DG-52') {
        assert.ok(html.includes(en ? 'Visit sequence' : '参访顺序'));
        assert.deepEqual(auditDirectory().rows.find(row=>row.id===id).guideLanguages,['zh','en']);
        assert.ok(html.includes('https://www.koyasan.or.jp/en/meguru/'));
      }
      if (id === 'DG-01') assert.ok(html.includes('/guide/huazang'));
    }
  }
});

test('six bilingual heritage introductions cite the exact scope of their source record and preserve archive navigation', async () => {
  const app = createMonasteryEntry({fetch: () => new Response(null,{status:404})}, {enabled:true});
  for (const [id, heritage, zh, en] of [
    ['DG-04','1279','佛光寺东大殿','East Hall of Foguang Temple'],
    ['DG-18','912','宝顶山','Baodingshan'], ['DG-19','707','红宫和白宫','Red and White Palaces'],
    ['DG-28','1502','仅覆盖那烂陀','cover Nalanda'], ['DG-32','666','阿育王柱','commemorative pillar'],
    ['DG-49','592','方形台地','square terraces'],
  ]) {
    for (const lang of ['zh','en']) {
      const html = await (await app.fetch(new Request('https://local.invalid/monastery/earth/sites/' + id + '?view=text&lang=' + lang))).text();
      assert.ok(html.includes(lang === 'en' ? en : zh));
      assert.ok(html.includes('href="#source-UNESCO-WHC-' + heritage + '"'));
      assert.ok(html.includes('id="source-UNESCO-WHC-' + heritage + '"'));
      assert.ok(html.includes('href="https://whc.unesco.org/en/list/' + heritage + '/"'));
      assert.ok(html.includes('href="/monastery/earth?lang=' + lang + '&amp;view=text#' + id + '"'));
    }
  }
});

test('both archaeological prototypes distinguish heritage, map and on-site visitor information, while Koyasan labels the monastery itself', async () => {
  const app = createMonasteryEntry({fetch: () => new Response(null,{status:404})}, {enabled:true});
  for (const [site, heritage, visitor, publisher] of [
    ['DG-28','1502','https://tourism.bihar.gov.in/en/destinations/nalanda/nalanda-ka-khandahar','Department of Tourism, Government of Bihar'],
    ['DG-49','592','https://ticket.borobudurpark.com/en/borobudur-temple/','PT Taman Wisata Candi Borobudur, Prambanan &amp; Ratu Boko'],
  ]) {
    const html = await (await app.fetch(new Request('https://local.invalid/monastery/earth/sites/' + site + '?lang=en'))).text();
    for (const category of ['Heritage record','Institutional map reference','Visitor information']) {
      assert.ok(html.includes('<strong>' + category + '</strong>'));
    }
    for (const url of ['https://whc.unesco.org/en/list/' + heritage + '/', 'https://whc.unesco.org/en/list/' + heritage + '/maps/', visitor]) {
      assert.ok(html.includes('href="' + url + '"'));
    }
    assert.ok(html.includes(publisher));
    assert.ok(!html.includes('Official monastery site'));
  }
  const koyasan = await (await app.fetch(new Request('https://local.invalid/monastery/earth/sites/DG-52?lang=en'))).text();
  assert.ok(koyasan.includes('<strong>Official monastery site</strong> · Kongobu-ji'));
});

test('five route archives expose scoped map references, six bilingual fields and traceable visitor evidence',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const audit=auditDirectory();
  const ids=['DG-57','DG-59','DG-24','DG-30','DG-25'];
  for(const id of ids){
    const row=audit.rows.find(record=>record.id===id);
    const evidence=audit.ranked.find(record=>record.id===id).wayfindingEvidence;
    assert.equal(row.locationStatus,'source-referenced');
    assert.deepEqual(evidence.position,row.position);
    for(const lang of ['zh','en']){
      const response=await app.fetch(new Request('https://local.invalid/monastery/earth/sites/'+id+'?lang='+lang));
      assert.equal(response.status,200);
      const html=await response.text();
      assert.match(html,/id="walk-field-evidence"/);
      for(const key of ['map','terrain','path','outline','height','access']){
        assert.ok(html.includes('data-walk-field="'+key+'"'));
        assert.ok(html.includes(evidence[key][lang]));
        for(const reference of evidence[key].sources){
          assert.ok(html.includes('href="#source-'+reference+'"')&&html.includes('id="source-'+reference+'"'));
        }
      }
      assert.ok(html.includes(String(row.position.latitude))&&html.includes(String(row.position.longitude)));
      if(id==='DG-25')assert.ok(evidence.height[lang].includes('50')&&evidence.height[lang].includes('55'));
      if(id==='DG-24')assert.ok(evidence.height[lang].includes('50')&&evidence.height[lang].includes('108'));
      if(['DG-30','DG-57'].includes(id))assert.match(html,/openstreetmap\.org\/copyright/);
    }
  }
  const sourceIndex={...siteSources,'DG-57':siteSources['DG-57'].filter(s=>s.id!=='songgwangsa-map')};
  const invalid=auditDirectory(sites,sourceIndex);
  assert.ok(invalid.structuralErrors);
  assert.ok(invalid.rows.find(row=>row.id==='DG-57').issues.some(issue=>issue.field==='position.sourceId'));
});

test('regional review retains source components and keeps Lhasa at regional scope',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const expected=[
    ['DG-04','1279-001','1279',39+1/60+50/3600,113+33/60+48/3600],
    ['DG-18','912-001','912',29.75,105+47/60],
    ['DG-19','707-001','707',null,null],
    ['DG-28','1502','1502',25+8/60+12/3600,85+26/60+38/3600],
    ['DG-32','666rev','666',27+28/60+8.004/3600,83+16/60+33.996/3600],
    ['DG-49','592-001','592',-(7+36/60+28.001/3600),110+12/60+13.9/3600],
  ];
  for(const [id,component,property,lat,lon] of expected){
    const point=sites.find(site=>site.id===id).position;
    if(lat===null)assert.equal(point,undefined);
    else{
      assert.equal(point.latitude,lat);assert.equal(point.longitude,lon);
      assert.equal(point.sourceId,'UNESCO-WHC-'+property+'-maps');
    }
    for(const lang of ['zh','en']){
      const response=await app.fetch(new Request('https://local.invalid/monastery/earth/sites/'+id+'?lang='+lang));
      const html=await response.text();
      assert.equal(response.status,200);
      assert(html.includes('data-regional-review') && html.includes(component));
      assert(html.includes('href="https://whc.unesco.org/en/list/'+property+'/maps/"'));
      if(id==='DG-19')assert(html.includes('707-002') && html.includes(lang==='en'?'regional label':'地区标记'));
    }
  }
});

test('first five archives keep a dated reference point, dimensional scope and pending survey fields',async()=>{
  const app=createMonasteryEntry({fetch:()=>new Response(null,{status:404})},{enabled:true});
  const fetch=path=>app.fetch(new Request('https://local.invalid'+path));
  const contract=await(await fetch('/monastery/earth/globe-contract.json')).json();
  const ranked=auditDirectory().ranked.slice(0,5);
  for(const row of ranked){
    const point=contract.sites.find(s=>s.siteId===row.id);
    assert.equal(point.horizontal.source.checkedOn,row.referenceCheckedOn);
    assert.equal(point.elevation.metres,null);
    assert.equal(point.elevation.verticalDatum,'unknown');
    const fields=row.wayfindingEvidence;
    assert.ok(fields.position.latitude===point.horizontal.latitude && fields.position.longitude===point.horizontal.longitude);
    for(const lang of ['en','zh']){
      const html=await(await fetch('/monastery/earth/sites/'+row.id+'?lang='+lang)).text();
      assert.ok(html.includes('datetime="'+row.referenceCheckedOn+'"'));
      for(const name of ['map','terrain','path','outline','height','access']){
        assert.ok(html.includes(fields[name][lang]));
        for(const source of fields[name].sources)assert.ok(html.includes('id="source-'+source+'"'));
      }
      if(row.id==='DG-71')assert.match(html,/117\.07368° W/);
    }
    for(const measurement of fields.measurements)assert.ok(row.sourceIds.includes(measurement.sourceId));
  }
});
