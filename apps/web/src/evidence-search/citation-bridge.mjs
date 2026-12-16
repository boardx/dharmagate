// Non-destructive M2 response wrapper for POST /api/evidence-search/search.
// Preserves every original payload and item field (including item.citation.editionId)
// while adding item.unifiedCitation and top-level citationContractVersion.

import { normalizeCitation } from '../unified-citation.mjs';

export const CITATION_CONTRACT_VERSION = '1.0';
const SEARCH_PATH = '/api/evidence-search/search';

function firstNonEmpty(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return '';
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extracts flat citation fields from an evidence-search item, supporting both
 * nested `item.citation` and top-level item fields without mutating the item.
 */
export function extractCitationInput(item) {
  if (!isPlainObject(item)) {
    return item;
  }

  const cit = isPlainObject(item.citation) ? item.citation : null;

  const editionId = firstNonEmpty(
    cit?.editionId,
    cit?.edition_id,
    cit?.unit,
    cit?.id,
    item.editionId,
    item.edition_id,
    item.unit,
    item.id
  );
  const title = firstNonEmpty(
    cit?.title,
    cit?.sutraTitle,
    cit?.workTitle,
    item.title,
    item.sutraTitle,
    item.workTitle
  );
  const translator = firstNonEmpty(
    cit?.translator,
    cit?.author,
    cit?.byline,
    item.translator,
    item.author,
    item.byline
  );
  const locator = firstNonEmpty(
    cit?.locator,
    cit?.segment,
    cit?.location,
    cit?.ref,
    item.locator,
    item.segment,
    item.location,
    item.ref
  );
  const quote = firstNonEmpty(
    cit?.quote,
    cit?.snippet,
    cit?.excerpt,
    cit?.text,
    item.quote,
    item.snippet,
    item.excerpt,
    item.text
  );
  const readURL = firstNonEmpty(
    cit?.readURL,
    cit?.readUrl,
    item.readURL,
    item.readUrl
  );
  const sourceCommit = firstNonEmpty(cit?.sourceCommit, item.sourceCommit);
  const sourceSha256 = firstNonEmpty(cit?.sourceSha256, item.sourceSha256);
  const segmentSha256 = firstNonEmpty(cit?.segmentSha256, item.segmentSha256);
  const sourceOrigin = firstNonEmpty(
    cit?.sourceOrigin,
    cit?.source_origin,
    cit?.origin,
    item.sourceOrigin,
    item.source_origin,
    item.origin
  ) || 'cloud_r2';

  const verified =
    cit?.verified === false || item.verified === false
      ? false
      : cit?.verified ?? item.verified;
  const fabricated = cit?.fabricated === true || item.fabricated === true;
  const hallucinated = cit?.hallucinated === true || item.hallucinated === true;

  return {
    editionId,
    title,
    translator,
    locator,
    quote,
    readURL,
    sourceCommit,
    sourceSha256,
    segmentSha256,
    sourceOrigin,
    verified,
    fabricated,
    hallucinated,
  };
}

function shouldEnrich(request, response) {
  if (!request || !response) return false;

  const method =
    typeof request.method === 'string' ? request.method.toUpperCase() : '';
  if (method !== 'POST') return false;

  let pathname = '';
  try {
    pathname = new URL(request.url, 'https://dharmagate.us').pathname;
  } catch {
    return false;
  }
  if (pathname !== SEARCH_PATH) return false;

  if (response.status !== 200) return false;

  const contentType =
    response.headers && typeof response.headers.get === 'function'
      ? String(response.headers.get('content-type') || '').toLowerCase()
      : '';
  if (!contentType.includes('application/json')) return false;

  return true;
}

/**
 * Non-destructive response wrapper for `search.fetch(request, env, ctx)`.
 * - Passes through all non-matching paths, methods, statuses, and non-JSON responses by identity.
 * - Preserves all original fields on the payload and every item.
 * - Adds `item.unifiedCitation` and top-level `citationContractVersion: '1.0'`.
 * - Never throws on malformed JSON or non-array `items`.
 */
export async function enrichEvidenceSearchResponse(request, response) {
  if (!shouldEnrich(request, response)) {
    return response;
  }

  let rawText;
  const canClone = typeof response.clone === 'function';
  try {
    rawText = await (canClone ? response.clone().text() : response.text());
  } catch {
    return response;
  }

  let payload;
  try {
    payload = JSON.parse(rawText);
  } catch {
    if (canClone) return response;
    return new Response(rawText, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }

  if (!isPlainObject(payload) || !Array.isArray(payload.items)) {
    if (canClone) return response;
    return new Response(rawText, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }

  const enrichedItems = payload.items.map((item) => {
    if (!isPlainObject(item)) {
      return item;
    }
    return {
      ...item,
      unifiedCitation: normalizeCitation(extractCitationInput(item), {
        surface: 'web',
      }),
    };
  });

  const enrichedPayload = {
    ...payload,
    citationContractVersion: CITATION_CONTRACT_VERSION,
    items: enrichedItems,
  };

  const headers = new Headers(response.headers);
  headers.delete('content-length');

  return new Response(JSON.stringify(enrichedPayload), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
