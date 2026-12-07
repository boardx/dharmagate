import {createCanonThemeFixWorker} from '../../src/canon-theme-fix.mjs';
import {createPublicPortalApplication} from '../../src/portal-routes.mjs';
import {SITE_NAV_STYLE_PATH} from '../../src/site-navigation.mjs';

const portal = createPublicPortalApplication({serveShellCss: true});
const portalPaths = new Set([
  '/zh/library', '/zh/library/', '/zh/practice', '/zh/practice/',
  '/_dharmagate/portal/style.css', '/_dharmagate/portal/navigation.js', '/_dharmagate/portal/excerpts.js', SITE_NAV_STYLE_PATH,
]);

export function attach(base) {
  const themed = createCanonThemeFixWorker(base);
  return {async fetch(request, env, ctx) {
    const response = await themed.fetch(request, env, ctx);
    if (response.status !== 404 || !portalPaths.has(new URL(request.url).pathname) ||
        !['GET', 'HEAD'].includes(request.method) || response.headers.has('set-cookie') ||
        response.headers.has('www-authenticate') || request.headers.has('rsc') ||
        request.headers.has('next-router-state-tree') || request.headers.has('next-action')) return response;
    const fallback = await portal.fetch(request);
    if (!fallback) return response;
    if (response.body) void response.body.cancel().catch(() => {});
    return fallback;
  }};
}
