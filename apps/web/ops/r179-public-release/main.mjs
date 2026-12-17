import {createCanonThemeFixWorker} from '../../src/canon-theme-fix.mjs';
import {accountAccessRecovery} from '../../src/account-auth/access-recovery.mjs';
import {BRAND_MONASTERY_WEBP_PATH, BRAND_XUANZANG_GATE_WEBP_PATH, BRAND_ZEN_GATE_WEBP_PATH, brandMonasteryResponse} from '../../src/brand-monastery-art.mjs';
import {SONG_HERO_GATE_WEBP_PATH, songHeroGateResponse} from '../../src/homepage-hero-art.mjs';
import {HOMEPAGE_HERO_CSS_PATH, enhanceHomepageHeroResponse, homepageHeroCssResponse} from '../../src/homepage-enhancement.mjs';
import {createCanonSearchRuntime} from '../../src/evidence-search/r2-runtime.mjs';
import {enrichEvidenceSearchResponse} from '../../src/evidence-search/citation-bridge.mjs';
import {CAPABILITY_ENDPOINT_PATH, MODEL_ROUTING_ENDPOINT_PATH, handleCapabilitiesRequest, handleModelRoutingRequest} from '../../src/capability-endpoint.mjs';
import {enhanceLoginResponse} from '../../src/login-enhancement.mjs';
import {INVITE_UX_SCRIPT_PATH, enhanceInviteRegistrationResponse, inviteUxScriptResponse} from '../../src/invite-registration-enhancement.mjs';
import {TIMER_FULLSCREEN_SCRIPT_PATH, enhanceTimerResponse, timerFullscreenScriptResponse} from '../../src/timer-fullscreen.mjs';
import {WEN_SI_XIU_STYLE_PATH, enhanceWenSiXiuResponse, wenSiXiuCssResponse} from '../../src/wen-si-xiu-enhancer.mjs';
import {XUANZANG_SITE_CSS_PATH, enhanceSiteWideBrandResponse, xuanzangSiteCssResponse} from '../../src/xuanzang-site-brand.mjs';
import {createPublicPortalApplication} from '../../src/portal-routes.mjs';
import {SITE_NAV_STYLE_PATH} from '../../src/site-navigation.mjs';
import {isZenSocialPath, renderZenSocialPage} from '../../src/zen-social-page.mjs';

const portal = createPublicPortalApplication({serveShellCss: true});
const sourceCommit = '8ebac86d00719479db5777dc6cd77ba111c3067a';
const sourceRoot = `canon/${sourceCommit}/T08n0251/`;
const reviewedEdition = Object.freeze({
  id: 'T08n0251', sourceCommit,
  sourceSha256: 'f5507df86309f861ef2b92e9ba9db985c6db0ad357553599c6e921e15deca761',
  readingSha256: '08b143928370a910c6e5fdc5fb4b20dbf5e807d112be47f25e9a865e45ba1daf',
  documentSha256: '28a25397ad06e525dda82147dae6d4f42856619ebe557819e7432d9eeaa1b081',
  rawKey: `${sourceRoot}source.xml`,
  documentKey: `${sourceRoot}evidence-search-reading-28a25397ad06e525.json`,
});
const searchPaths = new Set(['/resources/search', '/_evidence-search/client.js', '/api/evidence-search/search']);
const portalPaths = new Set([
  '/zh/library', '/zh/library/', '/zh/practice', '/zh/practice/',
  '/_dharmagate/portal/style.css', '/_dharmagate/portal/navigation.js', '/_dharmagate/portal/excerpts.js', SITE_NAV_STYLE_PATH,
]);

