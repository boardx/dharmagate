/**
 * DharmaGate Homepage Hero Overhaul (Song-Dynasty Zen Gate Art + Prominent Client Download CTA)
 * CSP-safe, zero-dependency HTML enhancer for `/` and `/zh`.
 */
import { SONG_HERO_GATE_WEBP_PATH } from './homepage-hero-art.mjs';

export const HOMEPAGE_HERO_CSS_PATH = '/_dharmagate/brand/homepage-hero.css';
const INTERNAL_HEADERS = ['rsc', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-action'];

export const HOMEPAGE_HERO_CSS = `
/* DharmaGate Song-Dynasty Homepage Hero & Desktop Client Download CTA */
.dg-hero-download-card {
  margin: 22px 0 18px;
  padding: 16px 18px;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(46, 78, 66, 0.96), rgba(31, 56, 47, 0.96));
  border: 1px solid rgba(178, 129, 63, 0.45);
  box-shadow: 0 14px 32px rgba(31, 48, 43, 0.14);
  color: #f6f1e6;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 560px;
}
.dg-hero-download-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.dg-hero-download-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  letter-spacing: 0.08em;
  color: #f1d39a;
  background: rgba(241, 211, 154, 0.14);
  border: 1px solid rgba(241, 211, 154, 0.3);
  border-radius: 999px;
  padding: 3px 10px;
}
.dg-hero-download-title {
  margin: 0;
  font-family: "Songti SC", "STSong", Georgia, serif;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
  color: #fffdf8;
}
.dg-hero-download-sub {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: rgba(246, 241, 230, 0.84);
}
.dg-hero-download-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  margin-top: 2px;
}
.dg-hero-dl-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 10px;
  background: linear-gradient(135deg, #d8a65c, #b8843b);
  color: #1a2822 !important;
  font-weight: 700;
  font-size: 13.5px;
  text-decoration: none !important;
  box-shadow: 0 4px 14px rgba(216, 166, 92, 0.34);
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.dg-hero-dl-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(216, 166, 92, 0.45);
}
.dg-hero-dl-secondary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: 10px;
  background: rgba(255, 253, 248, 0.1);
  border: 1px solid rgba(246, 241, 230, 0.3);
  color: #f6f1e6 !important;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none !important;
  transition: background 0.16s ease, border-color 0.16s ease;
}
.dg-hero-dl-secondary:hover {
  background: rgba(255, 253, 248, 0.18);
  border-color: rgba(241, 211, 154, 0.65);
}
.dg-song-hero-art-wrap {
  position: relative;
  border-radius: 22px;
  overflow: hidden;
  background: #f6f1e6;
  border: 1px solid rgba(178, 129, 63, 0.28);
  box-shadow: 0 20px 52px rgba(31, 48, 43, 0.14), inset 0 0 0 1px rgba(255, 253, 248, 0.7);
  max-width: 560px;
  margin: 0 auto;
  transition: transform 0.45s cubic-bezier(.2,.8,.2,1), box-shadow 0.45s ease;
}
.dg-song-hero-art-wrap:hover {
  transform: perspective(1100px) rotateY(-2.2deg) rotateX(1.2deg) translateY(-4px);
  box-shadow: 0 28px 64px rgba(31, 48, 43, 0.2), inset 0 0 0 1px rgba(255, 253, 248, 0.85);
}
.dg-song-hero-art-img {
  display: block;
  width: 100%;
  height: auto;
  object-fit: cover;
  animation: dgHeroBreathe 14s ease-in-out infinite alternate;
}
@keyframes dgHeroBreathe {
  0% { transform: scale(1); }
  100% { transform: scale(1.032); }
}
.dg-song-hero-art-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 16px;
  background: rgba(246, 241, 230, 0.92);
  border-top: 1px solid rgba(178, 129, 63, 0.18);
  font-family: "Songti SC", "STSong", Georgia, serif;
  font-size: 13px;
  color: #3a4f46;
  letter-spacing: 0.08em;
}
.dg-song-hero-seal {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  background: #9e3f2b;
  color: #f6f1e6;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}
@media (max-width: 640px) {
  .dg-hero-download-card { padding: 14px; }
  .dg-hero-download-actions a { width: 100%; justify-content: center; }
}
`;

export function homepageHeroCssResponse(method = 'GET') {
  return new Response(method === 'HEAD' ? null : HOMEPAGE_HERO_CSS, {
    status: 200,
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    },
  });
}

