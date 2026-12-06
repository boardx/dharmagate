import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const path=relative=>fileURLToPath(new URL(relative,import.meta.url));
const license=await readFile(path('../node_modules/three/LICENSE'),'utf8');
await build({
  entryPoints:[path('../src/earth/builder-client.mjs')],
  outfile:path('../dist/earth-yard/editor.js'),
  bundle:true,
  format:'esm',
  minify:true,
  banner:{js:'/*! Three.js\n'+license+'*/'},
});
