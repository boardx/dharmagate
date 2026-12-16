#!/usr/bin/env node
/**
 * DharmaGate M3 Isolated Readiness Gate
 * Strictly isolated: uses fs.mkdtemp + ephemeral 127.0.0.1:0 HTTP server + synthetic fixtures.
 * Zero host service probes, zero real HOME reads, zero live network calls.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  WEN_SI_XIU_STYLE_PATH,
  wenSiXiuCssResponse,
  enhanceWenSiXiuResponse,
} from '../apps/web/src/wen-si-xiu-enhancer.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WEB_SRC_DIR = path.join(REPO_ROOT, 'apps', 'web', 'src');

const NOT_VERIFIED_REQUIRES_ENV = Object.freeze([
  'real_offline_llm_inference',
  'real_qwen3_tts_audio_synthesis',
  'real_windows_macos_installer_upgrade',
  'live_cloudflare_production_smoke',
]);

const BLOCKED_PENDING_APPROVAL = Object.freeze([
  'gateway_rs_uncommitted_duplicates',
  'codex_model_readiness_worktree_merge',
  'model_download_install',
  'git_commit_push_release',
]);

/**
 * Discover a named export across apps/web/src/*.mjs without importing unrelated modules.
 */
function collectMjsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectMjsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.mjs') && entry.name !== 'main.mjs' && entry.name !== 'index.mjs') {
      out.push(full);
    }
  }
  return out;
}

async function discoverWebExport(exportName) {
  const files = collectMjsFiles(WEB_SRC_DIR);
  const exportPattern = new RegExp(
    `export\\s+(?:async\\s+function|function|const|let|var)\\s+${exportName}\\b|export\\s*\\{[^}]*\\b${exportName}\\b`,
  );

  for (const fullPath of files) {
    const source = fs.readFileSync(fullPath, 'utf8');
    if (!exportPattern.test(source)) continue;
    const mod = await import(pathToFileURL(fullPath).href);
    if (typeof mod[exportName] === 'function') {
      return { fn: mod[exportName], file: path.relative(REPO_ROOT, fullPath) };
    }
  }
  throw new Error(`Required export "${exportName}" not found in ${WEB_SRC_DIR}`);
}

async function readNodeRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

async function toWebRequest(req, origin) {
  const url = new URL(req.url || '/', origin);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else if (v !== undefined) {
      headers.set(k, v);
    }
  }
  const init = { method: req.method || 'GET', headers };
  if (!['GET', 'HEAD'].includes(init.method)) {
    const buf = await readNodeRequestBody(req);
    if (buf.length > 0) init.body = buf;
  }
  return new Request(url.href, init);
}

async function sendWebResponse(nodeRes, webRes) {
  const headers = {};
  webRes.headers.forEach((value, key) => {
    headers[key] = value;
  });
  nodeRes.writeHead(webRes.status, headers);
  if (webRes.body) {
    const ab = await webRes.arrayBuffer();
    nodeRes.end(Buffer.from(ab));
  } else {
    nodeRes.end();
  }
}

function syntheticPageHtml(title) {
  return (
    `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>${title}</title></head>` +
    `<body><header>DharmaGate</header><main id="main"><h1>${title}</h1></main></body></html>`
  );
}

function syntheticEvidencePayload() {
  return {
    query: '觀自在',
    total: 1,
    items: [
      {
        title: '般若波羅蜜多心經',
        materialType: 'canon',
        language: 'zh',
        collection: 'T',
        snippet: '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。',
        citation: {
          editionId: 'T08n0251',
          segmentId: 'T08n0251:0848c06',
          locator: '0848c06',
          readURL: '/canon/zh?unit=T08n0251&page=1#T08n0251%3A0848c06',
        },
        rank: 1,
      },
    ],
  };
}

function extractResultItems(payload) {
  if (!payload || typeof payload !== 'object') return [];
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.hits)) return payload.hits;
  if (Array.isArray(payload.items)) return payload.items;
  if (payload.data && Array.isArray(payload.data.results)) return payload.data.results;
  return [];
}