export function isHomepagePath(pathname) {
  return pathname === '/' || pathname === '/zh' || pathname === '/zh/';
}

const CLIENT_CTA_HTML = `
<div class="dg-hero-download-card" id="dg-client-download-cta" aria-label="下载达摩之门本地桌面客户端">
  <div class="dg-hero-download-top">
    <span class="dg-hero-download-badge">✦ 达摩之门桌面客户端 · macOS &amp; Windows</span>
    <span style="font-size:11.5px;color:rgba(241,211,154,0.85);">v1.5.5 · 正式版 · 100% 离线隐私</span>
  </div>
  <h2 class="dg-hero-download-title">下载本地客户端，离线精读 4,885 部全藏与 3D 宋风共修</h2>
  <p class="dg-hero-download-sub">内置 3D 宋风临水禅堂、4,885 部全本经藏与米字格抄经、本机离线语音 AI（Qwen3.5 + TTS + sherpa-onnx ASR）与禅密科学双耳声场。</p>
  <div class="dg-hero-download-actions">
    <a class="dg-hero-dl-primary" href="/downloads/DharmaGate-v1.5.5-macOS-arm64.zip" download>⬇ 立即高速下载 Mac 正式版 v1.5.5 (R2)</a>
    <a class="dg-hero-dl-secondary" href="https://github.com/boardx/dharmagate/releases" target="_blank" rel="noopener noreferrer">Windows / 全部版本 ↗</a>
    <a class="dg-hero-dl-secondary" href="/zh/social">🪷 3D 莲华灵犀社交</a>
    <a class="dg-hero-dl-secondary" href="/zh/social#feedback">🎙️ 语音/文字反馈</a>
  </div>
</div>`;

const HERO_ART_HTML = `
<div class="dg-song-hero-art-wrap" id="dg-song-hero-art">
  <img class="dg-song-hero-art-img" src="${SONG_HERO_GATE_WEBP_PATH}" alt="宋代宣纸禅门水墨画：推开禅门见青绿山水、莲池倒影与袅袅沉香" width="1120" height="840" fetchpriority="high">
  <div class="dg-song-hero-art-caption">
    <span>万千法门 · 各有其径 · 推门见清净山水</span>
    <span class="dg-song-hero-seal" aria-hidden="true">禅</span>
  </div>
</div>`;

export function injectHomepageEnhancement(html) {
  if (typeof html !== 'string' || !html.includes('<section class="hero"')) return html;
  let out = html;
  if (!out.includes(HOMEPAGE_HERO_CSS_PATH) && out.includes('</head>')) {
    out = out.replace('</head>', `<link rel="stylesheet" href="${HOMEPAGE_HERO_CSS_PATH}"></head>`);
  }
  if (!out.includes('id="dg-client-download-cta"')) {
    if (out.includes('<div class="hero-note">')) {
      out = out.replace('<div class="hero-note">', `${CLIENT_CTA_HTML}<div class="hero-note">`);
    } else if (out.includes('</div>\n<div class="art"')) {
      out = out.replace('</div>\n<div class="art"', `${CLIENT_CTA_HTML}</div>\n<div class="art"`);
    }
  }
  if (!out.includes('id="dg-song-hero-art"')) {
    out = out.replace(
      /<div class="art"[^>]*>\s*<svg viewBox="0 0 520 510"[\s\S]*?<\/svg>(?:\s*<div class="art-label">[\s\S]*?<\/div>)?\s*<\/div>/,
      `<div class="art" aria-label="宋代禅门水墨意境画">${HERO_ART_HTML}</div>`
    );
  }
  return out;
}

export async function enhanceHomepageHeroResponse(request, response) {
  if (!response || response.status !== 200) return response;
  if (!['GET', 'HEAD'].includes(request.method)) return response;
  const { pathname } = new URL(request.url);
  if (!isHomepagePath(pathname)) return response;
  for (const h of INTERNAL_HEADERS) {
    if (request.headers.has(h)) return response;
  }
  const ct = response.headers.get('content-type') || '';
  if (!ct.toLowerCase().includes('text/html')) return response;
  if (request.method === 'HEAD') return response;

  const html = await response.text();
  const next = injectHomepageEnhancement(html);
  if (next === html) {
    return new Response(html, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(next, { status: response.status, statusText: response.statusText, headers });
}
