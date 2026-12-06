import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,symlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startGlobePreview} from './globe-preview.mjs';

test('preview serves recovered routes and an explicit local SDK on loopback',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'globe-server-')),root=join(folder,'sdk');await mkdir(root);await mkdir(join(root,'Assets'));
  await writeFile(join(root,'Cesium.js'),'// static server fixture');await writeFile(join(folder,'outside.txt'),'private fixture');
  await symlink(join(folder,'outside.txt'),join(root,'Assets','escape.txt'));
  const preview=await startGlobePreview({build:root});t.after(async()=>{await preview.close();await rm(folder,{recursive:true,force:true});});
  const get=(path,init)=>fetch(preview.origin+path,init);
  assert.match(preview.origin,/^http:\/\/127\.0\.0\.1:/);
  const doc=await(await get('/preview/globe?lang=en')).text();
  assert.match(doc,/World|Earth preview/);assert.equal(JSON.parse(/id="data">([^<]+)/.exec(doc)[1]).sites.length,81);
  assert.equal(await(await get('/local-cesium/Cesium.js')).text(),'// static server fixture');
  assert.equal((await get('/local-cesium/Assets/escape.txt')).status,404);
  assert.equal((await get('/local-cesium/index.cjs')).status,404);
  assert.equal((await get('/local-cesium/Assets%2F..%2FCesium.js')).status,404);
  assert.equal((await get('/preview/globe',{method:'POST'})).status,405);
  assert.equal((await get('/monastery/earth/sites/DG-01?lang=en')).status,200);
  assert.match(await(await get('/preview/globe/local-map.js')).text(),/viewer.camera.flyTo/);
});
