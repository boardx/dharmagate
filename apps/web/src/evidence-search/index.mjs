import {materialTypes} from './material-type.mjs';
import {readingBoundary,createTraditionContexts,citationScopeNote} from './tradition-boundaries.mjs';
import {externalRecipient} from './model-disclosure.mjs';
/** Owned retrieval core. Data, current rights, identity and providers are explicit server adapters. */
const encoder = new TextEncoder();
export class EvidenceSearchError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
const fail = (status, code) => { throw new EvidenceSearchError(status, code); };
const idOK = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(x);
const shaOK = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const clean = (x, max = 160) => typeof x === 'string' && x.length > 0 && x.length <= max && !/[\u0000-\u001f\u007f]/u.test(x);
const canonical = x => x === null || typeof x !== 'object' ? JSON.stringify(x) : Array.isArray(x) ? '[' + x.map(canonical).join(',') + ']' : '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
export async function sha256(text) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))].map(x => x.toString(16).padStart(2, '0')).join(''); }
export const sourceFingerprint = r => sha256(canonical(Object.fromEntries(['editionId', 'segmentId', 'title', 'language', 'collection', 'version', 'sourceCommit', 'sourceSha256', 'segmentSha256', ...(r.materialType==null?[]:['materialType'])].map(k => [k, r[k]]))));
const norm = x => x.normalize('NFC').toLocaleLowerCase('und');
const key = x => x.editionId + '\u0000' + x.segmentId;
const exactKeys = (x, keys) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(k => keys.includes(k));
export function tokenize(text) {
  const terms = [];
  for (const part of norm(text).matchAll(/[\p{Script=Han}]+|[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)) {
    const chars = Array.from(part[0]);
    if (/^\p{Script=Han}/u.test(part[0])) {
      if (chars.length === 1) terms.push(chars[0]);
      else for (let i = 0; i < chars.length - 1; i++) terms.push(chars[i] + chars[i + 1]);
    } else terms.push(part[0]);
  }
  return terms;
}

// French productive diminutives: ballon → ballonnet, maison → maisonnette.
// Limit the rule to long Latin stems; short words such as "sonnet" stay literal.
function frenchDiminutiveBase(terms) {
  if (terms.length !== 1) return null;
  return /^([\p{Script=Latin}]{3,}on)net(?:te)?s?$/u.exec(terms[0])?.[1] ?? null;
}

/** A bounded BM25 index over explicitly supplied server-side records, never implicit corpus discovery.
 * readCurrent must reread the authoritative edition/segment and rights; index metadata is not authority.
 */
export function createLexicalRepository({ records, readCurrent, revision, maxCharacters = 4_000_000 } = {}) {
  if (!Array.isArray(records) || records.length > 20_000 || typeof readCurrent !== 'function' || !clean(revision, 120)) fail(400, 'INVALID_INDEX_CONFIGURATION');
  const seen = new Set(), documents = []; let characters = 0;
  for (const r of records) {
    if (!r || !idOK(r.editionId) || !idOK(r.segmentId) || !clean(r.title, 300) || typeof r.text !== 'string' || r.text.length > 16_000 || !clean(r.language, 40) || !clean(r.collection, 100) || !clean(r.version, 160) || !/^[a-f0-9]{40}$/.test(r.sourceCommit) || !shaOK(r.sourceSha256) || !shaOK(r.segmentSha256) || seen.has(key(r))) fail(400, 'INVALID_INDEX_RECORD');
    if(r.materialType!=null&&!Object.hasOwn(materialTypes,r.materialType))fail(400,'INVALID_MATERIAL_TYPE');
    characters += r.text.length + r.title.length;
    if (characters > maxCharacters) fail(413, 'INDEX_CAPACITY_EXCEEDED');
    seen.add(key(r));
    const frequencies = new Map(), terms = tokenize(r.title + ' ' + r.text);
    for (const t of terms) frequencies.set(t, (frequencies.get(t) || 0) + 1);
    documents.push({ editionId: r.editionId, segmentId: r.segmentId, language: r.language, collection: r.collection, materialType:r.materialType, frequencies, length: Math.max(1, terms.length), normalized: norm(r.title + '\n' + r.text), fingerprint: sourceFingerprint(r), textHash: sha256(r.text), expectedTextHash: r.segmentSha256 });
  }
  return Object.freeze({
    revision, readCurrent, scopedRetrieval: true,
    async lexical({ query, filters, limit, isEligible, signal }) {
      if (typeof isEligible !== 'function') fail(503, 'SCOPE_FILTER_REQUIRED');
      const visible = [];
      for (const d of documents) {
        if (signal?.aborted) fail(504, 'PROVIDER_TIMEOUT');
        if (filters.materialType && d.materialType !== filters.materialType || filters.editionId && d.editionId !== filters.editionId || filters.language && d.language !== filters.language || filters.collection && d.collection !== filters.collection) continue;
        const fingerprint = await d.fingerprint;
        if (await isEligible({ editionId: d.editionId, segmentId: d.segmentId, sourceFingerprint: fingerprint })) {
          if (await d.textHash !== d.expectedTextHash) fail(503, 'INDEX_INTEGRITY_FAILED');
          visible.push(d);
        }
      }
      const average = visible.reduce((n, d) => n + d.length, 0) / Math.max(1, visible.length), df = new Map();
      for (const d of visible) for (const t of d.frequencies.keys()) df.set(t, (df.get(t) || 0) + 1);
      const terms = [...new Set(tokenize(query))], q = norm(query);
      async function ranked(candidates, tokens, literal) {
        const hits = [];
        for (const d of candidates) {
          let score = literal && d.normalized.includes(literal) ? 4 : 0;
          for (const t of tokens) {
            const frequency = d.frequencies.get(t);
            if (!frequency) continue;
            const count = df.get(t);
            const inverse = Math.log(1 + (visible.length - count + 0.5) / (count + 0.5));
            score += inverse * frequency * 2.2 / (frequency + 1.2 * (0.25 + 0.75 * d.length / average));
          }
          if (score > 0) hits.push({editionId:d.editionId, segmentId:d.segmentId, score, sourceFingerprint:await d.fingerprint});
        }
        return hits;
      }
      let found = await ranked(visible, terms, q);
      if (!found.length) {
        const base = frenchDiminutiveBase(terms);
        if (base) {
          const french = visible.filter(d => /^fr(?:-|$)/i.test(d.language));
          const term = terms[0], counterpart = term.endsWith('s') ? term.slice(0, -1) : term + 's';
          found = await ranked(french, [counterpart], null);
          if (!found.length) found = await ranked(french, [base, base + 's'], null);
        }
      }
      return found.sort((a, b) => b.score - a.score || key(a).localeCompare(key(b))).slice(0, limit);
    }
  });
}

function safeURL(value, pathOnly = false) {
  if (typeof value !== 'string' || value.length > 1000 || /[\u0000-\u0020\u007f\\]/u.test(value)) return false;
  try {
    const u = new URL(value, 'https://dharmagate.us');
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    if (pathOnly && (!value.startsWith('/') || value.startsWith('//') || u.origin !== 'https://dharmagate.us' || !/^\/(?:canon(?:\/|$)|read\/zh\/|explore\/research(?:\/|$))/.test(u.pathname))) return false;
    return true;
  } catch { return false; }
}
const citationFields = ['editionId', 'segmentId', 'version', 'sourceCommit', 'sourceSha256', 'segmentSha256', 'rightsRevision', 'locator', 'sourceURL', 'readURL'];
function validateCitationShape(c) {
  return exactKeys(c, citationFields) && Object.keys(c).length === citationFields.length && idOK(c.editionId) && idOK(c.segmentId) && clean(c.version) && /^[a-f0-9]{40}$/.test(c.sourceCommit) && shaOK(c.sourceSha256) && shaOK(c.segmentSha256) && clean(c.rightsRevision) && clean(c.locator, 300) && safeURL(c.sourceURL) && safeURL(c.readURL, true);
}
function options(input) {
  if (!exactKeys(input, ['query', 'filters', 'mode', 'limit']) || !clean(input.query) || input.query.trim().length < 2) fail(400, 'INVALID_QUERY');
  const filters = input.filters ?? {};
  if (!exactKeys(filters, ['editionId', 'language', 'collection','materialType']) || Object.entries(filters).some(([k, v]) => !clean(v, 100) || k === 'editionId' && !idOK(v) || k==='materialType' && !Object.hasOwn(materialTypes,v))) fail(400, 'INVALID_FILTER');
  const mode = input.mode ?? 'keyword', limit = input.limit ?? 10;
  if (!['keyword', 'hybrid'].includes(mode) || !Number.isInteger(limit) || limit < 1 || limit > 20) fail(400, 'INVALID_SEARCH_OPTIONS');
  return { query: input.query.trim(), filters, mode, limit };
}
function handles(value) {
  if (!Array.isArray(value) || value.length > 100) fail(503, 'INDEX_RESPONSE_INVALID');
  const seen = new Set();
  return value.filter(x => {
    if (!exactKeys(x, ['editionId', 'segmentId', 'score', 'sourceFingerprint']) || !idOK(x.editionId) || !idOK(x.segmentId) || !Number.isFinite(x.score) || !shaOK(x.sourceFingerprint)) fail(503, 'INDEX_RESPONSE_INVALID');
    if (seen.has(key(x))) return false; seen.add(key(x)); return true;
  });
}
async function timed(work, milliseconds) {
  const controller = new AbortController(); let timer;
  try { return await Promise.race([work(controller.signal), new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new EvidenceSearchError(504, 'PROVIDER_TIMEOUT')); }, milliseconds); })]); }
  finally { clearTimeout(timer); }
}

