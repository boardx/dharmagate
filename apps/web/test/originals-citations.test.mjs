import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createOriginalsApplication} from '../src/originals-application.mjs';
import {indexCitations, originalsCatalog} from '../src/originals-citations.mjs';

const books = JSON.parse(await readFile(new URL('../data/originals-catalogue.json',import.meta.url)));
const app = createOriginalsApplication({books});
const request = path => new Request('https://local.invalid'+path);

test('every institutional canvas resolves to its own book, volume, page, asset and source', async () => {
  const catalog = await originalsCatalog(books);
  const index = await indexCitations(catalog);
  for (const book of books) {
    for (const [i, frame] of book.frames.entries()) {
      const row = index.read(index.pathFor(book.id+'-'+(i+1)));
      assert.deepEqual(row.fragment.locator,{kind:'page',value:i+1});
      assert.equal(row.fragment.assetSha256,frame.sha256);
      assert.equal(row.asset.sourceImageUrl,frame.sourceImageUrl);
      assert.equal(row.fragment.volumeId,book.volumes.find(v=>v.startPage<=i+1 && i+1<=v.endPage).id);
      assert.equal(row.source.sourceUrl,book.sourceUrl);
      assert.equal(row.edition.id,book.id);
      assert.equal(row.work.author,null);
      assert.equal(row.work.date,null);
      assert.equal(row.asset.institutionMasterSha256,null);
    }
  }
  assert.equal(catalog.works.length,2);
  assert.notEqual(catalog.editions[0].workId,catalog.editions[1].workId);
});

test('reader citation is human-readable, exports JSON and never rebinds a superseded image sequence',async()=>{
  const book=books[1], reader='/canon/originals/'+book.id+'?page=66';
  const html=await (await app.fetch(request(reader))).text();
  const path=html.match(/id="original-citation" href="([^"]+)"/)[1];
  const record=await (await app.fetch(request(path+'?format=json'))).json();
  assert.equal(record.fragment.readerUrl,reader);
  assert.match(await (await app.fetch(request(path))).text(),/機構頁序/);
  assert.equal(record.asset.sha256,book.frames[65].sha256);
  const updated=structuredClone(books);
  updated[1].frames.reverse();
  assert.equal((await createOriginalsApplication({books:updated}).fetch(request(path))).status,404);
});

test('synthetic translations can cite the same work independently by paragraph or timecode',async()=>{
  const catalog={works:[{id:'synthetic',title:'合成作品',author:null,date:null}],sources:[],editions:[],assets:[],fragments:[]};
  const samples=[['a','合成譯甲',{kind:'paragraph',value:'p09'}],['b','合成譯乙',{kind:'timecode',start:9,end:11}]];
  for(const [id,text,locator] of samples){
    const sha256=createHash('sha256').update(text).digest('hex');
    catalog.sources.push({id,sourceUrl:'https://example.invalid/'+id});
    catalog.editions.push({id,workId:'synthetic',sourceId:id,contentVersion:'r1',language:'zh',
      translator:'合成譯者'+id,catalogueLinks:[],volumes:[{id:'vol'}]});
    catalog.assets.push({id,editionId:id,sourceId:id,contentVersion:'r1',sha256});
    catalog.fragments.push({id,editionId:id,volumeId:'vol',assetId:id,assetSha256:sha256,contentVersion:'r1',locator});
  }
  const index=await indexCitations(catalog);
  assert.notEqual(index.pathFor('a'),index.pathFor('b'));
  for(const [id,text,locator] of samples){
    const record=index.read(index.pathFor(id));
    assert.equal(record.work.id,'synthetic');
    assert.equal(record.edition.translator,'合成譯者'+id);
    assert.equal(record.asset.sha256,createHash('sha256').update(text).digest('hex'));
    assert.deepEqual(record.fragment.locator,locator);
  }
  const updated=structuredClone(catalog);
  updated.fragments[0].locator.value='p10';
  assert.equal((await indexCitations(updated)).read(index.pathFor('a')),undefined);
  catalog.editions.push({...catalog.editions[0],id:'a2',contentVersion:'r2',previousEditionId:'a'});
  await indexCitations(catalog);
  catalog.editions[0].previousEditionId='a2';
  await assert.rejects(indexCitations(catalog),/history/);
});

test('two explicitly attributed synthetic translations open from separate reader pages',async()=>{
  const translations=books.map((book,i)=>{
    const title='合成譯本'+i;
    const sha256=createHash('sha256').update(title).digest('hex');
    return {id:book.id,title,workIdentity:{id:'synthetic',title:'合成母作',author:null,date:null},
      translator:'合成譯者'+i,versionLabel:title,attribution:'Synthetic fixture',processing:'Synthetic test asset',
      sourceUrl:'https://example.invalid/source-'+i,licenseLabel:'Synthetic fixture',licenseUrl:'https://example.invalid/terms',
      frames:[{id:'f1',bytes:Buffer.byteLength(title),width:1,height:1,sha256,
        storageKey:'canon-originals/v1/'+sha256+'.jpg',imageUrl:'/canon/originals/image/'+sha256+'.jpg'}]};
  });
  const reader=createOriginalsApplication({books:translations});
  const paths=[];
  for(const book of translations){
    const html=await (await reader.fetch(request('/canon/originals/'+book.id+'?page=1'))).text();
    const path=html.match(/id="original-citation" href="([^"]+)"/)[1];
    const row=await (await reader.fetch(request(path+'?format=json'))).json();
    assert.equal(row.work.id,'synthetic');
    assert.equal(row.edition.translator,book.translator);
    assert.equal(row.asset.sha256,book.frames[0].sha256);
    paths.push(path);
  }
  assert.notEqual(...paths);
});
