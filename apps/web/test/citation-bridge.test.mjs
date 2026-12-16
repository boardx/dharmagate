import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CITATION_CONTRACT_VERSION,
  enrichEvidenceSearchResponse,
} from '../src/evidence-search/citation-bridge.mjs';

const SEARCH_URL = 'https://dharmagate.us/api/evidence-search/search';

function makeJsonResponse(body, { status = 200, headers = {} } = {}) {
  const serialized = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(serialized, {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

test('enrichEvidenceSearchResponse enriches POST /api/evidence-search/search 200 JSON while preserving all original fields', async () => {
  const sourceCommit = '1'.repeat(40);
  const sourceSha256 = '2'.repeat(64);
  const segmentSha256 = '3'.repeat(64);

  const syntheticPayload = {
    query: '五蘊皆空',
    total: 2,
    tookMs: 14,
    items: [
      {
        rank: 1,
        score: 0.98,
        snippet: '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。',
        citation: {
          editionId: 'T08n0251',
          locator: '0848c06',
          readURL: '/canon/zh?unit=T08n0251#0848c06',
          sourceCommit,
          sourceSha256,
          segmentSha256,
        },
      },
      {
        rank: 2,
        score: 0.91,
        snippet: '眾因緣生法，我說即是無（空），亦為是假名，亦是中道義。',
        citation: {
          editionId: 'T30n1564',
          locator: '0033b11',
        },
      },
    ],
  };

  const request = new Request(SEARCH_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: '五蘊皆空' }),
  });
  const response = makeJsonResponse(syntheticPayload, {
    headers: {
      'x-dharmagate-trace': 'synthetic-trace-001',
      'cache-control': 'no-store',
      'content-length': '999',
    },
  });

  const enriched = await enrichEvidenceSearchResponse(request, response);

  assert.notEqual(enriched, response);
  assert.equal(enriched.status, 200);
  assert.equal(enriched.headers.get('x-dharmagate-trace'), 'synthetic-trace-001');
  assert.equal(enriched.headers.get('cache-control'), 'no-store');
  assert.equal(enriched.headers.get('content-length'), null);

  const data = await enriched.json();

  // Top-level contract version & original metadata preserved
  assert.equal(data.citationContractVersion, CITATION_CONTRACT_VERSION);
  assert.equal(data.citationContractVersion, '1.0');
  assert.equal(data.query, '五蘊皆空');
  assert.equal(data.total, 2);
  assert.equal(data.tookMs, 14);
  assert.equal(data.items.length, 2);

  // Item 0: original fields preserved 100% (deploy-cloud.mjs smoke compatibility)
  const item0 = data.items[0];
  assert.equal(item0.rank, 1);
  assert.equal(item0.score, 0.98);
  assert.equal(
    item0.snippet,
    '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。'
  );
  assert.equal(item0.citation.editionId, 'T08n0251');
  assert.equal(item0.citation.locator, '0848c06');
  assert.equal(item0.citation.readURL, '/canon/zh?unit=T08n0251#0848c06');

  // Item 0: unifiedCitation populated and verified
  assert.equal(item0.unifiedCitation.verified, true);
  assert.equal(item0.unifiedCitation.editionId, 'T08n0251');
  assert.equal(item0.unifiedCitation.title, '般若波羅蜜多心經');
  assert.equal(item0.unifiedCitation.translator, '唐 三藏法師玄奘譯');
  assert.equal(item0.unifiedCitation.locator, '0848c06');
  assert.equal(item0.unifiedCitation.sourceOrigin, 'cloud_r2');
  assert.equal(
    item0.unifiedCitation.deepLinks.canon,
    `/canon/zh?unit=T08n0251&sourceCommit=${sourceCommit}&sourceSha=${sourceSha256}&lineSha=${segmentSha256}#0848c06`
  );
  assert.equal(
    item0.unifiedCitation.deepLinks.practiceChant,
    '/practice/chant?unit=T08n0251'
  );
  assert.equal(
    item0.unifiedCitation.deepLinks.explore,
    '/explore?kind=person&entity=xuanzang'
  );
  assert.equal(
    item0.unifiedCitation.deepLinks.monastery,
    '/monastery?site=DG-28'
  );
  assert.equal(
    item0.unifiedCitation.deepLinks.media,
    '/films?topic=xuanzang&unit=T08n0251'
  );

  // Item 1: nested citation without readURL still gets full web deepLinks
  const item1 = data.items[1];
  assert.equal(item1.rank, 2);
  assert.equal(item1.citation.editionId, 'T30n1564');
  assert.equal(item1.unifiedCitation.verified, true);
  assert.equal(
    item1.unifiedCitation.deepLinks.canon,
    '/canon/zh?unit=T30n1564#0033b11'
  );
  assert.equal(
    item1.unifiedCitation.deepLinks.explore,
    '/explore?kind=school&entity=madhyamaka'
  );
  assert.equal(
    item1.unifiedCitation.deepLinks.monastery,
    '/monastery?site=DG-28'
  );
});

