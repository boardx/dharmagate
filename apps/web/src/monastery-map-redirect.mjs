export const monasteryInternalHeaders = Object.freeze([
  'rsc',
  'next-router-state-tree',
  'next-router-prefetch',
  'next-router-segment-prefetch',
  'next-url',
  'purpose',
  'sec-purpose',
  'next-action',
  'upgrade',
]);

/** Use the retained map's own complete HTML, asset, and API contract. */
export function createMonasteryMapRedirect(legacy, {enabled = false} = {}) {
  if (typeof legacy?.fetch !== 'function') throw new TypeError('EXPLICIT_LEGACY_WORKER_REQUIRED');
  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      if (!enabled || env?.MONASTERY_ENABLED === '0' || env?.EARTH_ENABLED === '0' ||
        !['/monastery', '/monastery/'].includes(url.pathname) ||
        !['GET', 'HEAD'].includes(request.method) ||
        monasteryInternalHeaders.some(name => request.headers.has(name))) {
        return legacy.fetch(request, env, ctx);
      }

      const original = await legacy.fetch(request, env, ctx);
      if (!(original.status === 404 ||
        original.status === 200 && original.headers.get('content-type')?.includes('text/html'))) {
        return original;
      }

      let cookies = [];
      if (original.headers.has('Set-Cookie')) {
        try {
          cookies = typeof original.headers.getSetCookie === 'function' ? original.headers.getSetCookie() :
            typeof original.headers.getAll === 'function' ? original.headers.getAll('Set-Cookie') : null;
        } catch {
          return original;
        }
        if (!Array.isArray(cookies) || !cookies.length ||
          cookies.some(cookie => typeof cookie !== 'string' || !cookie)) return original;
      }

      const query = new URLSearchParams();
      const languages = url.searchParams.getAll('lang');
      const views = url.searchParams.getAll('view');
      if (languages.length === 1 && ['zh', 'en'].includes(languages[0])) query.set('lang', languages[0]);
      if (views.length === 1 && views[0] === 'text') query.set('view', 'text');
      const headers = new Headers({
        'Location': '/monastery/earth' + (query.size ? '?' + query : ''),
        'Cache-Control': 'private, no-store',
        'Vary': 'Cookie',
      });
      for (const cookie of cookies) headers.append('Set-Cookie', cookie);
      if (original.body) void original.body.cancel().catch(() => {});
      return new Response(null, {status: 302, headers});
    },
  };
}
