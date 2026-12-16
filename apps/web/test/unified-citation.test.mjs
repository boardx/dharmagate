import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KNOWN_TAISHO_EDITIONS,
  isValidEditionId,
  normalizeCitation,
  buildCrossModuleLinks,
  formatCitationLabel,
  mergeEvidenceHits,
} from '../src/unified-citation.mjs';

const TWELVE_EDITIONS = [
  'T01n0008',
  'T08n0235',
  'T08n0251',
  'T12n0366',
  'T15n0602',
  'T16n0677',
  'T17n0784',
  'T22n1429',
  'T24n1484',
  'T30n1564',
  'T30n1568',
  'T32n1666',
];

test('normalizeCitation normalizes local SQLite canon hit into strict frozen schema', () => {
  const rawSqliteHit = {
    id: 'T08n0251',
    title: '般若波羅蜜多心經',
    author: '唐 三藏法師玄奘譯',
    locator: '第 1 段',
    snippet: '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。',
    online_url: 'https://dharmagate.us/canon/zh?unit=T08n0251',
  };

  const citation = normalizeCitation(rawSqliteHit, { surface: 'desktop' });

  assert.equal(Object.isFrozen(citation), true);
  assert.equal(Object.isFrozen(citation.deepLinks), true);
  assert.deepEqual(Object.keys(citation), [
    'editionId',
    'title',
    'translator',
    'locator',
    'quote',
    'sourceOrigin',
    'verified',
    'deepLinks',
  ]);
  assert.equal(citation.editionId, 'T08n0251');
  assert.equal(citation.title, '般若波羅蜜多心經');
  assert.equal(citation.translator, '唐 三藏法師玄奘譯');
  assert.equal(citation.locator, '第 1 段');
  assert.equal(
    citation.quote,
    '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。'
  );
  assert.equal(citation.sourceOrigin, 'local_sqlite');
  assert.equal(citation.verified, true);
  assert.equal(
    citation.deepLinks.canon,
    'dharmagate://tab/canon?unit=T08n0251&locator=%E7%AC%AC%201%20%E6%AE%B5'
  );
  assert.equal(
    citation.deepLinks.monastery,
    'dharmagate://tab/monastery?site=DG-28'
  );

  // Idempotent when passed through normalizeCitation again.
  const renormalized = normalizeCitation(citation, { surface: 'desktop' });
  assert.deepEqual(renormalized, citation);
});

test('normalizeCitation normalizes cloud R2 evidence hit and preserves pinned reader URL on web', () => {
  const sourceCommit = 'a'.repeat(40);
  const sourceSha256 = 'b'.repeat(64);
  const segmentSha256 = 'c'.repeat(64);

  const rawCloudHit = {
    editionId: 'canon:T08n0235',
    locator: 'p0749a01',
    quote: '凡所有相，皆是虛妄。若見諸相非相，即見如來。',
    readURL: '/canon/zh?unit=T08n0235#p0749a01',
    sourceCommit,
    sourceSha256,
    segmentSha256,
  };

  const citation = normalizeCitation(rawCloudHit, { surface: 'web' });

  assert.equal(citation.editionId, 'T08n0235');
  assert.equal(citation.title, '金剛般若波羅蜜經');
  assert.equal(citation.translator, '後秦 龜茲國三藏鳩摩羅什譯');
  assert.equal(citation.sourceOrigin, 'cloud_r2');
  assert.equal(citation.verified, true);
  assert.equal(
    citation.deepLinks.canon,
    `/canon/zh?unit=T08n0235&sourceCommit=${sourceCommit}&sourceSha=${sourceSha256}&lineSha=${segmentSha256}#p0749a01`
  );
  assert.equal(citation.deepLinks.practiceChant, '/practice/chant?unit=T08n0235');
  assert.equal(citation.deepLinks.explore, '/explore?kind=school&entity=chan-zen');
  assert.equal(citation.deepLinks.monastery, '/monastery?site=DG-01');
  assert.equal(citation.deepLinks.media, '/films?topic=prajna&unit=T08n0235');
});