/** Trust boundaries: request -> fresh authorizer -> handles -> current source/rights -> response.
 * A source resolver may never use client/index-supplied text, links or rights as authoritative.
 */
export function createEvidenceSearch({ repository, authorizeRequest, semanticProvider, modelProvider, answerPolicy, budget, privacyAudit, citationMetadataBridge, traditionContexts, quoteOnly=false, quoteLocation, cacheVerifiedExcerpts=false, recordReadingReceipt, enabled = false, providerTimeoutMs = 8_000, maxConcurrent = 4, answerCacheEntries = 32, answerCacheTTL = 30_000, now = Date.now } = {}) {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 32 || !Number.isInteger(providerTimeoutMs) || providerTimeoutMs < 1 || providerTimeoutMs > 30_000 || !Number.isInteger(answerCacheEntries) || answerCacheEntries < 0 || answerCacheEntries > 128 || !Number.isInteger(answerCacheTTL) || answerCacheTTL < 0 || answerCacheTTL > 60_000) fail(400, 'INVALID_SERVICE_LIMITS');
  const contextFor=createTraditionContexts(traditionContexts);
  let inFlight = 0,providerSlots=0; const cache = new Map();
  function runProvider(work){
    if(providerSlots>=maxConcurrent)fail(429,'CONCURRENT_LIMIT');
    return timed(signal=>{
      providerSlots++;
      return Promise.resolve().then(()=>work(signal)).finally(()=>{providerSlots--;});
    },providerTimeoutMs);
  }
  async function auth(request, action, resource = null) {
    if (!enabled || !repository || typeof repository.lexical !== 'function' || typeof repository.readCurrent !== 'function' || !clean(repository.revision, 120) || typeof authorizeRequest !== 'function') fail(503, 'SEARCH_NOT_CONFIGURED');
    if (!(request instanceof Request) || new URL(request.url).origin !== 'https://dharmagate.us') fail(403, 'REQUEST_CONTEXT_DENIED');
    const a = await authorizeRequest(request, { action, ...(resource ? { editionId: resource.editionId, segmentId: resource.segmentId } : {}) });
    if (!a || a.allow !== true || !clean(a.principalId, 160) || !clean(a.revision, 160)) fail(403, 'ACCESS_DENIED');
    if (resource && a.resourceAuthorized !== true) fail(403, 'RESOURCE_ACCESS_DENIED');
    return { principalId: a.principalId, revision: a.revision };
  }
  const same = (a, b) => a.principalId === b.principalId && a.revision === b.revision;
  async function source(request, handle, action = 'search', expectedActor) {
    const access = await auth(request, 'source:' + action, handle);
    if (expectedActor && !same(access, expectedActor)) fail(403, 'ACCESS_CHANGED');
    const r = await repository.readCurrent({ request, editionId: handle.editionId, segmentId: handle.segmentId });
    if (!r || r.editionId !== handle.editionId || r.segmentId !== handle.segmentId || !r.rights || r.rights.status !== 'active' || r.rights.display !== true || r.rights.search !== true || action === 'rag' && r.rights.rag !== true || action === 'embedding' && r.rights.embedding !== true) fail(403, 'SOURCE_UNAVAILABLE');
    if (!clean(r.title, 300) || typeof r.text !== 'string' || !r.text.length || r.text.length > 16_000 || !clean(r.language, 40) || !clean(r.collection, 100)) fail(503, 'SOURCE_INTEGRITY_FAILED');
    const citation = Object.fromEntries(citationFields.map(k => [k, k === 'rightsRevision' ? r.rights.revision : r[k]]));
    if (!validateCitationShape(citation) || await sha256(r.text) !== r.segmentSha256) fail(503, 'SOURCE_INTEGRITY_FAILED');
    const after = await auth(request, 'source:' + action, handle);
    if (!same(access, after)) fail(403, 'ACCESS_CHANGED');
    return { ...r, citation };
  }
  async function recheck(request, records, action, actor) {
    for (const old of records) { const fresh = await source(request, old.citation, action, actor); if (canonical(fresh.citation) !== canonical(old.citation)) fail(409, 'EVIDENCE_CHANGED'); }
  }
  async function searchWork(request, input, purpose = 'search') {
    const config = options(input), before = await auth(request, purpose), candidates = new Map(), indexVersion = repository.revision, eligible = new Map();
    let semanticVersion = null; const semanticEligibleSources = new Map();
    if (repository.scopedRetrieval !== true) fail(503, 'SCOPED_INDEX_REQUIRED');
    const isEligible = async handle => {
      if (!idOK(handle?.editionId) || !idOK(handle?.segmentId)) fail(503, 'INDEX_RESPONSE_INVALID');
      try {
        const current = await source(request, handle, purpose === 'answer' ? 'rag' : 'search', before);
        if (!shaOK(handle.sourceFingerprint) || await sourceFingerprint(current) !== handle.sourceFingerprint) fail(409, 'INDEX_SOURCE_CHANGED');
        if(Object.entries(config.filters).some(([field,value])=>current[field]!==value))return false;
        eligible.set(key(handle), current); return true;
      }
      catch (e) { if (e instanceof EvidenceSearchError && e.status === 403 && e.code !== 'ACCESS_CHANGED') return false; throw e; }
    };
    const lexical = handles(await runProvider(signal => repository.lexical({ ...config, limit: 100, isEligible, signal, principalId: before.principalId, authorizationRevision: before.revision })));
    if (lexical.some(h => !eligible.has(key(h)))) fail(503, 'INDEX_SCOPE_CONTRACT_VIOLATION');
    lexical.forEach((h, i) => candidates.set(key(h), { handle: h, lexicalRank: i + 1 }));
    if (config.mode === 'hybrid') {
      if (typeof semanticProvider?.search !== 'function' || !clean(semanticProvider.version, 120)) fail(503, 'SEMANTIC_PROVIDER_NOT_CONFIGURED');
      if (Object.hasOwn(repository,'vectorRevision') && repository.vectorRevision !== semanticProvider.version) fail(409, 'VECTOR_INDEX_REBUILD_REQUIRED');
      if (semanticProvider.scopedRetrieval !== true) fail(503, 'SCOPED_SEMANTIC_PROVIDER_REQUIRED');
      if(semanticProvider.processingLocation!=='local')fail(503,'LOCAL_SCOPED_RETRIEVAL_REQUIRED');
      const semanticAuth = await auth(request, 'semantic-query'); if (!same(before, semanticAuth)) fail(403, 'ACCESS_CHANGED');
      semanticVersion = semanticProvider.version;
      const semanticEligible = async handle => {
        if (!(await isEligible(handle))) return false;
        try { const permitted = await source(request, handle, 'embedding', before); semanticEligibleSources.set(key(handle), permitted); return true; }
        catch (e) { if (e instanceof EvidenceSearchError && e.status === 403 && e.code !== 'ACCESS_CHANGED') return false; throw e; }
      };
      const semantic = handles(await runProvider(signal => semanticProvider.search({ query: config.query, filters: config.filters, limit: 100, signal, principalId: before.principalId, authorizationRevision: before.revision, isEligible: semanticEligible })));
      if (semanticProvider.version !== semanticVersion) fail(409, 'SEMANTIC_PROVIDER_CHANGED');
      if (semantic.some(h => !eligible.has(key(h)))) fail(503, 'SEMANTIC_SCOPE_CONTRACT_VIOLATION');
      semantic.forEach((h, i) => { const k = key(h), x = candidates.get(k) || { handle: h }; x.semanticRank = i + 1; candidates.set(k, x); });
    }
    const authorized = [];
    for (const x of candidates.values()) {
      let r;
      try { r = await source(request, x.handle, purpose === 'answer' ? 'rag' : 'search', before); }
      catch (e) { if (e instanceof EvidenceSearchError && e.status === 403 && !eligible.has(key(x.handle))) continue; throw e; }
      if (await sourceFingerprint(r) !== x.handle.sourceFingerprint) fail(409, 'INDEX_SOURCE_CHANGED');
      if (Object.entries(config.filters).some(([k, v]) => r[k] !== v)) continue;
      let semanticRank = null;
      if (r.rights.embedding === true && x.semanticRank) {
        try { const semanticSource = await source(request, x.handle, 'embedding', before); if (canonical(semanticSource.citation) !== canonical(r.citation)) fail(409, 'EVIDENCE_CHANGED'); semanticRank = x.semanticRank; }
        catch (e) { if (!(e instanceof EvidenceSearchError) || e.status !== 403) throw e; }
      }
      if (!x.lexicalRank && !semanticRank) continue;
      const score = (x.lexicalRank ? 1 / (60 + x.lexicalRank) : 0) + (semanticRank ? 1 / (60 + semanticRank) : 0);
      authorized.push({ source: r, score, usedSemantic: !!semanticRank });
    }
    authorized.sort((a, b) => b.score - a.score || key(a.source).localeCompare(key(b.source)));
    const selected = authorized.slice(0, config.limit), after = await auth(request, purpose);
    if (!same(before, after)) fail(403, 'ACCESS_CHANGED');
    await recheck(request, [...eligible.values()], purpose === 'answer' ? 'rag' : 'search', before);
    await recheck(request, [...semanticEligibleSources.values()], 'embedding', before);
    if (repository.revision !== indexVersion) fail(409, 'INDEX_CHANGED');
    if(config.mode==='hybrid' && semanticProvider.version!==semanticVersion)fail(409,'SEMANTIC_PROVIDER_CHANGED');
    return { actor: before, records: selected.map(x => x.source), semanticRecords:selected.filter(x=>x.usedSemantic).map(x=>x.source), payload: {
      query: config.query, mode: selected.some(x => x.usedSemantic) ? 'hybrid-rrf' : 'keyword',
      semanticProviderVersion: semanticVersion, indexVersion,
      totalWithinCandidateWindow: authorized.length, candidateWindowLimit: config.mode === 'hybrid' ? 200 : 100,
      items: selected.map((x, i) => ({ title: x.source.title,materialType:x.source.materialType??null, sourceContext:contextFor(x.source.citation), language: x.source.language, collection: x.source.collection, snippet: x.source.text.slice(0, 360), citation: x.source.citation, rank: i + 1, matchMode: x.usedSemantic ? 'hybrid-rrf' : 'keyword' })),
      emptyReason: selected.length ? null : 'NO_AUTHORIZED_MATCH', semanticQualityAccepted: false
    } };
  }
  async function boundary(work) {
    if (inFlight >= maxConcurrent) return { ok: false, status: 429, error: 'CONCURRENT_LIMIT', retryable: true, retryAfter: 1 };
    inFlight++;
    try { return { ok: true, status: 200, ...(await work()) }; }
    catch (e) {
      const error=e instanceof EvidenceSearchError?e.code:'SEARCH_UNAVAILABLE';
      const retryable=['PROVIDER_TIMEOUT','MODEL_UNAVAILABLE','CONCURRENT_LIMIT','TASK_BACKOFF','TASK_IN_FLIGHT'].includes(error)||error==='BUDGET_DENIED'&&!!e.retryAfter;
      return {ok:false,status:e instanceof EvidenceSearchError?e.status:503,error,...(e?.retryExhausted?{retryExhausted:true}:retryable?{retryable:true,retryAfter:e.retryAfter||1}:{})};
    }
    finally { inFlight--; }
  }
  async function audited(operation,work){
    const result=await boundary(work);
    if(privacyAudit){
      const outcome=result.ok?(result.metadata?.status==='withdrawn'?'limited':'allowed'):
        [401,403].includes(result.status)?'denied':result.status>=500?'unavailable':'invalid';
      try{await privacyAudit.record(operation,outcome);}catch{return {ok:false,status:503,error:'AUDIT_UNAVAILABLE'};}
    }
    return result;
  }
  function snapshotMetadataResult(value) {
    const data = object => {
      if (!object || Object.getPrototypeOf(object) !== Object.prototype) fail(503, 'CITATION_METADATA_UNAVAILABLE');
      const properties = Object.getOwnPropertyDescriptors(object), keys = Reflect.ownKeys(properties), copy = {};
      for (const key of keys) {
        const property = properties[key];
        if (typeof key !== 'string' || !Object.hasOwn(property, 'value') || property.enumerable !== true) fail(503, 'CITATION_METADATA_UNAVAILABLE');
        Object.defineProperty(copy, key, { value: property.value, enumerable: true });
      }
      return copy;
    };
    const result = data(value);
    if (Object.hasOwn(result, 'descriptor')) {
      const descriptor = data(result.descriptor), copy = {};
      for (const key of Object.keys(result)) Object.defineProperty(copy, key, { value: key === 'descriptor' ? descriptor : result[key], enumerable: true });
      return copy;
    }
    return result;
  }
  async function citationMetadataWork(request, input) {
    if (!exactKeys(input, ['citation']) || !validateCitationShape(input.citation)) fail(400, 'INVALID_CITATION');
    if (typeof citationMetadataBridge?.resolve !== 'function') fail(503, 'CITATION_METADATA_NOT_CONFIGURED');
    const ref = Object.freeze(structuredClone(input.citation)), before = await auth(request, 'citation:metadata', ref), revision = repository.revision;
    const result = snapshotMetadataResult(await citationMetadataBridge.resolve({ request, citation: ref }));
    const after = await auth(request, 'citation:metadata', ref);
    if (!same(before, after)) fail(403, 'ACCESS_CHANGED');
    if (repository.revision !== revision) fail(409, 'INDEX_CHANGED');
    if (!result || Object.getPrototypeOf(result) !== Object.prototype) fail(503, 'CITATION_METADATA_UNAVAILABLE');
    if (['unavailable', 'withdrawn'].includes(result.status)) {
      if (Object.keys(result).sort().join() !== 'code,status' || result.code !== (result.status === 'withdrawn' ? 'RESOURCE_WITHDRAWN' : 'REFERENCE_UNAVAILABLE')) fail(503, 'CITATION_METADATA_UNAVAILABLE');
      return { metadata: { status: result.status, code: result.code } };
    }
    const fields = ['editionId', 'segmentId', 'version', 'sourceCommit', 'sourceSha256', 'segmentSha256'];
    if (!['current', 'historical'].includes(result.status) || Object.keys(result).sort().join() !== 'bytesVerified,consistency,descriptor,rightsGranted,status' || result.bytesVerified !== false || result.rightsGranted !== false || result.consistency !== 'metadata-reference-pins-only' || !result.descriptor || Object.getPrototypeOf(result.descriptor) !== Object.prototype || Object.keys(result.descriptor).sort().join() !== fields.slice().sort().join() || fields.some(k => result.descriptor[k] !== ref[k])) fail(503, 'CITATION_METADATA_UNAVAILABLE');
    return { metadata: { status: result.status, descriptor: Object.fromEntries(fields.map(k => [k, ref[k]])), consistency: 'metadata-reference-pins-only', bytesVerified: false, rightsGranted: false } };
  }
  async function validateWork(request, input, expectedActor, readText=false) {
    if (!exactKeys(input, ['citation', 'quote']) || !validateCitationShape(input.citation) || input.quote !== undefined && !clean(input.quote, 512)) fail(400, 'INVALID_CITATION');
    const before = await auth(request, 'citation'); if (expectedActor && !same(before, expectedActor)) fail(403, 'ACCESS_CHANGED');
    const r = await source(request, input.citation, 'search', before);
    if (canonical(r.citation) !== canonical(input.citation)) fail(409, 'CITATION_CHANGED');
    if (input.quote !== undefined && !r.text.includes(input.quote)) fail(422, 'QUOTE_NOT_IN_SOURCE');
    const start = input.quote === undefined ? null : r.text.indexOf(input.quote), after = await auth(request, 'citation');
    if (!same(before, after)) fail(403, 'ACCESS_CHANGED'); await recheck(request, [r], 'search', before);
    if(readText)return {citation:r.citation,text:r.text,materialType:r.materialType??null,sourceContext:contextFor(r.citation)};
    return { citation: r.citation, quote: input.quote ?? null, quoteRange: start === null ? null : { start, end: start + input.quote.length, unit: 'utf-16-code-units' }, verification: 'current-source-location-and-exact-quote', semanticSupportAssessed: false };
  }
  async function answerWork(request, input) {
    if (!exactKeys(input, ['question', 'filters', 'mode','consent','taskId']) || !clean(input.question, 160) || input.question.trim().length < 2) fail(400, 'INVALID_QUESTION');
    if(input.taskId!==undefined&&(typeof input.taskId!=='string'||!/^[-a-zA-Z0-9]{1,100}$/.test(input.taskId)))fail(400,'INVALID_TASK_ID');
    const taskId=input.taskId||crypto.randomUUID();
    if (typeof answerPolicy !== 'function') fail(503, 'ANSWER_POLICY_NOT_CONFIGURED');
    const actor = await auth(request, 'answer'), policy = await answerPolicy({ request, question: input.question });
    if (!policy?.allow || !clean(policy.version, 100)) fail(403, 'QUESTION_POLICY_DENIED');
    const version = modelProvider?.version, indexVersion = repository.revision;
    const boundary=readingBoundary(input.question);
    // Receipts carry only the kind and version of the automatic decision.
    // Do not persist the personal question, clinical category, guidance text or notes.
    async function emptyDecision(kind,message,extra={}){
      const result={kind,taskId,message,...extra,claims:[],citations:[],modelVersion:null,indexVersion,policyVersion:policy.version,cacheHit:false};
      if(recordReadingReceipt){
        try{
          await recordReadingReceipt({taskId,principalId:actor.principalId,kind,modelVersion:null,indexVersion,policyVersion:policy.version,references:[]});
          result.receiptStatus='recorded';
        }catch(error){
          if(kind!=='safety-guidance')throw error;
          result.receiptStatus='unavailable';
        }
        if(!same(actor,await auth(request,'answer')))fail(403,'ACCESS_CHANGED');
        if(repository.revision!==indexVersion)fail(409,'INDEX_CHANGED');
      }
      return result;
    }
    if(boundary)return emptyDecision('safety-guidance',boundary.message,{code:boundary.code});
    const disclosure=externalRecipient(modelProvider);
    if(modelProvider&&modelProvider.processingLocation!=='local'){
      if(!disclosure||typeof privacyAudit?.record!=='function')fail(503,'MODEL_DISCLOSURE_UNAVAILABLE');
      const expected={...disclosure,question:input.question,mode:input.mode??'keyword',filters:input.filters??{}};
      if(!input.consent||canonical(input.consent)!==canonical(expected))fail(403,'MODEL_CONSENT_REQUIRED');
    }
    const hybrid=input.mode==='hybrid', vectorVersion=hybrid?semanticProvider?.version:null;
    if(hybrid&&Object.hasOwn(repository,'vectorRevision')&&repository.vectorRevision!==vectorVersion)fail(409,'VECTOR_INDEX_REBUILD_REQUIRED');
    const changed=()=>repository.revision!==indexVersion||modelProvider?.version!==version||(hybrid&&semanticProvider?.version!==vectorVersion);
    async function dependencies(entry){
      await recheck(request,entry.records,'rag',actor);
      await recheck(request,entry.semanticRecords,'embedding',actor);
    }
    const cacheKey = await sha256(canonical({ actor,vectorVersion:vectorVersion??null, question: input.question, filters: input.filters ?? {}, mode: input.mode ?? 'keyword', policy: policy.version, model: version ?? null,recipient:disclosure?.recipient??null, index: indexVersion }));
    const budgetInput={principalId:actor.principalId,operation:'evidence-answer',taskId,inputFingerprint:cacheKey,modelVersion:version,indexVersion};
    function requireAdmission(reservation){
      if(reservation?.allowed)return;
      const code=['TASK_INPUT_CHANGED','TASK_ALREADY_COMPLETED','TASK_IN_FLIGHT','RETRY_LIMIT','TASK_BACKOFF','CONCURRENT_LIMIT'].includes(reservation?.reason)?reservation.reason:'BUDGET_DENIED';
      const e=new EvidenceSearchError(['TASK_INPUT_CHANGED','TASK_ALREADY_COMPLETED'].includes(code)?409:429,code);
      if(Number.isSafeInteger(reservation?.retryAfter)&&reservation.retryAfter>0)e.retryAfter=reservation.retryAfter;
      throw e;
    }
    async function requireCurrent(entry){
      await dependencies(entry);
      if(!same(actor,await auth(request,'answer')))fail(403,'ACCESS_CHANGED');
      if(changed())fail(409,'PROVIDER_OR_INDEX_CHANGED');
    }
    async function quoteReceipt(payload,entry){
      if(recordReadingReceipt){
        await recordReadingReceipt({taskId,principalId:actor.principalId,kind:payload.kind,modelVersion:null,indexVersion,policyVersion:policy.version,
          references:payload.citations.map(c=>({editionId:c.editionId,segmentId:c.segmentId,sourceSha256:c.sourceSha256,rightsRevision:c.rightsRevision}))});
        await requireCurrent(entry);
      }
      return payload;
    }
    function remember(payload,result){
      if(!answerCacheEntries||!answerCacheTTL)return;
      if(cache.size>=answerCacheEntries)cache.delete(cache.keys().next().value);
      const references=rows=>rows.map(r=>({citation:r.citation}));
      cache.set(cacheKey,{expires:now()+answerCacheTTL,records:references(result.records),
        semanticRecords:references(result.semanticRecords),payload:structuredClone(payload)});
    }
    let cached=cache.get(cacheKey);
    if(cached?.payload.kind==='verified-excerpts'&&cached.expires>now()){
      try{await requireCurrent(cached);}
      catch(error){
        cache.delete(cacheKey);
        if(!['SOURCE_UNAVAILABLE','RESOURCE_ACCESS_DENIED','EVIDENCE_CHANGED'].includes(error.code))throw error;
        cached=null;
      }
      if(cached)return quoteReceipt({...structuredClone(cached.payload),taskId,cacheHit:true},cached);
    }
    const sameTask = !input.taskId || cached?.payload.taskId===taskId;
    if (cached && cached.expires > now() && (sameTask || typeof budget?.recordCacheHit==='function')) {
      async function checkCachedModel(){
        try{await requireCurrent(cached);}
        catch(error){cache.delete(cacheKey);throw error;}
      }
      await checkCachedModel();
      if(!sameTask){
        requireAdmission(await budget.recordCacheHit(budgetInput));
        await checkCachedModel();
      }
      return { ...structuredClone(cached.payload), taskId:input.taskId??cached.payload.taskId, cacheHit:true };
    }
    if(cached && cached.expires<=now())cache.delete(cacheKey);
    const result = await searchWork(request, { query: input.question, filters: input.filters, mode: input.mode, limit: 5 }, 'answer');
    if (!same(actor, result.actor)) fail(403, 'ACCESS_CHANGED');
    if (result.payload.indexVersion !== indexVersion) fail(409, 'INDEX_CHANGED');
    if (!result.records.length && !(quoteOnly===true&&!modelProvider)) return emptyDecision('no-evidence','没有足够且获准用于回答的资料，请缩小问题或直接阅读原文。');
    const phrases=[];
    const remainder=input.question.replace(/"([^"]*)"|“([^”]*)”|「([^」]*)」|『([^』]*)』/gu,
      (_,straight,curly,corner,doubleCorner)=>{
        phrases.push((straight??curly??corner??doubleCorner).trim());
        return ' ';
      });
    const wellFormed=!/["“”「」『』]/u.test(remainder)&&phrases.every(p=>p.length>=2&&!/["“”「」『』]/u.test(p));
    const location=quoteLocation?.(remainder);

    if(quoteOnly===true&&!modelProvider){
      const distinct=[...new Set((phrases.length?phrases:[input.question.trim()]).map(p=>p.toLocaleLowerCase('und')))];
      const available=result.records.filter(r=>r.text.length<=512&&(!location||location(r.citation)));
      const contains=(r,p)=>r.text.toLocaleLowerCase('und').includes(p);
      let selected=[];
      if(wellFormed){
        const witnesses=distinct.map(p=>available.find(r=>contains(r,p)));
        if(witnesses.every(Boolean)){
          const matching=available.filter(r=>distinct.some(p=>contains(r,p)));
          selected=[...new Set([...witnesses,...matching])].slice(0,3);
          if(!distinct.every(p=>selected.some(r=>contains(r,p))))selected=[];
        }
      }
      await dependencies(result);
      if(!same(actor,await auth(request,'answer')))fail(403,'ACCESS_CHANGED');
      if(changed())fail(409,'PROVIDER_OR_INDEX_CHANGED');
      if(!selected.length)return quoteReceipt({kind:'no-evidence',taskId,message:location?'当前版本无法在指定位置核实所引原句。请核对版本和偈号，或单独查证原句。':'获准片段不足以核对所问的全部原句。可分句查证，并检查引号是否完整。',claims:[],citations:[],modelVersion:null,indexVersion,policyVersion:policy.version,cacheHit:false},result);
      const claims=selected.map((r,i)=>({kind:'bounded-reading',text:distinct.length===1?'这段文字包含所查词句。进一步解释需要结合此版本的上下文。':
        '本段可定位的词句：'+phrases.filter(p=>contains(r,p.toLocaleLowerCase('und'))).join('；')+'。各段的位置见所附来源。',
        evidence:[{id:'E'+(i+1),quote:r.text,citation:r.citation,materialType:r.materialType??null,sourceContext:contextFor(r.citation)}]}));
      const payload=await quoteReceipt({kind:'verified-excerpts',taskId,claims,citations:selected.map(r=>r.citation),scopeNote:citationScopeNote(claims),suggestion:'可回到所列段落，核对译文及其前后文。',notice:'已按原句定位；此次未调用生成模型。',modelVersion:null,indexVersion,policyVersion:policy.version,semanticSupportAssessed:false,cacheHit:false},result);
      if(cacheVerifiedExcerpts)remember(payload,result);
      return payload;
    }
    // Apply the edition's locator rules before reserving budget or passing any
    // source to the model. A phrase elsewhere cannot verify the requested place.
    const modelRecords=location?result.records.filter(r=>location(r.citation)&&wellFormed&&
      phrases.every(phrase=>r.text.toLocaleLowerCase('und').includes(phrase.toLocaleLowerCase('und')))):result.records;
    if(!modelRecords.length)return emptyDecision('no-evidence','当前版本无法在指定位置核实所问内容。请核对版本和位置。');
    if (typeof modelProvider?.generate !== 'function' || !clean(version, 120)) fail(503, 'MODEL_NOT_CONFIGURED');
    if (typeof budget?.reserve !== 'function') fail(503, 'BUDGET_NOT_CONFIGURED');
    const reservation = await budget.reserve({...budgetInput,maxOutputCharacters:4000});
    requireAdmission(reservation);
    if(typeof reservation.commit!=='function'||typeof reservation.release!=='function')fail(503,'INVALID_BUDGET_ADAPTER');
    let settled = false, attempted = false,transferPending=false, providerSettled=false,outputBytes,failure;
    try {
      let remaining = 6000;
      const evidence = modelRecords.map((r, i) => { const text = r.text.slice(0, Math.min(disclosure?360:1600, remaining)); remaining -= text.length; return { id: 'E' + (i + 1), text, citation: r.citation,materialType:r.materialType??null }; }).filter(x => x.text);
      if(disclosure){await privacyAudit.record('external_transfer','pending');transferPending=true;}
      await dependencies(result);
      if(!same(actor,await auth(request,'answer')))fail(403,'ACCESS_CHANGED');
      if(changed()||
        canonical(externalRecipient(modelProvider))!==canonical(disclosure)||
        !disclosure&&modelProvider.processingLocation!=='local')fail(409,'PROVIDER_OR_INDEX_CHANGED');
      const transfer=evidence.map(({id,text})=>({id,text}));
      const draft=await runProvider(async signal=>{
        reservation.start?.(encoder.encode(JSON.stringify({question:input.question,evidence:transfer})).length);
        attempted=true;
        try{return await modelProvider.generate({question:input.question,evidence:transfer,signal,maxOutputCharacters:4000});}
        catch{fail(503,'MODEL_UNAVAILABLE');}
        finally{providerSettled=true;reservation.providerSettled?.();}
      });
      if(disclosure){await privacyAudit.record('external_transfer','allowed');transferPending=false;}
      const declined=draft?.status==='insufficient' && exactKeys(draft,['status','claims']) && Array.isArray(draft.claims) && !draft.claims.length;
      if (!declined && (!exactKeys(draft, ['claims']) || !Array.isArray(draft.claims) || !draft.claims.length || draft.claims.length > 8)) fail(502, 'MODEL_RESPONSE_INVALID');
      // Validate the bounded response shape before serializing; rejected citations still consumed output.
      for (const claim of draft.claims) {
        if (!exactKeys(claim, ['text', 'evidence']) || !clean(claim.text, 500) || !Array.isArray(claim.evidence) || !claim.evidence.length || claim.evidence.length > 5) fail(502, 'MODEL_RESPONSE_INVALID');
        for (const reference of claim.evidence) {
          if (!exactKeys(reference, ['id', 'quote']) || !clean(reference.id,120) || !clean(reference.quote, 512)) fail(502, 'MODEL_CITATION_INVALID');
        }
      }
      outputBytes=encoder.encode(JSON.stringify(draft)).length;
      const claims = [];
      for (const claim of draft.claims) {
        const cites = [];
        for (const reference of claim.evidence) {
          const selected = evidence.find(e => e.id === reference.id);
          if (!selected || !selected.text.includes(reference.quote)) fail(502, 'MODEL_CITATION_INVALID');
          cites.push({ id:selected.id,quote:reference.quote,citation:selected.citation,materialType:selected.materialType,sourceContext:contextFor(selected.citation) });
        }
        // A valid quote cannot authenticate free-form model prose, including
        // titles, page numbers, attributed speech or advice inside it. Only
        // the source supplies locations. Limit interpretation to facts about the cited words.
        const words=[...new Set(tokenize(input.question))].filter(word=>word.length>1 && cites.some(c=>c.quote.includes(word))).slice(0,3);
        const explanation=words.length?'引文中可直接找到提问中的词组：'+words.join('、')+'。':
          '这段引文可定位到下列版本。仅凭所引文字，尚不能确认问题中的进一步结论。';
        claims.push({text:explanation,kind:'bounded-reading',evidence:cites});
      }
      if(outputBytes>12000)fail(502,'MODEL_RESPONSE_INVALID');
      await dependencies(result); const after = await auth(request, 'answer'); if (!same(actor, after)) fail(403, 'ACCESS_CHANGED');
      if (changed()) fail(409, 'PROVIDER_OR_INDEX_CHANGED');
      settled = true; await reservation.commit({ outcome: 'provider-attempt-succeeded', modelVersion: version,outputBytes,providerSettled });
      await dependencies(result); const finalActor = await auth(request, 'answer'); if (!same(actor, finalActor)) fail(403, 'ACCESS_CHANGED');
      if (changed()) fail(409, 'PROVIDER_OR_INDEX_CHANGED');
      const citedQuotes=claims.flatMap(claim=>claim.evidence.map(e=>e.quote.toLocaleLowerCase('und')));
      const missingLiteral=location&&phrases.some(phrase=>!citedQuotes.some(quote=>quote.includes(phrase.toLocaleLowerCase('und'))));
      const payload = declined||missingLiteral?{kind:'no-evidence',taskId,message:'现有片段不足以支持这次问题，请缩小问题并核对原文。',
        claims:[],citations:[],modelVersion:version,indexVersion,policyVersion:policy.version,cacheHit:false}:
        { kind: 'evidence-draft',taskId, claims, citations: [...new Map(claims.flatMap(c=>c.evidence).map(e=>[e.id,e.citation])).values()],
          scopeNote:citationScopeNote(claims),
          suggestion:'先阅读引文所在段的上下文，再核对它是否回答了这次问题。', modelVersion: version, indexVersion, policyVersion: policy.version, semanticSupportAssessed: false, notice: 'AI草稿；引文已核对位置与字句，不代表解释已获人工或语义支持性审核。', cacheHit: false };
      remember(payload,result);
      return payload;
    } catch(error){
      failure=error;
      if(transferPending)await privacyAudit.record('external_transfer',attempted?'unavailable':'denied');
      throw error;
    } finally {
      if (!settled) {
        settled = true;
        if (attempted) {
          const failureCode=failure instanceof EvidenceSearchError?failure.code:'MODEL_UNAVAILABLE';
          const receipt=await reservation.commit({outcome:'provider-attempt-failed',modelVersion:version,outputBytes,providerSettled,failureCode});
          if(failure instanceof EvidenceSearchError&&['PROVIDER_TIMEOUT','MODEL_UNAVAILABLE'].includes(failureCode)){
            if(receipt?.retryExhausted===true)failure.retryExhausted=true;
            else if(Number.isSafeInteger(receipt?.retryAfter)&&receipt.retryAfter>0)failure.retryAfter=receipt.retryAfter;
          }
        } else await reservation.release();
      }
    }
  }
  return Object.freeze({
    get quoteOnly(){return enabled&&quoteOnly===true&&!modelProvider;},
    get localAnswer(){return enabled&&modelProvider?.processingLocation==='local';},
    get modelDisclosure(){return enabled&&typeof privacyAudit?.record==='function'?externalRecipient(modelProvider):null;},
    capabilities: Object.freeze({ usage:enabled&&typeof budget?.usage==='function',keyword: enabled && typeof repository?.lexical === 'function' && typeof repository?.readCurrent === 'function' && repository?.scopedRetrieval === true && typeof authorizeRequest === 'function', hybrid: enabled && semanticProvider?.processingLocation==='local' && semanticProvider.scopedRetrieval === true && typeof semanticProvider?.search === 'function', answer: enabled && typeof answerPolicy === 'function' && (quoteOnly===true&&!modelProvider||typeof modelProvider?.generate === 'function'&&typeof budget?.reserve === 'function') }),
    search: ({ request, ...input } = {}) => audited('search',async () => (await searchWork(request, input)).payload),
    readCitationSegment: ({ request, citation } = {}) => audited('citation',() => validateWork(request,{citation},undefined,true)),
    validateCitation: ({ request, ...input } = {}) => audited('citation',() => validateWork(request, input)),
    resolveCitationMetadata: ({ request, ...input } = {}) => audited('version_metadata',() => citationMetadataWork(request, input)),
    answerUsage:({request,taskId}={})=>boundary(async()=>{
      if(typeof taskId!=='string'||!/^[-a-zA-Z0-9]{1,100}$/.test(taskId))fail(400,'INVALID_TASK_ID');
      const actor=await auth(request,'answer');
      if(typeof budget?.usage!=='function')fail(503,'USAGE_NOT_CONFIGURED');
      const usage=await budget.usage(actor.principalId,taskId);
      if(!same(actor,await auth(request,'answer')))fail(403,'ACCESS_CHANGED');
      if(!usage)fail(404,'TASK_NOT_FOUND');
      return {usage};
    }),
    answer: ({ request, ...input } = {}) => audited('answer',() => answerWork(request, input)),
    async relations({ request, citations } = {}) { return audited('relations',async () => {
      if (!Array.isArray(citations) || !citations.length || citations.length > 20) fail(400, 'INVALID_SELECTIONS');
      const actor = await auth(request, 'relations');
      const checked = []; for (const citation of citations) checked.push((await validateWork(request, { citation }, actor)).citation);
      await recheck(request, checked.map(citation => ({ citation })), 'search', actor);
      const after = await auth(request, 'relations'); if (!same(actor, after)) fail(403, 'ACCESS_CHANGED');
      return { kind: 'recorded-source-relations', nodes: checked.map(c => ({ editionId: c.editionId, version: c.version, segmentId: c.segmentId, sourceSha256: c.sourceSha256, segmentSha256: c.segmentSha256 })), edges: checked.map(c => ({ from: c.editionId + '@' + c.version, relation: 'contains-recorded-segment', to: c.segmentId, citation: c })), historicalRelationsInferred: false };
    }); },
  });
}
