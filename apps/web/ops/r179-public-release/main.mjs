import {createCanonThemeFixWorker} from '../../src/canon-theme-fix.mjs';
import {accountAccessRecovery} from '../../src/account-auth/access-recovery.mjs';
import {BRAND_MONASTERY_WEBP_PATH, BRAND_XUANZANG_GATE_WEBP_PATH, BRAND_ZEN_GATE_WEBP_PATH, brandMonasteryResponse} from '../../src/brand-monastery-art.mjs';
import {createCanonSearchRuntime} from '../../src/evidence-search/r2-runtime.mjs';
import {enhanceLoginResponse} from '../../src/login-enhancement.mjs';
import {TIMER_FULLSCREEN_SCRIPT_PATH, enhanceTimerResponse, timerFullscreenScriptResponse} from '../../src/timer-fullscreen.mjs';
import {createPublicPortalApplication} from '../../src/portal-routes.mjs';
import {SITE_NAV_STYLE_PATH} from '../../src/site-navigation.mjs';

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
    if ((pathname === BRAND_XUANZANG_GATE_WEBP_PATH || pathname === BRAND_ZEN_GATE_WEBP_PATH || pathname === BRAND_MONASTERY_WEBP_PATH) && ['GET', 'HEAD'].includes(request.method)) {
      return brandMonasteryResponse(request.method);
    }
    if (pathname === TIMER_FULLSCREEN_SCRIPT_PATH && ['GET', 'HEAD'].includes(request.method)) {
      return timerFullscreenScriptResponse(request.method);
    }
    if (searchPaths.has(pathname)) return search.fetch(request, env, ctx);
    const response = await themed.fetch(request, env, ctx);
    const recovered = accountAccessRecovery(request, response);
    if (recovered !== response) {
      if (response.body) void response.body.cancel().catch(() => {});
      return recovered;
    }
    const enhancedLogin = await enhanceLoginResponse(request, response);
    if (enhancedLogin !== response) return enhancedLogin;
    const enhancedTimer = await enhanceTimerResponse(request, response);
    if (enhancedTimer !== response) return enhancedTimer;
    if (response.status !== 404 || !portalPaths.has(pathname) ||
        !['GET', 'HEAD'].includes(request.method) || response.headers.has('set-cookie') ||
        response.headers.has('www-authenticate') || request.headers.has('rsc') ||
        request.headers.has('next-router-state-tree') || request.headers.has('next-action')) return response;
    const fallback = await portal.fetch(request);
    if (!fallback) return response;
    if (response.body) void response.body.cancel().catch(() => {});
    return fallback;
  }};
}