test('anti-hallucination: rejects missing/empty quote, invalid editionId, and explicit unverified flags', () => {
  // Missing quote
  const missingQuote = normalizeCitation({
    editionId: 'T08n0251',
    locator: '第 1 段',
    quote: '   ',
  });
  assert.equal(missingQuote.verified, false);
  assert.equal(missingQuote.quote, '');

  // Invalid edition IDs
  for (const badId of ['', 'T08n251', 'INVALID', '../etc/passwd', 'T08n0251; DROP', null, 12345]) {
    assert.equal(isValidEditionId(badId), false);
    const badCitation = normalizeCitation({
      editionId: badId,
      title: '偽造經典',
      quote: '某段文字',
    });
    assert.equal(badCitation.verified, false);
    assert.equal(badCitation.editionId, '');
    assert.deepEqual(badCitation.deepLinks, {
      canon: null,
      practiceChant: null,
      explore: null,
      monastery: null,
      media: null,
    });
  }

  // Unknown valid Taisho edition without title must not fabricate title
  const unknownNoTitle = normalizeCitation({
    editionId: 'T09n0262',
    quote: '如是我聞。',
  });
  assert.equal(unknownNoTitle.editionId, 'T09n0262');
  assert.equal(unknownNoTitle.title, '');
  assert.equal(unknownNoTitle.verified, false);

  // Explicit verified: false or fabricated: true cannot be promoted
  const explicitlyUnverified = normalizeCitation({
    editionId: 'T08n0251',
    quote: '色即是空，空即是色。',
    verified: false,
  });
  assert.equal(explicitlyUnverified.verified, false);

  const fabricatedFlag = normalizeCitation({
    editionId: 'T08n0251',
    quote: '色即是空，空即是色。',
    fabricated: true,
  });
  assert.equal(fabricatedFlag.verified, false);

  // Non-object input
  const nullInput = normalizeCitation(null, { surface: 'web' });
  assert.equal(nullInput.verified, false);
  assert.equal(nullInput.editionId, '');
  assert.equal(Object.isFrozen(nullInput), true);
});

test('buildCrossModuleLinks covers all 12 canonical Taisho editions on web and desktop surfaces', () => {
  assert.equal(Object.keys(KNOWN_TAISHO_EDITIONS).length, 12);

  for (const editionId of TWELVE_EDITIONS) {
    assert.equal(isValidEditionId(editionId), true);

    const webLinks = buildCrossModuleLinks(editionId, { surface: 'web' });
    assert.equal(Object.isFrozen(webLinks), true);
    assert.match(webLinks.canon, new RegExp(`^/canon/zh\\?unit=${editionId}`));
    assert.equal(webLinks.practiceChant, `/practice/chant?unit=${editionId}`);
    assert.match(webLinks.explore, /^\/explore\?kind=(school|person)&entity=[a-z-]+$/);
    assert.match(webLinks.monastery, /^\/monastery\?site=DG-\d{2}$/);
    assert.match(webLinks.media, /^\/(films|videos)\?topic=[a-z-]+&unit=/);

    const desktopLinks = buildCrossModuleLinks(editionId, { surface: 'desktop' });
    assert.equal(Object.isFrozen(desktopLinks), true);
    assert.equal(desktopLinks.canon, `dharmagate://tab/canon?unit=${editionId}`);
    assert.equal(
      desktopLinks.practiceChant,
      `dharmagate://tab/practice?mode=chant&unit=${editionId}`
    );
    assert.match(
      desktopLinks.explore,
      /^dharmagate:\/\/tab\/explore\?kind=(school|person)&entity=[a-z-]+$/
    );
    assert.match(
      desktopLinks.monastery,
      /^dharmagate:\/\/tab\/monastery\?site=DG-\d{2}$/
    );
    assert.match(
      desktopLinks.media,
      /^dharmagate:\/\/tab\/media\?collection=(films|videos)&topic=[a-z-]+&unit=/
    );
  }

  // Generic fallback for valid non-offline edition
  const genericWeb = buildCrossModuleLinks('T09n0262', {
    surface: 'web',
    locator: 'p0001c17',
  });
  assert.equal(genericWeb.canon, '/canon/zh?unit=T09n0262#p0001c17');
  assert.equal(genericWeb.explore, '/explore');
  assert.equal(genericWeb.monastery, '/monastery');
  assert.equal(genericWeb.media, '/videos?unit=T09n0262');

  // Invalid edition returns all nulls
  const invalidLinks = buildCrossModuleLinks('NOT_A_TAISHO_ID', { surface: 'web' });
  assert.deepEqual(invalidLinks, {
    canon: null,
    practiceChant: null,
    explore: null,
    monastery: null,
    media: null,
  });
});

test('formatCitationLabel produces Xuanzang-style provenance strings', () => {
  const localHeartSutra = normalizeCitation(
    {
      id: 'T08n0251',
      locator: '第 1 段',
      snippet: '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。',
      online_url: 'https://dharmagate.us/canon/zh?unit=T08n0251',
    },
    { surface: 'desktop' }
  );
  assert.equal(
    formatCitationLabel(localHeartSutra),
    '《般若波羅蜜多心經》 · T08n0251 · 第 1 段 · 本机 SQLite 核验'
  );

  const cloudDiamondSutra = normalizeCitation(
    {
      editionId: 'T08n0235',
      title: '《金剛般若波羅蜜經》',
      locator: 'p0749a01',
      quote: '一切有為法，如夢幻泡影。',
      sourceOrigin: 'cloud_r2',
    },
    { surface: 'web' }
  );
  assert.equal(
    formatCitationLabel(cloudDiamondSutra),
    '《金剛般若波羅蜜經》 · T08n0235 · p0749a01 · 云端 R2 核验'
  );

  const unverified = normalizeCitation({
    editionId: 'T30n1564',
    locator: '第 2 段',
    quote: '',
  });
  assert.equal(
    formatCitationLabel(unverified),
    '《中論》 · T30n1564 · 第 2 段 · 未核验'
  );

  assert.equal(formatCitationLabel(null), '未核验');
});

