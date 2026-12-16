// Pure, zero-dependency unified citation & cross-module deep-link layer
// shared by browser (web) and local desktop (SQLite) surfaces.

const EDITION_ID_RE = /^[TXJZWABCGKLMNPSU]\d{2}n\d{4}[A-Za-z]?$/;
const COMMIT_HEX_RE = /^[a-f0-9]{40}$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

/**
 * Verified registry of the 12 first-batch offline Taisho editions
 * aligned with crates/dharmagate-core/src/canon_texts.rs.
 */
export const KNOWN_TAISHO_EDITIONS = Object.freeze({
  T01n0008: Object.freeze({
    editionId: 'T01n0008',
    title: '大堅固婆羅門緣起經',
    translator: '宋 施護等譯',
    exploreKind: 'person',
    exploreEntity: 'shakyamuni',
    monasteryId: 'DG-01',
    mediaCollection: 'videos',
    mediaTopic: 'early-sutra',
  }),
  T08n0235: Object.freeze({
    editionId: 'T08n0235',
    title: '金剛般若波羅蜜經',
    translator: '後秦 龜茲國三藏鳩摩羅什譯',
    exploreKind: 'school',
    exploreEntity: 'chan-zen',
    monasteryId: 'DG-01',
    mediaCollection: 'films',
    mediaTopic: 'prajna',
  }),
  T08n0251: Object.freeze({
    editionId: 'T08n0251',
    title: '般若波羅蜜多心經',
    translator: '唐 三藏法師玄奘譯',
    exploreKind: 'person',
    exploreEntity: 'xuanzang',
    monasteryId: 'DG-28',
    mediaCollection: 'films',
    mediaTopic: 'xuanzang',
  }),
  T12n0366: Object.freeze({
    editionId: 'T12n0366',
    title: '佛說阿彌陀經',
    translator: '姚秦 三藏法師鳩摩羅什譯',
    exploreKind: 'school',
    exploreEntity: 'pureland-tradition',
    monasteryId: 'DG-02',
    mediaCollection: 'videos',
    mediaTopic: 'pureland',
  }),
  T15n0602: Object.freeze({
    editionId: 'T15n0602',
    title: '佛說大安般守意經',
    translator: '後漢 安息國三藏安世高譯',
    exploreKind: 'school',
    exploreEntity: 'theravada',
    monasteryId: 'DG-03',
    mediaCollection: 'videos',
    mediaTopic: 'anapanasati',
  }),
  T16n0677: Object.freeze({
    editionId: 'T16n0677',
    title: '佛說解節經',
    translator: '陳 天竺三藏真諦譯',
    exploreKind: 'school',
    exploreEntity: 'yogacara',
    monasteryId: 'DG-28',
    mediaCollection: 'videos',
    mediaTopic: 'yogacara',
  }),
  T17n0784: Object.freeze({
    editionId: 'T17n0784',
    title: '佛說四十二章經',
    translator: '後漢 迦葉摩騰共法蘭譯',
    exploreKind: 'person',
    exploreEntity: 'shakyamuni',
    monasteryId: 'DG-01',
    mediaCollection: 'films',
    mediaTopic: 'eastward-transmission',
  }),
  T22n1429: Object.freeze({
    editionId: 'T22n1429',
    title: '四分律比丘戒本',
    translator: '後秦 罽賓三藏佛陀耶舍譯',
    exploreKind: 'school',
    exploreEntity: 'vinaya',
    monasteryId: 'DG-04',
    mediaCollection: 'videos',
    mediaTopic: 'vinaya',
  }),
  T24n1484: Object.freeze({
    editionId: 'T24n1484',
    title: '梵網經（菩薩心地戒品）',
    translator: '後秦 龜茲國三藏鳩摩羅什譯',
    exploreKind: 'school',
    exploreEntity: 'vinaya',
    monasteryId: 'DG-04',
    mediaCollection: 'videos',
    mediaTopic: 'bodhisattva-precepts',
  }),
  T30n1564: Object.freeze({
    editionId: 'T30n1564',
    title: '中論',
    translator: '龍樹菩薩造 · 梵志青目釋 · 姚秦 鳩摩羅什譯',
    exploreKind: 'school',
    exploreEntity: 'madhyamaka',
    monasteryId: 'DG-28',
    mediaCollection: 'films',
    mediaTopic: 'madhyamaka',
  }),
  T30n1568: Object.freeze({
    editionId: 'T30n1568',
    title: '十二門論',
    translator: '龍樹菩薩造 · 姚秦 三藏鳩摩羅什譯',
    exploreKind: 'school',
    exploreEntity: 'madhyamaka',
    monasteryId: 'DG-28',
    mediaCollection: 'videos',
    mediaTopic: 'madhyamaka',
  }),
  T32n1666: Object.freeze({
    editionId: 'T32n1666',
    title: '大乘起信論',
    translator: '馬鳴菩薩造 · 梁 真諦譯',
    exploreKind: 'school',
    exploreEntity: 'huayan',
    monasteryId: 'DG-05',
    mediaCollection: 'videos',
    mediaTopic: 'huayan',
  }),
});