export function attach(base) {
  const themed = createCanonThemeFixWorker(base);
  const search = createCanonSearchRuntime({currentWorker: base, edition: reviewedEdition,
    approvalKey: 'canon/approvals/literal/T08n0251.json'});
  return {async fetch(request, env, ctx) {
    const {pathname} = new URL(request.url);
    if (isZenSocialPath(pathname) && ['GET', 'HEAD'].includes(request.method)) {
      return renderZenSocialPage(request);
    }
    if ((pathname === BRAND_XUANZANG_GATE_WEBP_PATH || pathname === BRAND_ZEN_GATE_WEBP_PATH || pathname === BRAND_MONASTERY_WEBP_PATH) && ['GET', 'HEAD'].includes(request.method)) {
      return brandMonasteryResponse(request.method);
    }
    if (pathname === SONG_HERO_GATE_WEBP_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return songHeroGateResponse(request.method);
    }
    if (pathname === HOMEPAGE_HERO_CSS_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return homepageHeroCssResponse(request.method);
    }
    if (pathname.startsWith('/downloads/') && ['GET', 'HEAD'].includes(request.method)) {
      const file = pathname.slice('/downloads/'.length).replace(/[^A-Za-z0-9._-]/g, '');
      const bucket = env?.CANON_STORAGE || env?.AUDIO_STORAGE;
      if (bucket && file) {
        const obj = await bucket.get(`releases/${file}`);
        if (obj) {
          const headers = new Headers();
          headers.set('content-type', file.endsWith('.dmg') ? 'application/x-apple-diskimage' : (file.endsWith('.zip') ? 'application/zip' : 'application/octet-stream'));
          headers.set('content-disposition', `attachment; filename="${file}"`);
          headers.set('cache-control', 'public, max-age=3600');
          if (typeof obj.size === 'number') headers.set('content-length', String(obj.size));
          return new Response(request.method === 'HEAD' ? null : obj.body, { status: 200, headers });
        }
      }
      return Response.redirect('https://github.com/boardx/dharmagate/releases', 302);
    }
    if (pathname === TIMER_FULLSCREEN_SCRIPT_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return timerFullscreenScriptResponse(request.method);
    }
    if (pathname === INVITE_UX_SCRIPT_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return inviteUxScriptResponse(request.method);
    }
    if (pathname === XUANZANG_SITE_CSS_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return xuanzangSiteCssResponse(request.method);
    }
    if (pathname === WEN_SI_XIU_STYLE_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return wenSiXiuCssResponse(request.method);
    }
    if (pathname === CAPABILITY_ENDPOINT_PATH) {
      return handleCapabilitiesRequest(request);
    }
    if (pathname === MODEL_ROUTING_ENDPOINT_PATH) {
      return handleModelRoutingRequest(request);
    }
    if (searchPaths.has(pathname)) {
      const searchRes = await search.fetch(request, env, ctx);
      return enrichEvidenceSearchResponse(request, searchRes);
    }
    const response = await themed.fetch(request, env, ctx);
    const recovered = accountAccessRecovery(request, response);
    if (recovered !== response) {
      if (response.body) void response.body.cancel().catch(() => {});
      return recovered;
    }
    const enhancedLogin = await enhanceLoginResponse(request, response);
    if (enhancedLogin !== response) return enhancedLogin;
    let out = await enhanceTimerResponse(request, response);
    out = await enhanceInviteRegistrationResponse(request, out);
    if (out.status === 200) {
      out = await enhanceSiteWideBrandResponse(request, out);
      out = await enhanceHomepageHeroResponse(request, out);
      return enhanceWenSiXiuResponse(request, out);
    }
    if (out.status !== 404 || !portalPaths.has(pathname) ||
        !['GET', 'HEAD'].includes(request.method) || out.headers.has('set-cookie') ||
        out.headers.has('www-authenticate') || request.headers.has('rsc') ||
        request.headers.has('next-router-state-tree') || request.headers.has('next-action')) return out;
    const fallback = await portal.fetch(request);
    if (!fallback) return out;
    if (out.body) void out.body.cancel().catch(() => {});
    const brandedFallback = await enhanceSiteWideBrandResponse(request, fallback);
    return enhanceWenSiXiuResponse(request, brandedFallback);
  }};
}