test('mergeEvidenceHits deduplicates by (editionId, locator), prioritizes verified local SQLite, and preserves badges', () => {
  const localHits = [
    {
      id: 'T08n0251',
      locator: '第 1 段',
      snippet: '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。',
      online_url: 'https://dharmagate.us/canon/zh?unit=T08n0251',
    },
    {
      // Unverified local hit with same key as verified cloud hit below
      id: 'T12n0366',
      locator: '第 2 段',
      snippet: '',
    },
  ];

  const cloudHits = [
    {
      // Duplicate of local T08n0251 第 1 段 (with extra internal whitespace)
      editionId: 'T08n0251',
      locator: '第  1  段',
      quote: '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。',
      readURL: '/canon/zh?unit=T08n0251#p1',
    },
    {
      // Verified cloud hit should beat unverified local hit for T12n0366 第 2 段
      editionId: 'T12n0366',
      locator: '第 2 段',
      quote: '從是西方過十萬億佛土，有世界名曰極樂。',
      readURL: '/canon/zh?unit=T12n0366#p2',
    },
    {
      // Distinct verified cloud-only hit
      editionId: 'T30n1564',
      locator: '第 3 段',
      quote: '眾因緣生法，我說即是無（空），亦為是假名，亦是中道義。',
    },
    {
      // Invalid / unverified cloud hit
      editionId: 'BAD_ID',
      locator: 'x',
      quote: '不實引文',
    },
  ];

  const merged = mergeEvidenceHits(localHits, cloudHits, { surface: 'web' });

  assert.equal(Object.isFrozen(merged), true);
  assert.equal(merged.length, 4);

  // 1st: verified local SQLite hit wins deduplication over cloud duplicate
  assert.equal(merged[0].editionId, 'T08n0251');
  assert.equal(merged[0].sourceOrigin, 'local_sqlite');
  assert.equal(merged[0].verified, true);
  assert.equal(merged[0].provenanceBadge, '本机 SQLite 核验');
  assert.deepEqual(merged[0].mergedOrigins, ['local_sqlite', 'cloud_r2']);
  assert.deepEqual(merged[0].provenanceBadges, ['本机 SQLite 核验', '云端 R2 核验']);
  assert.equal(
    merged[0].provenanceLabel,
    '《般若波羅蜜多心經》 · T08n0251 · 第 1 段 · 本机 SQLite 核验'
  );

  // 2nd: verified cloud hit wins over unverified local hit for same (T12n0366, 第 2 段)
  assert.equal(merged[1].editionId, 'T12n0366');
  assert.equal(merged[1].sourceOrigin, 'cloud_r2');
  assert.equal(merged[1].verified, true);
  assert.equal(merged[1].provenanceBadge, '云端 R2 核验');
  assert.deepEqual(merged[1].mergedOrigins, ['local_sqlite', 'cloud_r2']);

  // 3rd: distinct verified cloud hit
  assert.equal(merged[2].editionId, 'T30n1564');
  assert.equal(merged[2].sourceOrigin, 'cloud_r2');
  assert.equal(merged[2].verified, true);

  // 4th: unverified hit sorted last
  assert.equal(merged[3].verified, false);
  assert.equal(merged[3].provenanceBadge, '未核验');

  // verifiedOnly option excludes unverified hits
  const verifiedOnly = mergeEvidenceHits(localHits, cloudHits, {
    surface: 'web',
    verifiedOnly: true,
  });
  assert.equal(verifiedOnly.length, 3);
  assert.equal(verifiedOnly.every((item) => item.verified === true), true);
});

test('normalizeCitation handles live nested cloud R2 citation payload shape', () => {
  const liveCloudItem = {
    title: '般若波羅蜜多心經',
    snippet: '觀自在菩薩行深般若波羅蜜多時，照見五',
    citation: {
      editionId: 'T08n0251',
      locator: '0848c06',
      readURL: '/canon/zh?unit=T08n0251&page=1#T08n0251%3A0848c06',
    },
  };
  const norm = normalizeCitation(liveCloudItem, {surface: 'web'});
  assert.equal(norm.verified, true);
  assert.equal(norm.editionId, 'T08n0251');
  assert.equal(norm.locator, '0848c06');
  assert.equal(norm.sourceOrigin, 'cloud_r2');
  assert.ok(norm.deepLinks.canon && norm.deepLinks.practiceChant && norm.deepLinks.monastery);
});