const EMPTY_DEEP_LINKS = Object.freeze({
  canon: null,
  practiceChant: null,
  explore: null,
  monastery: null,
  media: null,
});

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeSurface(surface) {
  return surface === 'desktop' ? 'desktop' : 'web';
}

function sanitizeEditionId(rawId) {
  const trimmed = cleanString(rawId);
  if (!trimmed) return '';
  return trimmed.startsWith('canon:') ? trimmed.slice(6).trim() : trimmed;
}

/**
 * Validates a CBETA / Taisho edition identifier (e.g. T08n0251).
 */
export function isValidEditionId(editionId) {
  const id = sanitizeEditionId(editionId);
  return EDITION_ID_RE.test(id);
}

function buildPinnedWebCanonLink(editionId, options) {
  const readURL = cleanString(options.readURL || options.readUrl);
  const locator = cleanString(options.locator);

  if (readURL && readURL.startsWith('/canon/zh?')) {
    try {
      const url = new URL(readURL, 'https://dharmagate.us');
      if (url.searchParams.get('unit') === editionId) {
        const sourceCommit = cleanString(options.sourceCommit);
        const sourceSha256 = cleanString(options.sourceSha256);
        const segmentSha256 = cleanString(options.segmentSha256);
        if (
          url.hash &&
          COMMIT_HEX_RE.test(sourceCommit) &&
          SHA256_HEX_RE.test(sourceSha256) &&
          SHA256_HEX_RE.test(segmentSha256)
        ) {
          url.searchParams.set('sourceCommit', sourceCommit);
          url.searchParams.set('sourceSha', sourceSha256);
          url.searchParams.set('lineSha', segmentSha256);
        }
        return `${url.pathname}${url.search}${url.hash}`;
      }
    } catch {
      // Fall through to deterministic canonical link below.
    }
  }

  const base = `/canon/zh?unit=${encodeURIComponent(editionId)}`;
  if (!locator) return base;
  if (/^[a-zA-Z0-9._-]+$/.test(locator)) {
    return `${base}#${encodeURIComponent(locator)}`;
  }
  return `${base}&locator=${encodeURIComponent(locator)}`;
}

/**
 * Maps a Taisho edition ID to connected reading, chanting, tradition/patriarch
 * exploration, monastery, and media deep links for web or desktop surfaces.
 */
export function buildCrossModuleLinks(editionId, options = {}) {
  const id = sanitizeEditionId(editionId);
  if (!EDITION_ID_RE.test(id)) {
    return EMPTY_DEEP_LINKS;
  }

  const surface = normalizeSurface(options?.surface);
  const locator = cleanString(options?.locator);
  const meta = KNOWN_TAISHO_EDITIONS[id] || null;
  const encodedId = encodeURIComponent(id);

  if (surface === 'desktop') {
    const canon = locator
      ? `dharmagate://tab/canon?unit=${encodedId}&locator=${encodeURIComponent(locator)}`
      : `dharmagate://tab/canon?unit=${encodedId}`;
    const practiceChant = `dharmagate://tab/practice?mode=chant&unit=${encodedId}`;
    const explore = meta
      ? `dharmagate://tab/explore?kind=${encodeURIComponent(meta.exploreKind)}&entity=${encodeURIComponent(meta.exploreEntity)}`
      : 'dharmagate://tab/explore';
    const monastery = meta
      ? `dharmagate://tab/monastery?site=${encodeURIComponent(meta.monasteryId)}`
      : 'dharmagate://tab/monastery';
    const media = meta
      ? `dharmagate://tab/media?collection=${encodeURIComponent(meta.mediaCollection)}&topic=${encodeURIComponent(meta.mediaTopic)}&unit=${encodedId}`
      : `dharmagate://tab/media?collection=videos&unit=${encodedId}`;

    return Object.freeze({
      canon,
      practiceChant,
      explore,
      monastery,
      media,
    });
  }

  const canon = buildPinnedWebCanonLink(id, options || {});
  const practiceChant = `/practice/chant?unit=${encodedId}`;
  const explore = meta
    ? `/explore?kind=${encodeURIComponent(meta.exploreKind)}&entity=${encodeURIComponent(meta.exploreEntity)}`
    : '/explore';
  const monastery = meta
    ? `/monastery?site=${encodeURIComponent(meta.monasteryId)}`
    : '/monastery';
  const media = meta
    ? `/${meta.mediaCollection}?topic=${encodeURIComponent(meta.mediaTopic)}&unit=${encodedId}`
    : `/videos?unit=${encodedId}`;

  return Object.freeze({
    canon,
    practiceChant,
    explore,
    monastery,
    media,
  });
}