async function runGate() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-m3-gate-'));
  let server = null;
  const verifiedIsolated = [];
  const discoveredModules = {};

  try {
    // Write synthetic isolated fixture manifest inside tempDir (never touches real HOME)
    const fixtureFile = path.join(tempDir, 'synthetic-fixtures.json');
    fs.writeFileSync(
      fixtureFile,
      JSON.stringify({ isolated: true, createdAt: new Date().toISOString() }, null, 2),
      'utf8',
    );
    assert.equal(fs.existsSync(fixtureFile), true);

    const [capMod, routeMod, evidenceMod] = await Promise.all([
      discoverWebExport('handleCapabilitiesRequest'),
      discoverWebExport('handleModelRoutingRequest'),
      discoverWebExport('enrichEvidenceSearchResponse'),
    ]);

    discoveredModules.capabilities = capMod.file;
    discoveredModules.modelRouting = routeMod.file;
    discoveredModules.evidenceEnrichment = evidenceMod.file;
    discoveredModules.wenSiXiuEnhancer = 'apps/web/src/wen-si-xiu-enhancer.mjs';

    let origin = 'http://127.0.0.1:0';

    server = http.createServer(async (req, res) => {
      try {
        const webReq = await toWebRequest(req, origin);
        const url = new URL(webReq.url);

        if (url.pathname === WEN_SI_XIU_STYLE_PATH) {
          await sendWebResponse(res, wenSiXiuCssResponse(webReq.method));
          return;
        }

        if (url.pathname === '/api/capabilities') {
          const out = await capMod.fn(webReq);
          await sendWebResponse(res, out);
          return;
        }

        if (url.pathname === '/api/model-routing/resolve') {
          const out = await routeMod.fn(webReq);
          await sendWebResponse(res, out);
          return;
        }

        if (url.pathname === '/api/evidence-search/search') {
          const upstream = new Response(JSON.stringify(syntheticEvidencePayload()), {
            status: 200,
            headers: { 'content-type': 'application/json; charset=utf-8' },
          });
          const enriched = await evidenceMod.fn(webReq, upstream);
          await sendWebResponse(res, enriched);
          return;
        }

        if (url.pathname === '/zh/library' || url.pathname === '/explore') {
          const title = url.pathname === '/zh/library' ? '藏经资料库' : '宗派导览';
          const upstream = new Response(syntheticPageHtml(title), {
            status: 200,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'content-security-policy': "default-src 'self'",
            },
          });
          const enhanced = await enhanceWenSiXiuResponse(webReq, upstream);
          await sendWebResponse(res, enhanced);
          return;
        }

        res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'not_found' }));
      } catch (err) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err?.message || String(err) }));
      }
    });

    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();
    assert.ok(address && typeof address === 'object' && address.port > 0);
    origin = `http://127.0.0.1:${address.port}`;

    // 1. Verify /api/capabilities contract
    {
      const r = await fetch(`${origin}/api/capabilities`);
      assert.equal(r.status, 200, '/api/capabilities should return 200');
      assert.match(r.headers.get('content-type') || '', /application\/json/i);
      const data = await r.json();
      assert.equal(typeof data, 'object');
      assert.ok(data !== null && Object.keys(data).length > 0, 'capabilities payload must be non-empty');
      verifiedIsolated.push('api_capabilities_contract');
    }

    // 2. Verify /api/model-routing/resolve offline/privacy-lock zero-exfil & TTS model requirement
    {
      const offlineRes = await fetch(`${origin}/api/model-routing/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slot: 'chat',
          installedModels: [],
          policy: { is_offline: true, privacy_lock: true, allow_cloud_fallback: false },
        }),
      });
      assert.equal(offlineRes.status, 200, '/api/model-routing/resolve (offline chat) should return 200');
      const offlineData = await offlineRes.json();
      assert.equal(offlineData.ok, true);
      assert.equal(offlineData.decision.exfiltrates_to_cloud, false, 'offline/privacy-lock must enforce zero-exfil');
      assert.equal(offlineData.decision.target, 'degraded_local');
      assert.equal(offlineData.decision.reason_code, 'DEGRADED_LEXICAL_ONLY');
      verifiedIsolated.push('api_model_routing_offline_privacy_lock_zero_exfil');

      const ttsRes = await fetch(`${origin}/api/model-routing/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slot: 'tts',
          installedModels: [],
          policy: { is_offline: true, privacy_lock: true, allow_cloud_fallback: false },
        }),
      });
      assert.equal(ttsRes.status, 200, '/api/model-routing/resolve (tts) should return 200');
      const ttsData = await ttsRes.json();
      assert.equal(ttsData.ok, true);
      assert.equal(ttsData.decision.exfiltrates_to_cloud, false);
      assert.equal(ttsData.decision.target, 'blocked_install_required');
      assert.equal(ttsData.decision.required_model_id, 'qwen3-tts-0.6b-customvoice');
      verifiedIsolated.push('api_model_routing_tts_model_requirement');
    }

    // 3. Verify POST /api/evidence-search/search enriched with unifiedCitation & cross-module deepLinks
    {
      const r = await fetch(`${origin}/api/evidence-search/search`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '觀自在', mode: 'phrase' }),
      });
      assert.equal(r.status, 200, '/api/evidence-search/search should return 200');
      const data = await r.json();
      const items = extractResultItems(data);
      assert.ok(items.length > 0, 'evidence search must return at least 1 synthetic item');
      const first = items[0];
      const citation = first.unifiedCitation || first.unified_citation;
      const deepLinks = citation?.deepLinks || first.deepLinks || first.deep_links;
      assert.ok(citation && typeof citation === 'object', 'item must include unifiedCitation');
      assert.equal(citation.verified, true, 'synthetic valid citation must be verified');
      assert.ok(
        deepLinks && typeof deepLinks === 'object' && deepLinks.canon && deepLinks.practiceChant && deepLinks.monastery,
        'item must include cross-module deepLinks',
      );
      verifiedIsolated.push('api_evidence_search_unified_citation_and_deep_links');
    }

    // 4. Verify /zh/library & /explore?kind=school enhanced with Wen-Si-Xiu strip & CSS endpoint
    {
      const libRes = await fetch(`${origin}/zh/library`);
      assert.equal(libRes.status, 200);
      assert.match(libRes.headers.get('content-type') || '', /text\/html/i);
      const libHtml = await libRes.text();
      assert.match(libHtml, /data-dg-wsx-pillar="wen"/);
      assert.match(libHtml, /aria-current="step"/);
      assert.match(libHtml, /闻 · 资料库/);
      assert.match(libHtml, /\/_dharmagate\/ux\/wen-si-xiu\.css/);

      const schoolRes = await fetch(`${origin}/explore?kind=school`);
      assert.equal(schoolRes.status, 200);
      const schoolHtml = await schoolRes.text();
      assert.match(schoolHtml, /data-dg-wsx-pillar="wen"/);
      assert.match(schoolHtml, /闻 · 宗派导览/);

      const cssRes = await fetch(`${origin}${WEN_SI_XIU_STYLE_PATH}`);
      assert.equal(cssRes.status, 200);
      assert.match(cssRes.headers.get('content-type') || '', /text\/css/i);
      const cssText = await cssRes.text();
      assert.match(cssText, /section\[data-dg-wsx\]/);

      verifiedIsolated.push('web_wen_si_xiu_strip_and_css_endpoint');
    }

    const summary = {
      ok: true,
      mode: 'isolated_ephemeral_http',
      temp_workspace_isolated: true,
      discovered_modules: discoveredModules,
      verified_isolated: verifiedIsolated,
      not_verified_requires_env: [...NOT_VERIFIED_REQUIRES_ENV],
      blocked_pending_approval: [...BLOCKED_PENDING_APPROVAL],
    };
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } catch (err) {
    const failure = {
      ok: false,
      mode: 'isolated_ephemeral_http',
      error: err?.message || String(err),
      discovered_modules: discoveredModules,
      verified_isolated: verifiedIsolated,
      not_verified_requires_env: [...NOT_VERIFIED_REQUIRES_ENV],
      blocked_pending_approval: [...BLOCKED_PENDING_APPROVAL],
    };
    process.stdout.write(`${JSON.stringify(failure, null, 2)}\n`);
    process.exitCode = 1;
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

runGate();
