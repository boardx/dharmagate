import {createMonasteryEntry} from '../../src/earth/monastery-entry.mjs';
import {monasteryInternalHeaders} from '../../src/monastery-map-redirect.mjs';

const directory = '/monastery/earth';
const publicSiteGuide = /^(\/monastery\/earth\/sites\/DG-\d{2})(?:\/route-notes|\/first-walk\.js|\/guide\/(?:huazang|baoguo|wannian))?\/?$/;
const publicResources = new Set([
  `${directory}/capacity`, `${directory}/capacity/evidence.json`,
  `${directory}/walk-loader.js`, `${directory}/directory-interaction.js`, `${directory}/map-interaction.css`,
]);

function localeRedirect(response, url) {
  const destination = response.headers.get('location');
  if (response.status !== 307 || !destination) return false;
  const target = URL.parse(destination, url);
  const cookies = response.headers.getSetCookie?.() ?? response.headers.getAll('Set-Cookie');
  return Boolean(target && target.origin === url.origin && target.search === url.search &&
    ['/zh', '/en'].some(prefix => target.pathname === prefix + url.pathname) &&
    cookies.length === 1 && cookies[0].startsWith('NEXT_LOCALE='));
}

export function attach(base) {
  const publicRoutes = createMonasteryEntry({fetch: () => new Response(null, {status: 404})}, {enabled: true});
  return {async fetch(request, env, ctx) {
    const response = await base.fetch(request, env, ctx);
    const url = new URL(request.url);
    if ((!publicResources.has(url.pathname) && !publicSiteGuide.test(url.pathname)) ||
        !['GET', 'HEAD'].includes(request.method) ||
        response.headers.has('www-authenticate') || monasteryInternalHeaders.some(name => request.headers.has(name))) return response;
    const missing = response.status === 404 && !response.headers.has('set-cookie');
    if (!missing && !localeRedirect(response, url)) return response;
    const fallback = await publicRoutes.fetch(request, env, ctx);
    if (fallback.status !== 200) {
      if (fallback.body) void fallback.body.cancel().catch(() => {});
      return response;
    }
    if (response.body) void response.body.cancel().catch(() => {});
    return fallback;
  }};
}
