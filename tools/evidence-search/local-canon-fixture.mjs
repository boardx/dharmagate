// Explicit noncommercial, offline development fixture. No runtime authority is granted.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {PHRASE_SCOPE} from '../../apps/web/src/evidence-search/phrase-search.mjs';
import {sha256} from '../../apps/web/src/evidence-search/index.mjs';
import {readingModel} from '../../apps/web/src/tei-browser-reader.mjs';

export async function localCanonFixture(source) {
  const raw = await readFile(source, 'utf8');
  assert.equal(await sha256(raw), PHRASE_SCOPE.sourceSHA256);
  const reader = fileURLToPath(new URL('../canon/tei-reader.py', import.meta.url));
  const doc = JSON.parse(execFileSync('python', ['-c', [
    'import json, runpy, sys',
    'convert = runpy.run_path(sys.argv[1])["convert"]',
    'doc = convert(open(sys.argv[2],"rb").read(),"T/T08/T08n0251.xml",sys.argv[3],sys.argv[4])',
    'print(json.dumps(doc, ensure_ascii=False))'
  ].join('\n'), reader, source, '944932ce1bc632abc97a4a9c38e7db450d24b59f', PHRASE_SCOPE.commit]));
  assert.deepEqual(doc.qualityWarnings, []);
  assert.equal(await sha256(JSON.stringify(readingModel(doc))), PHRASE_SCOPE.readingSHA256);
  const encoded = JSON.stringify(doc);
  const id = PHRASE_SCOPE.unit, prefix = 'canon/' + PHRASE_SCOPE.commit + '/' + id + '/';
  const edition = {id, sourceCommit:PHRASE_SCOPE.commit, sourceSha256:PHRASE_SCOPE.sourceSHA256,
    readingSha256:PHRASE_SCOPE.readingSHA256, documentSha256:await sha256(encoded),
    rawKey:prefix+'source.xml', documentKey:prefix+'reading.json'};
  const approvalKey = 'canon/approvals/literal/T08n0251.json';
  const approval = {...edition, status:'active', revision:'offline-evaluation-only', literalIndex:true,
    unchangedShortSnippet:true, nonCommercial:true, noticeAndVersionAccessible:true, license:'CC BY-NC-SA 4.0',
    rag:false, embedding:false, training:false};
  const objects = new Map([[edition.rawKey,raw],[edition.documentKey,encoded],[approvalKey,JSON.stringify(approval)]]);
  const bucket = {async get(key) {
    if (!objects.has(key)) return null;
    const blob = new Blob([objects.get(key)]);
    return {size:blob.size, body:blob.stream()};
  }};
  return {raw,doc,id,edition,approvalKey,objects,bucket};
}
