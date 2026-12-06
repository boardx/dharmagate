import {build} from 'esbuild';
import {copyFile, mkdir, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const desktop = resolve(import.meta.dirname, '..');
const repo = resolve(process.env.DG_DESKTOP_WEB_ROOT || join(desktop, '..', '..'));
const web = join(repo, 'apps', 'web');
const output = join(desktop, 'runtime');

await rm(output, {recursive: true, force: true});
await mkdir(output);
const runtime = join(output, 'web.mjs');
await build({
  entryPoints: [join(desktop, 'src', 'web-runtime.mjs')],
  outfile: runtime,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  alias: {'@dg-web': join(web, 'src')},
  nodePaths: [join(desktop, 'node_modules')],
  legalComments: 'linked',
});
await copyFile(join(web, 'data', 'practice-research.json'), join(output, 'practice-research.json'));
const {sites} = await import(pathToFileURL(runtime));
const fields = value => String(value ?? '').replace(/[\r\n\t]+/g, ' ');
await writeFile(join(output, 'places.tsv'), sites.map(site =>
  [site.id, site.name, site.english].map(fields).join('\t')).join('\n') + '\n');
console.log('Desktop web runtime bundled with '+sites.length+' catalogue records.');
