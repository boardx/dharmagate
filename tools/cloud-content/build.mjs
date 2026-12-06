// Check the portable reader's source and browser assets before integration.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = new URL('../../apps/web/src/', import.meta.url);
const files = [
  'discovery-shell.mjs',
  'full-canon-library.mjs',
  'canon-reader-factory.mjs',
  'emei-route-reading.mjs',
  'canon-license-display.mjs',
  'canon-first-batch.mjs',
  'canon-original-mirror.mjs',
  'canon-annotation-browser.mjs',
  'canon-tree.mjs',
  'canon-annotation-links.mjs',
  'tei-browser-reader.mjs',
  'canon-theme-fix.mjs',
  'canon-experience/worker.mjs',
  'canon-experience/client.js',
  'canon-experience/reading.css',
];
const inputs = [];
for (const name of files) {
  const file = new URL(name, root);
  const bytes = await readFile(file);
  if (!name.endsWith('.css')) {
    const result = spawnSync(process.execPath, ['--check', fileURLToPath(file)], {stdio: 'inherit'});
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
  inputs.push({
    path: 'apps/web/src/' + name,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

// Loading both server factories also resolves their static module dependencies.
await import('../../apps/web/src/full-canon-library.mjs');
await import('../../apps/web/src/canon-reader-factory.mjs');
console.log(JSON.stringify({
  kind: 'portable-content-source-check', node: process.version, inputs,
  productionBundle: false, deploymentReady: false, privateCorpusUsed: false,
}));
