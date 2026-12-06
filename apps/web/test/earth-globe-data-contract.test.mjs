import test from 'node:test';
import assert from 'node:assert/strict';
import {globeContractPath, globeSiteRecord, createGlobeAssetReader, globeAssetKinds} from '../src/earth/globe-data-contract.mjs';
import {createMonasteryEntry} from '../src/earth/monastery-entry.mjs';

const base = {fetch: () => new Response('upstream', {status: 404})};
const request = (method='GET') => new Request('https://preview.test'+globeContractPath,{method});

test('opt-in directory route preserves IDs, provenance, absent coordinates and unknown heights', async () => {
  const app = createMonasteryEntry(base, {enabled:true});
  const response = await app.fetch(request(),{}, {});
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  const {sites, sources, coordinates} = await response.json();
  assert.deepEqual(coordinates.order, ['longitude','latitude']);
  assert.equal(coordinates.renderEllipsoid,'WGS84');
  assert.deepEqual(sites.map(s=>s.siteId).sort(),Array.from({length:81},(_,i)=>'DG-'+String(i+1).padStart(2,'0')));
  const known = sites.filter(s=>s.horizontal.status==='source-referenced');
  assert.deepEqual(known.map(s=>s.siteId).sort(),['DG-01','DG-02','DG-04','DG-05','DG-06','DG-07','DG-08','DG-10','DG-11','DG-12','DG-13','DG-14','DG-15','DG-16','DG-17','DG-18','DG-20','DG-21','DG-23','DG-24','DG-25','DG-26','DG-27','DG-28','DG-29','DG-30','DG-31','DG-32','DG-33','DG-35','DG-36','DG-37','DG-38','DG-39','DG-40','DG-41','DG-42','DG-43','DG-44','DG-45','DG-46','DG-47','DG-48','DG-49','DG-50','DG-51','DG-52','DG-53','DG-54','DG-55','DG-56','DG-57','DG-58','DG-59','DG-60','DG-61','DG-62','DG-63','DG-64','DG-65','DG-66','DG-67','DG-68','DG-69','DG-70','DG-71','DG-72','DG-73','DG-74','DG-75','DG-76','DG-77','DG-78','DG-80']);
  for (const [siteId, latitude, longitude, sourceId] of [
    ['DG-60',47+12/60+13/3600,102+50/60+27/3600,'erdene-summary'],
    ['DG-64',55.28819,-3.18796,'samyeling-map'],
    ['DG-65',52.63569,13.302834,'frohnau-map'],
    ['DG-66',43.43055,10.56091,'pomaia-map'],
    ['DG-67',36.93902,-3.38562,'oseling-map'],
    ['DG-68',47.43659,8.80269,'rikon-osm'],
    ['DG-69',39.13492,-123.15746,'talmage-map'],
    ['DG-63',51.79221,-0.52152,'amaravati-map'],
    ['DG-53',36.05569,136.35607,'eiheiji-osm'],
    ['DG-54',34+54/60+50/3600,135+48/60+27/3600,'manpukuji-map'],
    ['DG-55',35.3320244,139.5552687,'kenchoji-map'],
    ['DG-56',35+4/60+14.46/3600,135+50/60+29.02/3600,'UNESCO-WHC-688-maps'],
    ['DG-58',35.801672,128.098711,'haeinsa-map'],
    ['DG-70',36.2335,-121.5503,'tassajara-location'],
    ['DG-72',48.07687,-117.14213,'newport-map'],
    ['DG-73',42+27.07/60,-(72+7.47/60),'ims-coordinates'],
    ['DG-74',50.43143,-120.18494,'birken-osm'],
    ['DG-75',-23.5856617,-46.8824662,'zulai-map'],
    ['DG-76',-(29+29/60+30.840/3600),-(50+44/60+25.836/3600),'khadro-ling-wikidata'],
    ['DG-16',29.68738,121.21745,'xuedou-map'],
    ['DG-44',16.81389,96.15697,'mahasi-map'],
    ['DG-48',21+9/60+11.22/3600,106+42/60+55.69/3600,'yentu-components'],
    ['DG-50',5.39972,100.27389,'kekloksi-osm'],
    ['DG-51',1.36124,103.83627,'brighthill-map'],
    ['DG-45',19+53/60+20.004/3600,102+7/60+59.988/3600,'UNESCO-WHC-479'],
    ['DG-46',13.44146,103.85894,'bayon-map'],
    ['DG-47',16.43855,107.57299,'tuhieu-location'],
    ['DG-26',25+22/60+51/3600,83+1/60+28/3600,'UNESCO-WHC-927-maps'],
    ['DG-40',9.35394,99.185,'suan-hermitage-map'],
    ['DG-43',21.148889,94.884444,'bagan-component-one'],
    ['DG-62',44.999555,1.061211,'dhagpo-contact'],
    ['DG-02',29.987683,122.382349,'puji-dila'],
    ['DG-12',29.096806,115.573892,'yunju-dila'],
    ['DG-27',26.739155556,83.890525,'kushinagar-nma'],
    ['DG-33',27.721111111,85.364166667,'boudha-whc'],
    ['DG-37',6.99749,80.17262,'nissarana-map'],
    ['DG-41',19.5292117,98.0816168,'tam-wua-map'],
    ['DG-21',21.99191,100.80495,'zongfo-osm'],
    ['DG-31',34.05655,77.66675,'thiksey-osm'],
    ['DG-35',8+20/60,80+23/60,'anuradhapura-maps'],
    ['DG-38',18.7831,98.95258,'umong-osm'],
    ['DG-42',14+20/60+52.008/3600,100+33/60+38.016/3600,'ayutthaya-maps'],
  ]) {
    const {horizontal} = known.find(site=>site.siteId===siteId);
    assert.deepEqual([horizontal.latitude,horizontal.longitude,horizontal.source.id], [latitude,longitude,sourceId]);
  }
  for (const {horizontal: p} of known) {
    assert.ok(Math.abs(p.longitude)<=180 && Math.abs(p.latitude)<=90);
    assert.match(p.source.href,/^https:\/\//);
  }
  for(const s of sites.filter(s=>s.horizontal.status==='missing')){
    assert.equal(s.horizontal.longitude,null);
    assert.equal(s.horizontal.latitude,null);
  }
  assert.ok(sites.every(s=>s.elevation.metres===null && s.elevation.verticalDatum==='unknown'));
  assert.deepEqual(sources.assets,[]);
  assert.equal(await (await app.fetch(request('HEAD'),{},{})).text(),'');
  assert.equal((await app.fetch(request('POST'),{},{})).status,404);
  assert.equal((await createMonasteryEntry(base).fetch(request(),{},{})).status,404);
  const existing = createMonasteryEntry({fetch:()=>new Response('existing')},{enabled:true});
  assert.equal(await (await existing.fetch(request(),{},{})).text(),'existing');
});

test('zero, negative and unreferenced coordinates and heights retain their meanings',()=>{
  const sources = {fixture:[{id:'field',title:'synthetic test',href:'https://example.test/field'}]};
  const point = {longitude:0,latitude:-5,sourceId:'field',elevation:{metres:0,sourceId:'field'}};
  const record = () => globeSiteRecord({id:'fixture',position:point},sources);
  assert.equal(record().horizontal.longitude,0);
  assert.equal(record().elevation.metres,0);
  assert.equal(record().elevation.verticalDatum,'unknown');
  point.elevation.metres=-12;
  point.elevation.verticalDatum='fixture vertical datum';
  assert.equal(record().elevation.metres,-12);
  assert.equal(record().elevation.verticalDatum,'fixture vertical datum');
  point.sourceId='missing';point.elevation.sourceId='missing';
  assert.equal(record().horizontal.status,'unresolved-source');
  assert.equal(record().horizontal.latitude,null);
  assert.equal(record().elevation.metres,null);
  point.latitude=91;
  assert.equal(record().horizontal.status,'invalid');
});

test('each provider reads only the registered site and kind and rechecks rights and dependent assets',async()=>{
  const siteId='DG-01';
  for(const kind of globeAssetKinds){
    const assetId='fixture-'+kind;
    const grant=id=>({assetId:id,rightsVersion:1,status:'approved',expiresAt:null,
      evidence:{snapshotSha256:'b'.repeat(64),reviewedBy:'synthetic-fixture'},
      permissions:{public_display:'allowed'}});
    const grants=new Map([[assetId,grant(assetId)],['fixture-texture',grant('fixture-texture')]]);
    let withdraw=false, loads=0;
    const asset={siteId,assetId,kind,sourceId:'fixture-source',dependencyIds:['fixture-texture'],
      load:async()=>{loads++;if(withdraw)grants.delete('fixture-texture');return 'synthetic asset';}};
    const read=createGlobeAssetReader({assets:[asset],ledger:{getCurrent:id=>grants.get(id)}});
    assert.equal(await read({siteId,assetId,kind}),'synthetic asset');
    await assert.rejects(read({siteId:'DG-02',assetId,kind}),/CONTENT_NOT_AVAILABLE/);
    await assert.rejects(read({siteId,assetId,kind:'unknown'}),/CONTENT_NOT_AVAILABLE/);
    withdraw=true;
    await assert.rejects(read({siteId,assetId,kind}),/CONTENT_NOT_AVAILABLE/);
    await assert.rejects(read({siteId,assetId,kind}),/CONTENT_NOT_AVAILABLE/);
    assert.equal(loads,2);
  }
});

test('directory and globe agree on source notation, stored coordinates and survey accuracy',async()=>{
  const app=createMonasteryEntry(base,{enabled:true});
  const {sites}=await (await app.fetch(request(),{},{})).json();
  for(const {siteId,archive,horizontal:point} of sites){
    for(const lang of ['zh','en']){
      const html=await (await app.fetch(new Request('https://preview.test'+archive+'?lang='+lang),{},{})).text();
      assert.equal(point.surveyAccuracyMetres,null,siteId);
      assert.equal(html.includes('data-survey-accuracy="unrecorded"'),point.status==='source-referenced',siteId);
      if(!point.source)continue;
      assert.ok(html.includes('id="source-'+point.source.id+'"'),siteId);
      assert.ok(html.includes('href="'+point.source.href.replaceAll('&','&amp;')+'"'),siteId);
      if(point.listing){
        assert.ok(html.includes(point.listing.description[lang].replaceAll('&','&amp;')),siteId);
        if(point.listing.component)assert.ok(html.includes(point.listing.latitudeText+' / '+point.listing.longitudeText),siteId);
      }else assert.ok(html.includes(point.latitude+', '+point.longitude),siteId);
    }
  }
  const anuradhapura=sites.find(s=>s.siteId==='DG-35').horizontal;
  assert.deepEqual([anuradhapura.listing.component,anuradhapura.listing.latitudeText,anuradhapura.listing.longitudeText],
    ['200','N8 19 60','E80 22 60']);
  assert.deepEqual([anuradhapura.latitude,anuradhapura.longitude],[8+20/60,80+23/60]);
  const dazu=sites.find(s=>s.siteId==='DG-18').horizontal;
  assert.deepEqual([dazu.listing.latitudeText,dazu.listing.longitudeText],['N29 45','E105 47']);
  assert.equal(sites.find(s=>s.siteId==='DG-19').horizontal.listing,null);
  assert.equal(globeSiteRecord({id:'DG-18',position:{latitude:0,longitude:0,sourceId:dazu.source.id}}).horizontal.listing,null);
});