test('enrichEvidenceSearchResponse flags unverified, empty-quote, and invalid-editionId items without fabricating', async () => {
  const syntheticPayload = {
    items: [
      {
        rank: 1,
        snippet: '   ',
        citation: {
          editionId: 'T08n0251',
          locator: '0848c06',
        },
      },
      {
        rank: 2,
        snippet: '某段無效出處文字',
        citation: {
          editionId: 'NOT-VALID-ID',
          locator: '0001a01',
        },
      },
      {
        rank: 3,
        snippet: '色即是空，空即是色。',
        citation: {
          editionId: 'T08n0251',
          locator: '0848c08',
          verified: false,
        },
      },
    ],
  };

  const request = new Request(SEARCH_URL, { method: 'POST' });
  const response = makeJsonResponse(syntheticPayload);

  const enriched = await enrichEvidenceSearchResponse(request, response);
  const data = await enriched.json();

  assert.equal(data.citationContractVersion, '1.0');
  assert.equal(data.items.length, 3);

  // Empty quote -> verified: false, quote stays empty
  assert.equal(data.items[0].citation.editionId, 'T08n0251');
  assert.equal(data.items[0].unifiedCitation.verified, false);
  assert.equal(data.items[0].unifiedCitation.quote, '');

  // Invalid editionId -> verified: false, all deepLinks null
  assert.equal(data.items[1].citation.editionId, 'NOT-VALID-ID');
  assert.equal(data.items[1].unifiedCitation.verified, false);
  assert.equal(data.items[1].unifiedCitation.editionId, '');
  assert.deepEqual(data.items[1].unifiedCitation.deepLinks, {
    canon: null,
    practiceChant: null,
    explore: null,
    monastery: null,
    media: null,
  });

  // Explicit verified: false -> stays false
  assert.equal(data.items[2].unifiedCitation.verified, false);
});

test('enrichEvidenceSearchResponse passes through non-matching paths, methods, statuses, and non-JSON by identity', async () => {
  // Wrong path
  const wrongPathReq = new Request('https://dharmagate.us/api/evidence-search/health', {
    method: 'POST',
  });
  const wrongPathRes = makeJsonResponse({ items: [] });
  assert.equal(
    await enrichEvidenceSearchResponse(wrongPathReq, wrongPathRes),
    wrongPathRes
  );

  // Wrong method (GET)
  const getReq = new Request(SEARCH_URL, { method: 'GET' });
  const getRes = makeJsonResponse({ items: [] });
  assert.equal(await enrichEvidenceSearchResponse(getReq, getRes), getRes);

  // Non-200 status (500)
  const postReq = new Request(SEARCH_URL, { method: 'POST' });
  const errRes = makeJsonResponse({ error: 'upstream error' }, { status: 500 });
  assert.equal(await enrichEvidenceSearchResponse(postReq, errRes), errRes);

  // Non-200 status (400)
  const badReqRes = makeJsonResponse({ error: 'bad request' }, { status: 400 });
  assert.equal(await enrichEvidenceSearchResponse(postReq, badReqRes), badReqRes);

  // Non-JSON content-type
  const textRes = new Response('plain text', {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
  assert.equal(await enrichEvidenceSearchResponse(postReq, textRes), textRes);
});

test('enrichEvidenceSearchResponse safely returns original payload on malformed JSON or non-array items', async () => {
  const postReq = new Request(SEARCH_URL, { method: 'POST' });

  // Malformed JSON
  const malformedRes = makeJsonResponse('{not-valid-json');
  const malformedOut = await enrichEvidenceSearchResponse(postReq, malformedRes);
  assert.equal(malformedOut, malformedRes);
  assert.equal(await malformedOut.text(), '{not-valid-json');

  // Non-array items
  const nonArrayRes = makeJsonResponse({ ok: true, items: { count: 0 } });
  const nonArrayOut = await enrichEvidenceSearchResponse(postReq, nonArrayRes);
  assert.equal(nonArrayOut, nonArrayRes);
  assert.deepEqual(await nonArrayOut.json(), { ok: true, items: { count: 0 } });
});