function resolveSourceOrigin(raw, surface) {
  const explicit = cleanString(
    raw.sourceOrigin ?? raw.source_origin ?? raw.origin ?? raw.source
  ).toLowerCase();

  if (
    explicit === 'local_sqlite' ||
    explicit === 'sqlite' ||
    explicit === 'local'
  ) {
    return 'local_sqlite';
  }
  if (
    explicit === 'cloud_r2' ||
    explicit === 'r2' ||
    explicit === 'cloud'
  ) {
    return 'cloud_r2';
  }

  if (raw.complete_offline === true || raw.offline === true || raw.local === true) {
    return 'local_sqlite';
  }

  const hasCloudSignals = Boolean(
    cleanString(raw.readURL || raw.readUrl) ||
      cleanString(raw.sourceCommit) ||
      cleanString(raw.sourceSha256) ||
      cleanString(raw.segmentSha256)
  );
  const hasLocalSqliteShape = Boolean(
    cleanString(raw.snippet) && cleanString(raw.online_url) && !hasCloudSignals
  );

  if (hasLocalSqliteShape) {
    return 'local_sqlite';
  }
  if (surface === 'desktop' && !hasCloudSignals) {
    return 'local_sqlite';
  }
  return 'cloud_r2';
}

/**
 * Normalizes either browser R2 evidence hits or local SQLite canon hits
 * into a strict frozen citation schema. Never fabricates quotes or invalid IDs.
 */
export function normalizeCitation(raw, options = {}) {
  const surface = normalizeSurface(options?.surface);

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return Object.freeze({
      editionId: '',
      title: '',
      translator: '',
      locator: '',
      quote: '',
      sourceOrigin: surface === 'desktop' ? 'local_sqlite' : 'cloud_r2',
      verified: false,
      deepLinks: EMPTY_DEEP_LINKS,
    });
  }

  const cit = raw.citation && typeof raw.citation === 'object' ? raw.citation : null;
  const rawEditionId = sanitizeEditionId(
    raw.editionId ?? raw.edition_id ?? raw.unit ?? raw.id ?? cit?.editionId ?? cit?.edition_id
  );
  const validEdition = EDITION_ID_RE.test(rawEditionId);
  const editionId = validEdition ? rawEditionId : '';
  const knownMeta = validEdition ? KNOWN_TAISHO_EDITIONS[editionId] || null : null;

  const title =
    cleanString(raw.title ?? raw.sutraTitle ?? raw.workTitle ?? cit?.title) ||
    (knownMeta ? knownMeta.title : '');
  const translator =
    cleanString(raw.translator ?? raw.author ?? raw.byline ?? cit?.translator) ||
    (knownMeta ? knownMeta.translator : '');
  const locator = cleanString(
    raw.locator ?? raw.segment ?? raw.location ?? raw.ref ?? cit?.locator ?? cit?.segmentId
  );
  const quote = cleanString(
    raw.quote ?? raw.snippet ?? raw.excerpt ?? raw.text ?? cit?.quote
  );
  const sourceOrigin = resolveSourceOrigin(raw, surface);

  const explicitlyRejected =
    raw.verified === false ||
    raw.fabricated === true ||
    raw.hallucinated === true;

  const verified = Boolean(
    !explicitlyRejected && validEdition && quote.length > 0 && title.length > 0
  );

  const deepLinks = validEdition
    ? buildCrossModuleLinks(editionId, {
        surface,
        locator,
        readURL: raw.readURL ?? raw.readUrl ?? '',
        sourceCommit: raw.sourceCommit ?? '',
        sourceSha256: raw.sourceSha256 ?? '',
        segmentSha256: raw.segmentSha256 ?? '',
      })
    : EMPTY_DEEP_LINKS;

  return Object.freeze({
    editionId,
    title,
    translator,
    locator,
    quote,
    sourceOrigin,
    verified,
    deepLinks,
  });
}

