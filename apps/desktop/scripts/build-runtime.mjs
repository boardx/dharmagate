import {build} from 'esbuild';
import {copyFile, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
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

// Compactly localize Global20 research archive (20 masters + 771 catalogue + 118 media = 909 records)
let researchArchive = {masters: [], records: []};
try {
  const g20Path = join(repo, 'research', 'global20', '20人现行总目录_G20-I1.json');
  const g20 = JSON.parse(await readFile(g20Path, 'utf8'));
  const masters = (g20.coverage_matrix || []).map(m => ({
    id: String(m.person_id || ''),
    name: String(m.person || ''),
    tradition: String(m.region_tradition || ''),
    status: String(m.global20_status || ''),
    catalogueCount: Number(m.same_edition_deduplicated_rows || m.legacy_catalogue_rows || 0),
    mediaCount: Number(m.current_media_metadata_rows || 0),
  }));
  const catRecords = (g20.catalogue_records || []).map(r => ({
    id: `g20:${r.record_id}`,
    personId: String(r.person_id || ''),
    person: String(r.person || ''),
    title: String(r.title || ''),
    type: String(r.record_type || '文献'),
    lang: String(r.language || r.original_language || ''),
    date: String(r.date_display || r.date_as_source || ''),
    rights: String(r.rights_display || r.rights || ''),
  }));
  const mediaRecords = (g20.media_records || []).map(r => ({
    id: `g20m:${r.record_id}`,
    personId: String(r.person_id || ''),
    person: String(r.person || ''),
    title: String(r.title || ''),
    type: String(r.format_as_source || '影音'),
    lang: String(r.original_language_display || r.language || ''),
    date: String(r.event_date_display || r.date_display || ''),
    rights: String(r.rights_display || r.rights || ''),
  }));
  researchArchive = {masters, records: [...catRecords, ...mediaRecords]};
} catch {}
await writeFile(join(output, 'research-archive.json'), JSON.stringify(researchArchive));

const {sites} = await import(pathToFileURL(runtime));
const fields = value => String(value ?? '').replace(/[\r\n\t]+/g, ' ');
await writeFile(join(output, 'places.tsv'), sites.map(site =>
  [site.id, site.name, site.english].map(fields).join('\t')).join('\n') + '\n');
console.log(`Desktop web runtime bundled with ${sites.length} sites and ${researchArchive.masters.length + researchArchive.records.length} research archive records.`);