function getProvenanceBadge(citation) {
  if (!citation || citation.verified !== true) {
    return '未核验';
  }
  return citation.sourceOrigin === 'local_sqlite'
    ? '本机 SQLite 核验'
    : '云端 R2 核验';
}

function formatBookTitle(title) {
  const cleaned = cleanString(title);
  if (!cleaned) return '';
  if (cleaned.startsWith('《') && cleaned.endsWith('》')) {
    return cleaned;
  }
  return `《${cleaned}》`;
}

/**
 * Formats a Xuanzang-style provenance string, e.g.:
 * `《般若波羅蜜多心經》· T08n0251 · 第 1 段 · 本机 SQLite 核验`
 */
export function formatCitationLabel(citation) {
  if (!citation || typeof citation !== 'object') {
    return '未核验';
  }

  const parts = [];
  const bookTitle = formatBookTitle(citation.title);
  if (bookTitle) parts.push(bookTitle);

  const editionId = sanitizeEditionId(citation.editionId);
  if (editionId) parts.push(editionId);

  const locator = cleanString(citation.locator);
  if (locator) parts.push(locator);

  parts.push(getProvenanceBadge(citation));
  return parts.join(' · ');
}

function normalizeLocatorKey(locator) {
  return cleanString(locator).replace(/\s+/g, ' ');
}

function citationPriority(citation) {
  if (citation.verified && citation.sourceOrigin === 'local_sqlite') return 3;
  if (citation.verified && citation.sourceOrigin === 'cloud_r2') return 2;
  if (!citation.verified && citation.sourceOrigin === 'local_sqlite') return 1;
  return 0;
}

/**
 * Deduplicates local SQLite and cloud R2 evidence hits by `(editionId, locator)`,
 * prioritizing verified local SQLite hits when available and preserving provenance badges.
 */
export function mergeEvidenceHits(localHits = [], cloudHits = [], options = {}) {
  const surface = normalizeSurface(options?.surface);
  const verifiedOnly = options?.verifiedOnly === true;

  const localList = Array.isArray(localHits) ? localHits : [];
  const cloudList = Array.isArray(cloudHits) ? cloudHits : [];

  const normalizedEntries = [];

  for (const raw of localList) {
    const withDefaultOrigin =
      raw && typeof raw === 'object' && !Array.isArray(raw) && !raw.sourceOrigin && !raw.source_origin && !raw.origin
        ? { ...raw, sourceOrigin: 'local_sqlite' }
        : raw;
    normalizedEntries.push(normalizeCitation(withDefaultOrigin, { surface }));
  }

  for (const raw of cloudList) {
    const withDefaultOrigin =
      raw && typeof raw === 'object' && !Array.isArray(raw) && !raw.sourceOrigin && !raw.source_origin && !raw.origin
        ? { ...raw, sourceOrigin: 'cloud_r2' }
        : raw;
    normalizedEntries.push(normalizeCitation(withDefaultOrigin, { surface }));
  }

  const deduped = new Map();
  let unkeyedCounter = 0;

  for (const item of normalizedEntries) {
    if (verifiedOnly && !item.verified) {
      continue;
    }

    const key = item.editionId
      ? `${item.editionId}::${normalizeLocatorKey(item.locator)}`
      : `__unverified_${unkeyedCounter++}`;

    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, {
        primary: item,
        origins: new Set([item.sourceOrigin]),
        badges: new Set([getProvenanceBadge(item)]),
      });
      continue;
    }

    existing.origins.add(item.sourceOrigin);
    existing.badges.add(getProvenanceBadge(item));

    if (citationPriority(item) > citationPriority(existing.primary)) {
      existing.primary = item;
    }
  }

  const results = Array.from(deduped.values())
    .sort((a, b) => citationPriority(b.primary) - citationPriority(a.primary))
    .map(({ primary, origins, badges }) =>
      Object.freeze({
        ...primary,
        provenanceBadge: getProvenanceBadge(primary),
        provenanceBadges: Object.freeze(Array.from(badges)),
        provenanceLabel: formatCitationLabel(primary),
        mergedOrigins: Object.freeze(Array.from(origins)),
      })
    );

  return Object.freeze(results);
}
